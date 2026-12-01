import { Injectable } from "@nestjs/common";

import { classifySourceEvidenceRole } from "../../../context/services/source-evidence-role-classifier/source-evidence-role-classifier";
import type { SourceEvidenceRole } from "../../../context/types/source-evidence-role/source-evidence-role.types";
import type { RequirementsEvidenceReference } from "../../types/requirements-evidence/requirements-evidence.types";
import type {
  RequirementsFinding,
  RequirementsQuestion,
  RequirementsReviewArtifact,
  ReviewSeverity,
} from "../../types/requirements-review/requirements-review.types";

const REVIEW_FINDING_SECTIONS = [
  "risks",
  "ambiguities",
  "contradictions",
  "gaps",
  "dependencies",
  "nonTestableAreas",
  "criticalChecks",
] as const;

type ReviewFindingSection = typeof REVIEW_FINDING_SECTIONS[number];

type SignalProfile = Readonly<{
  hasValidEvidence: boolean;
  evidenceRoles: readonly SourceEvidenceRole[];
  hasRequirementAnchor: boolean;
  evidenceNoiseOnly: boolean;
  commentHeavy: boolean;
  visualHeavy: boolean;
  operationalNoise: boolean;
  qaLogistics: boolean;
  transientRuntimeFailure: boolean;
  implementationDefectObservation: boolean;
  visualExampleObservation: boolean;
  requirementQualitySignal: boolean;
  productScopeSignal: boolean;
  businessCriticalSignal: boolean;
  actionableDecisionSignal: boolean;
  impactSignal: boolean;
  scopeAcceptanceBlocker: boolean;
  wrongProductScenarioRisk: boolean;
  genericNoAction: boolean;
}>;

type FindingCandidate = Readonly<{
  section: ReviewFindingSection;
  finding: RequirementsFinding;
  score: number;
  ordinal: number;
}>;

const GLOBAL_MAX_FINDINGS = 48;
const SECTION_MAX_FINDINGS: Record<ReviewFindingSection, number> = {
  risks: 10,
  ambiguities: 9,
  contradictions: 9,
  gaps: 9,
  dependencies: 8,
  nonTestableAreas: 8,
  criticalChecks: 12,
};
const MAX_QUESTIONS = 20;

const SEVERITY_SCORE: Record<ReviewSeverity, number> = {
  critical: 70,
  high: 52,
  medium: 28,
  low: 8,
};

const SECTION_SCORE: Record<ReviewFindingSection, number> = {
  criticalChecks: 32,
  risks: 30,
  contradictions: 26,
  dependencies: 22,
  nonTestableAreas: 20,
  gaps: 18,
  ambiguities: 16,
};

@Injectable()
export class RequirementsReviewSignalFilterService {
  refine(artifact: RequirementsReviewArtifact): RequirementsReviewArtifact {
    const ordinal = { value: 0 };
    const candidates = REVIEW_FINDING_SECTIONS.flatMap((section) =>
      artifact[section].flatMap((finding) => {
        const refined = this.refineFinding(section, finding);
        if (!refined) return [];

        return [{
          section,
          finding: refined.finding,
          score: refined.score,
          ordinal: ordinal.value++,
        }];
      }),
    );
    const capped = this.capFindings(candidates);

    return {
      ...artifact,
      ...REVIEW_FINDING_SECTIONS.reduce(
        (accumulator, section) => ({
          ...accumulator,
          [section]: capped
            .filter((candidate) => candidate.section === section)
            .sort((left, right) => left.ordinal - right.ordinal)
            .map((candidate) => candidate.finding),
        }),
        {} as Record<ReviewFindingSection, readonly RequirementsFinding[]>,
      ),
      questions: artifact.questions
        .map((question) => this.refineQuestion(question))
        .filter((question): question is RequirementsQuestion => Boolean(question))
        .slice(0, MAX_QUESTIONS),
    };
  }

  private refineFinding(
    section: ReviewFindingSection,
    finding: RequirementsFinding,
  ): Readonly<{ finding: RequirementsFinding; score: number }> | null {
    const profile = this.profile(
      `${finding.title}\n${finding.description}`,
      finding.evidenceRefs,
    );

    if (this.shouldDrop(profile)) {
      return null;
    }

    const severity = this.refineSeverity(section, finding.severity, profile);
    const refined = severity === finding.severity ? finding : { ...finding, severity };

    return {
      finding: refined,
      score: this.scoreFinding(section, severity, profile, refined),
    };
  }

  private refineQuestion(question: RequirementsQuestion): RequirementsQuestion | null {
    const profile = this.profile(
      `${question.question}\n${question.rationale}`,
      question.evidenceRefs,
    );

    return this.shouldDrop(profile) ? null : question;
  }

  private shouldDrop(profile: SignalProfile): boolean {
    if (!profile.hasValidEvidence) {
      return true;
    }

    if (
      this.isHardNoiseOnly(profile.evidenceRoles) &&
      !profile.hasRequirementAnchor &&
      !profile.actionableDecisionSignal
    ) {
      return true;
    }

    const usefulRequirement =
      profile.requirementQualitySignal &&
      (profile.hasRequirementAnchor ||
        profile.actionableDecisionSignal ||
        profile.impactSignal);
    const highImpactRequirement =
      profile.businessCriticalSignal &&
      (profile.hasRequirementAnchor ||
        profile.requirementQualitySignal ||
        profile.actionableDecisionSignal);

    if (usefulRequirement || highImpactRequirement) {
      return false;
    }

    if (profile.evidenceNoiseOnly) {
      return true;
    }

    return (
      profile.genericNoAction ||
      profile.qaLogistics ||
      profile.visualExampleObservation ||
      (profile.commentHeavy && profile.implementationDefectObservation) ||
      (profile.commentHeavy && profile.operationalNoise) ||
      (profile.commentHeavy && profile.transientRuntimeFailure)
    );
  }

  private refineSeverity(
    section: ReviewFindingSection,
    severity: ReviewSeverity,
    profile: SignalProfile,
  ): ReviewSeverity {
    const criticalAllowed =
      profile.scopeAcceptanceBlocker ||
      profile.wrongProductScenarioRisk ||
      (
        profile.businessCriticalSignal &&
        (profile.hasRequirementAnchor || profile.requirementQualitySignal)
      );

    if (severity === "critical" && !criticalAllowed) {
      return profile.requirementQualitySignal && profile.impactSignal
        ? "high"
        : "medium";
    }

    if (
      severity === "high" &&
      (profile.qaLogistics ||
        profile.operationalNoise ||
        profile.transientRuntimeFailure ||
        profile.implementationDefectObservation ||
        profile.visualExampleObservation) &&
      !profile.requirementQualitySignal &&
      !(
        profile.businessCriticalSignal &&
        (profile.hasRequirementAnchor || profile.actionableDecisionSignal)
      )
    ) {
      return section === "criticalChecks" ? "medium" : "low";
    }

    return severity;
  }

  private scoreFinding(
    section: ReviewFindingSection,
    severity: ReviewSeverity,
    profile: SignalProfile,
    finding: RequirementsFinding,
  ): number {
    let score = SEVERITY_SCORE[severity] + SECTION_SCORE[section];

    if (profile.scopeAcceptanceBlocker) score += 18;
    if (profile.wrongProductScenarioRisk) score += 16;
    if (profile.businessCriticalSignal && profile.hasRequirementAnchor) score += 15;
    if (profile.requirementQualitySignal) score += 12;
    if (profile.actionableDecisionSignal) score += 8;
    if (profile.impactSignal) score += 6;
    if (profile.hasRequirementAnchor) score += 6;
    score += Math.min(8, finding.evidenceRefs.length * 2);

    if (profile.commentHeavy) score -= 8;
    if (profile.visualHeavy && !profile.hasRequirementAnchor) score -= 10;
    if (profile.operationalNoise) score -= 12;
    if (profile.implementationDefectObservation) score -= 10;
    if (profile.qaLogistics) score -= 14;

    return score;
  }

  private capFindings(
    candidates: readonly FindingCandidate[],
  ): readonly FindingCandidate[] {
    const perSection = new Map<ReviewFindingSection, number>();
    const selected = [...candidates]
      .sort((left, right) => {
        if (right.score !== left.score) return right.score - left.score;
        return left.ordinal - right.ordinal;
      })
      .filter((candidate) => {
        const current = perSection.get(candidate.section) ?? 0;
        if (current >= SECTION_MAX_FINDINGS[candidate.section]) {
          return false;
        }

        perSection.set(candidate.section, current + 1);
        return true;
      })
      .slice(0, GLOBAL_MAX_FINDINGS);

    return selected.sort((left, right) => left.ordinal - right.ordinal);
  }

  private profile(
    text: string,
    evidenceRefs: readonly RequirementsEvidenceReference[],
  ): SignalProfile {
    const normalized = this.normalizeText([
      text,
      ...evidenceRefs.map((reference) => `${reference.label}\n${reference.quote}`),
    ].join("\n"));
    const evidenceRoles = evidenceRefs.map((reference) =>
      reference.evidenceRole ?? classifySourceEvidenceRole(reference),
    );
    const commentLikeCount = evidenceRefs.filter((reference) =>
      reference.evidenceKind === "tracker_comment" ||
      reference.evidenceKind === "tracker_history_signal",
    ).length;
    const visualEvidenceCount = evidenceRefs.filter((reference) =>
      reference.evidenceKind === "visual_observation",
    ).length;
    const commentHeavy = evidenceRefs.length > 0 &&
      commentLikeCount / evidenceRefs.length >= 0.75;
    const visualHeavy = evidenceRefs.length > 0 &&
      visualEvidenceCount / evidenceRefs.length >= 0.5;
    const operationalNoise = this.hasOperationalNoise(normalized);
    const qaLogistics = this.hasQaLogistics(normalized);
    const transientRuntimeFailure = this.hasTransientRuntimeFailure(normalized);
    const implementationDefectObservation =
      this.hasImplementationDefectObservation(normalized);
    const visualExampleObservation = visualHeavy &&
      this.hasVisualExampleObservation(normalized);
    const requirementQualitySignal = this.hasRequirementQualitySignal(normalized);
    const businessCriticalSignal = this.hasBusinessCriticalSignal(normalized);
    const productScopeSignal = this.hasProductScopeSignal(normalized);
    const actionableDecisionSignal = this.hasActionableDecisionSignal(normalized);
    const impactSignal = this.hasImpactSignal(normalized);
    const scopeAcceptanceBlocker = this.hasScopeAcceptanceBlocker(normalized);
    const wrongProductScenarioRisk = this.hasWrongProductScenarioRisk(normalized);
    const hasRequirementAnchor = this.hasRequirementAnchor(evidenceRoles);
    const evidenceNoiseOnly = evidenceRefs.length > 0 &&
      evidenceRoles.every((role) => this.isNoiseRole(role)) &&
      !requirementQualitySignal &&
      !businessCriticalSignal;
    const genericNoAction =
      !businessCriticalSignal &&
      !requirementQualitySignal &&
      !productScopeSignal &&
      !actionableDecisionSignal &&
      !impactSignal &&
      !hasRequirementAnchor;

    return {
      hasValidEvidence: evidenceRefs.length > 0,
      evidenceRoles,
      hasRequirementAnchor,
      evidenceNoiseOnly,
      commentHeavy,
      visualHeavy,
      operationalNoise,
      qaLogistics,
      transientRuntimeFailure,
      implementationDefectObservation,
      visualExampleObservation,
      requirementQualitySignal,
      productScopeSignal,
      businessCriticalSignal,
      actionableDecisionSignal,
      impactSignal,
      scopeAcceptanceBlocker,
      wrongProductScenarioRisk,
      genericNoAction,
    };
  }

  private hasRequirementAnchor(roles: readonly SourceEvidenceRole[]): boolean {
    return roles.some((role) =>
      role === "requirement_source" ||
      role === "clarification" ||
      role === "design_mockup",
    );
  }

  private isNoiseRole(role: SourceEvidenceRole): boolean {
    return role === "known_defect" ||
      role === "qa_logistics" ||
      role === "example_data" ||
      role === "external_noise" ||
      role === "history_signal" ||
      role === "discussion";
  }

  private isHardNoiseOnly(roles: readonly SourceEvidenceRole[]): boolean {
    return roles.length > 0 &&
      roles.every((role) =>
        role === "known_defect" ||
        role === "qa_logistics" ||
        role === "example_data" ||
        role === "external_noise" ||
        role === "history_signal",
      );
  }

  private hasOperationalNoise(text: string): boolean {
    return /(?:merge|мердж|revert|реверт|commit|коммит|ветк|branch|ревизи|депло[йе]|deploy|сборк|build|release branch|hotfix|стенд|окружени|environment|test2|dev|qa-?стенд|sandbox)/i
      .test(text);
  }

  private hasQaLogistics(text: string): boolean {
    return /(?:можно тестировать|перед qa|перед проверк|до приемк|до при[её]мк|подтвердить актуальн|актуальн(?:ая|ую|ый).{0,40}(?:ревизи|стенд|коммит|ветк|сборк|депло[йе]))/i
      .test(text);
  }

  private hasTransientRuntimeFailure(text: string): boolean {
    return /(?:\b5\d{2}\b|500|502|503|504|endpoint|эндпоинт|ручк[аи]|api|авторизац).{0,120}(?:перед qa|перед проверк|стенд|окружени|можно тестировать|до приемк|до при[её]мк)/i
      .test(text) ||
      /(?:перед qa|перед проверк|стенд|окружени|можно тестировать|до приемк|до при[её]мк).{0,120}(?:\b5\d{2}\b|500|502|503|504|endpoint|эндпоинт|ручк[аи]|api|авторизац)/i
        .test(text);
  }

  private hasBusinessCriticalSignal(text: string): boolean {
    return /(?:деньг|выручк|плат[её]ж|оплат|списан|комисс|тариф|стоимост|баланс|эквайр|сбп|персональн|пдн|security|privacy|безопасност|утечк|роль|права доступа|доступ к чуж|чуж(?:ая|ие|ого|им|их)|секрет|least privilege|prod-?доступ|продакшн-?доступ|данн(?:ые|ых|ым|ыми)|потер[яи] данн|коррупц|регресс|блокирует релиз|нельзя выпустить|юридическ|юр\.?риск)/i
      .test(text);
  }

  private hasRequirementQualitySignal(text: string): boolean {
    return /(?:не описан|не указано|отсутству(?:ет|ют)|не зафиксирован|нет критер|критери[ий] готовности|acceptance|ожидаем(?:ый|ое|ая|ые) результат|expected result|формат итогового артефакта|невозможно проверить|нельзя проверить|нетестируем|не привязан[аы]? к ожидаем|не определен|не определено|нужно уточнить|требуется уточнить|противореч|конфликтует с требован|меня[ею]т scope|границ[аы] scope|входит в scope|не входит в scope|правило не задан|нет правила|не задано правило|непонятн[оаы]? как провер|без этого qa не может|pm должен уточнить|аналитик должен уточнить)/i
      .test(text);
  }

  private hasProductScopeSignal(text: string): boolean {
    return /(?:меня[ею]т scope|границ[аы] scope|входит в scope|не входит в scope|acceptance|критери[ий]|бизнес-?правил|правило|сценари|пользователь|жител|клиент|ук|макет|ui|экран|кнопк|форма|поле|интеграц|событи|уведомлен|подписк|домофон|показан|сч[её]тчик|прибор|заявк|баннер|сториз|новост|crm|мобильн|витрин|daily|нетестируем|невозможно проверить|не описан|не указано|отсутствует правило|противореч)/i
      .test(text);
  }

  private hasImplementationDefectObservation(text: string): boolean {
    return /(?:уже отмечен[оа]? как проблем|из комментар|в комментар|не работает|падает|ошибка|api stream error|stream error|server error|отдает помещение|отда[её]т .*предыдущ|показыва[ею]т несуществующ|созда[ею]т заявки|созда[ею]т пропуска|не переда[её]тся|не передаются|истекает сессия|серверное распознавание|код в тестировани|hf|hotfix|бот утверждает|ассистент сообщает|ассистент предлагает|можно только читать переписку)/i
      .test(text);
  }

  private hasVisualExampleObservation(text: string): boolean {
    if (this.hasRequirementQualitySignal(text)) {
      return false;
    }

    if (/(?:макет|figma|design|mockup|expected state|ожидаем(?:ый|ое|ая) экран|должно выглядеть)/i.test(text)) {
      return false;
    }

    return /(?:скриншот|картинк|изображени|на фото|фото(?:счетчик|сч[её]тчик)?|визуально содержит|пример(?:ы)? изображ|пример(?:ы)? фото|классификац(?:ия|ии) изображ|бот утверждает|содержит водяной сч[её]тчик)/i
      .test(text);
  }

  private hasActionableDecisionSignal(text: string): boolean {
    return /(?:нужно уточнить|требуется уточнить|нужно решить|должен(?:на|но|ны)? подтвердить|pm должен|аналитик должен|qa должен|qa нужно|необходимо зафиксировать|зафиксировать правило|определить правило|решение|уточнить правило|что проверять|как проверять|какой expected|какое ожидаемое|какой сценарий|кого касается|что делать)/i
      .test(text);
  }

  private hasImpactSignal(text: string): boolean {
    return /(?:qa|pm|аналитик|пользователь|клиент|жител|бизнес|релиз|приемк|приёмк|тест-?дизайн|тест кейс|тест-кейс|провер|пропустит|невозможно|нельзя|регресс|деньг|выручк|плат[её]ж|безопасност|данн|юрид|scope|acceptance|wrong product|неправильн(?:ый|ого)? сценар)/i
      .test(text);
  }

  private hasScopeAcceptanceBlocker(text: string): boolean {
    return /(?:блокирует понимание|непонятн[оаы]? границ|непонятн[оаы]? scope|без ответа нельзя|без этого нельзя|без этого qa не может|без .{0,80}qa не может|без .{0,80}невозможно|нельзя писать корректн(?:ые|ый)? тест|невозможно написать тест|невозможно проверить acceptance|acceptance.{0,60}(?:не определ|отсутств|непонят)|scope.{0,60}(?:не определ|отсутств|непонят|конфликт))/i
      .test(text);
  }

  private hasWrongProductScenarioRisk(text: string): boolean {
    return /(?:неправильн(?:ый|ого|ую)? продукт|неправильн(?:ый|ого|ую)? сценар|провер(?:ит|ять) не тот|не тот продукт|не тот сценар|wrong product|wrong scenario)/i
      .test(text);
  }

  private normalizeText(value: string): string {
    return value
      .replace(/\s+/g, " ")
      .replace(/ё/g, "е")
      .trim()
      .toLowerCase();
  }
}
