import { createHash } from "node:crypto";
import { Injectable } from "@nestjs/common";

import type {
  AnalysisResultArtifact,
  AnalysisScopeResultArtifact,
} from "../../types/analysis-result/analysis-result.types";
import type { RequirementsEvidenceReference } from "../../types/requirements-evidence/requirements-evidence.types";
import type {
  RequirementsFinding,
  RequirementsQuestion,
  RequirementsReviewArtifact,
  ReviewSeverity,
} from "../../types/requirements-review/requirements-review.types";
import type {
  ReviewAnalyticsFocus,
  ReviewAnalyticsFocusEvidence,
  ReviewAnalyticsFocusFieldLabels,
  ReviewAnalyticsFocusGroup,
  ReviewAnalyticsFocusItem,
  ReviewAnalyticsFocusPriority,
} from "../../types/review-analytics-focus/review-analytics-focus.types";
import { StructuredLoggerService } from "../../../../../shared/observability/services/structured-logger/structured-logger.service";

type FocusLanguage = "ru" | "en";

type FindingSectionKey =
  | "risks"
  | "ambiguities"
  | "contradictions"
  | "gaps"
  | "dependencies"
  | "nonTestableAreas"
  | "criticalChecks";

type FocusSourceKind = FindingSectionKey | "questions";

type RiskZoneCode =
  | "product"
  | "money"
  | "regression"
  | "release"
  | "compliance"
  | "users"
  | "operations"
  | "integration"
  | "decisions"
  | "testDesign";

type FocusGroupCode =
  | "qaStart"
  | "regression"
  | "money"
  | "integration"
  | "pmAnalyst"
  | "testDesign"
  | "releaseConfirmation";

type FocusCandidate = Readonly<{
  id: string;
  sourceItemId: string;
  sourceKind: FocusSourceKind;
  sourceIndex: number;
  title: string;
  description: string;
  impact: string | null;
  action: string | null;
  severity: ReviewSeverity;
  priority: ReviewAnalyticsFocusPriority;
  riskZoneCodes: readonly RiskZoneCode[];
  riskZones: readonly string[];
  evidence: readonly ReviewAnalyticsFocusEvidence[];
  score: number;
}>;

type TopIssueMatcher = Readonly<{
  ids: ReadonlySet<string>;
  titles: ReadonlySet<string>;
}>;

type FocusGroupDefinition = Readonly<{
  code: FocusGroupCode;
  title: Record<FocusLanguage, string>;
  subtitle: Record<FocusLanguage, string>;
}>;

type RiskZoneDefinition = Readonly<{
  code: RiskZoneCode;
  label: Record<FocusLanguage, string>;
  keywords: readonly string[];
  impact: Record<FocusLanguage, string>;
  failure: Record<FocusLanguage, string>;
}>;

const FINDING_SECTION_KEYS: readonly FindingSectionKey[] = [
  "risks",
  "ambiguities",
  "contradictions",
  "gaps",
  "dependencies",
  "nonTestableAreas",
  "criticalChecks",
];

const SECTION_SCORE: Record<FocusSourceKind, number> = {
  criticalChecks: 46,
  risks: 42,
  contradictions: 36,
  dependencies: 30,
  nonTestableAreas: 28,
  gaps: 26,
  ambiguities: 24,
  questions: 22,
};

const SEVERITY_SCORE: Record<ReviewSeverity, number> = {
  critical: 70,
  high: 52,
  medium: 30,
  low: 12,
};

const PRIORITY_LABELS: Record<
  FocusLanguage,
  Record<ReviewAnalyticsFocusPriority, string>
> = {
  ru: {
    critical: "Критично",
    high: "Высокий",
    medium: "Средний",
    low: "Низкий",
  },
  en: {
    critical: "Critical",
    high: "High",
    medium: "Medium",
    low: "Low",
  },
};

const FIELD_LABELS: Record<FocusLanguage, ReviewAnalyticsFocusFieldLabels> = {
  ru: {
    summary: "Вывод Sova",
    nextAction: "Следующий шаг",
    owner: "Владелец",
    decisionQuestion: "Вопрос к решению",
    qaFocus: "QA focus",
    pmAnalystFocus: "PM/аналитик",
    businessImpact: "Бизнес-эффект",
    unlocks: "Что разблокирует",
    sourceIssues: "Связанные findings review",
    preventedFailure: "Что предотвращает",
    evidence: "Источники",
  },
  en: {
    summary: "Sova finding",
    nextAction: "Next action",
    owner: "Owner",
    decisionQuestion: "Decision question",
    qaFocus: "QA focus",
    pmAnalystFocus: "PM/analyst",
    businessImpact: "Business impact",
    unlocks: "Unlocks",
    sourceIssues: "Linked review findings",
    preventedFailure: "Prevented failure",
    evidence: "Evidence",
  },
};

const ROOT_COPY: Record<
  FocusLanguage,
  Pick<ReviewAnalyticsFocus, "title" | "subtitle">
> = {
  ru: {
    title: "Risk-based фокус ревью",
    subtitle:
      "Производный слой по уже подтверждённым findings: с чего начинать проверку, где нужен ответ PM/аналитика и какой ущерб закрывает каждый пункт.",
  },
  en: {
    title: "Risk-based review focus",
    subtitle:
      "A derived layer over confirmed findings: where QA should start, where PM/analyst confirmation is needed, and what loss each check prevents.",
  },
};

const GROUP_DEFINITIONS: readonly FocusGroupDefinition[] = [
  {
    code: "qaStart",
    title: {
      ru: "С чего QA должен начать",
      en: "Where QA should start",
    },
    subtitle: {
      ru: "Первые проверки с максимальной ценой пропуска.",
      en: "First checks with the highest cost of omission.",
    },
  },
  {
    code: "regression",
    title: {
      ru: "Что может привести к регрессии",
      en: "What can cause regression",
    },
    subtitle: {
      ru: "Точки, где изменение может сломать уже работающий продуктовый сценарий.",
      en: "Points where the change can break an already working product flow.",
    },
  },
  {
    code: "money",
    title: {
      ru: "Что может стоить компании денег",
      en: "What can cost the company money",
    },
    subtitle: {
      ru: "Проверки, которые защищают списания, начисления, возвраты, выручку и ручные финансовые операции.",
      en: "Checks that protect charges, accruals, refunds, revenue, and manual financial operations.",
    },
  },
  {
    code: "integration",
    title: {
      ru: "Что зависит от интеграций",
      en: "What depends on integrations",
    },
    subtitle: {
      ru: "Контракты и внешние системы, где ошибка может дать каскадный сбой.",
      en: "Contracts and external systems where a defect can cause a cascading failure.",
    },
  },
  {
    code: "pmAnalyst",
    title: {
      ru: "Что нужно снять с PM/аналитика",
      en: "What PM/analyst must resolve",
    },
    subtitle: {
      ru: "Открытые правила и решения, без которых тест-дизайн будет предположением.",
      en: "Open rules and decisions without which test design becomes an assumption.",
    },
  },
  {
    code: "testDesign",
    title: {
      ru: "Что блокирует уверенный тест-дизайн",
      en: "What blocks confident test design",
    },
    subtitle: {
      ru: "Неоднозначности, противоречия и нетестируемые участки, которые нужно закрыть до финального покрытия.",
      en: "Ambiguities, contradictions, and non-testable areas that must be resolved before final coverage.",
    },
  },
  {
    code: "releaseConfirmation",
    title: {
      ru: "Что нельзя выпускать без подтверждения",
      en: "What must not ship without confirmation",
    },
    subtitle: {
      ru: "Пункты, которые должны получить явное подтверждение до релиза или выката.",
      en: "Points that require explicit confirmation before release or rollout.",
    },
  },
];

const RISK_ZONES: readonly RiskZoneDefinition[] = [
  {
    code: "money",
    label: { ru: "деньги", en: "money" },
    keywords: [
      "оплат",
      "платеж",
      "платёж",
      "списан",
      "начисл",
      "баланс",
      "тариф",
      "стоим",
      "цена",
      "выруч",
      "возврат",
      "refund",
      "charge",
      "billing",
      "payment",
      "psp",
      "invoice",
      "money",
      "revenue",
    ],
    impact: {
      ru: "Снижает риск ошибочных списаний, начислений, финансовых претензий и ручных возвратов.",
      en: "Reduces the risk of incorrect charges, accruals, financial claims, and manual refunds.",
    },
    failure: {
      ru: "Предотвращает финансово неверный сценарий и последующую ручную операционную обработку.",
      en: "Prevents a financially incorrect flow and the manual operational handling that follows.",
    },
  },
  {
    code: "regression",
    label: { ru: "регрессия", en: "regression" },
    keywords: [
      "регресс",
      "существ",
      "стар",
      "текущ",
      "обратн",
      "совмест",
      "existing",
      "current",
      "backward",
      "compatib",
      "legacy",
      "regression",
    ],
    impact: {
      ru: "Снижает риск поломки уже работающего продуктового сценария и отката релиза.",
      en: "Reduces the risk of breaking an existing product flow and rolling back the release.",
    },
    failure: {
      ru: "Предотвращает выпуск изменения, которое ломает подтверждённое текущее поведение.",
      en: "Prevents shipping a change that breaks confirmed current behavior.",
    },
  },
  {
    code: "release",
    label: { ru: "релиз", en: "release" },
    keywords: [
      "релиз",
      "блокер",
      "выкат",
      "прод",
      "production",
      "deploy",
      "rollout",
      "blocker",
      "blocking",
      "release",
    ],
    impact: {
      ru: "Снижает риск релизного блокера, hotfix, остановки выката или отката изменения.",
      en: "Reduces the risk of a release blocker, hotfix, stopped rollout, or rollback.",
    },
    failure: {
      ru: "Предотвращает релиз без подтверждения критичного правила или условия готовности.",
      en: "Prevents a release without confirmation of a critical rule or readiness condition.",
    },
  },
  {
    code: "compliance",
    label: { ru: "compliance", en: "compliance" },
    keywords: [
      "юрид",
      "закон",
      "персональ",
      "соглас",
      "договор",
      "лиценз",
      "privacy",
      "gdpr",
      "legal",
      "compliance",
      "audit",
      "policy",
    ],
    impact: {
      ru: "Снижает риск юридического или compliance-нарушения и последующей обязательной эскалации.",
      en: "Reduces the risk of legal or compliance violations and mandatory escalation.",
    },
    failure: {
      ru: "Предотвращает выпуск поведения без подтверждённого правового или регуляторного основания.",
      en: "Prevents shipping behavior without confirmed legal or regulatory grounds.",
    },
  },
  {
    code: "integration",
    label: { ru: "интеграции", en: "integrations" },
    keywords: [
      "интеграц",
      "api",
      "webhook",
      "psp",
      "crm",
      "erp",
      "queue",
      "event",
      "provider",
      "external",
      "service",
      "contract",
    ],
    impact: {
      ru: "Снижает риск несовместимости с внешней системой и каскадных ошибок в продукте.",
      en: "Reduces the risk of incompatibility with an external system and cascading product errors.",
    },
    failure: {
      ru: "Предотвращает сценарий, где неверный контракт интеграции ломает основной пользовательский или операционный поток.",
      en: "Prevents a flow where an incorrect integration contract breaks the main user or operational path.",
    },
  },
  {
    code: "users",
    label: { ru: "пользователи", en: "users" },
    keywords: [
      "пользов",
      "клиент",
      "аккаунт",
      "авторизац",
      "уведом",
      "довер",
      "customer",
      "user",
      "account",
      "auth",
      "login",
      "notification",
      "trust",
    ],
    impact: {
      ru: "Снижает риск потери доверия пользователей из-за неверного поведения критичного сценария.",
      en: "Reduces the risk of losing user trust because a critical flow behaves incorrectly.",
    },
    failure: {
      ru: "Предотвращает пользовательский сценарий, который выглядит успешным, но даёт неверный результат или состояние.",
      en: "Prevents a user flow that appears successful but produces an incorrect result or state.",
    },
  },
  {
    code: "operations",
    label: { ru: "операции", en: "operations" },
    keywords: [
      "ручн",
      "оператор",
      "поддерж",
      "саппорт",
      "бэк-офис",
      "backoffice",
      "manual",
      "support",
      "operator",
      "ops",
      "operation",
    ],
    impact: {
      ru: "Снижает риск ручной операционной нагрузки на поддержку, бэк-офис или финансовые операции.",
      en: "Reduces the risk of manual operational load on support, back office, or finance operations.",
    },
    failure: {
      ru: "Предотвращает дефект, который придётся компенсировать ручной обработкой после релиза.",
      en: "Prevents a defect that must be compensated by manual handling after release.",
    },
  },
  {
    code: "decisions",
    label: { ru: "решения PM/аналитика", en: "PM/analyst decisions" },
    keywords: [
      "pm",
      "аналитик",
      "метрик",
      "отчет",
      "отчёт",
      "решени",
      "статист",
      "analytics",
      "metric",
      "report",
      "dashboard",
      "decision",
    ],
    impact: {
      ru: "Снижает риск неверного решения PM/аналитика из-за неполного, противоречивого или неточного требования.",
      en: "Reduces the risk of a wrong PM/analyst decision caused by incomplete, conflicting, or imprecise requirements.",
    },
    failure: {
      ru: "Предотвращает принятие продуктового решения на основании непроверенного или неоднозначного правила.",
      en: "Prevents a product decision based on an unverified or ambiguous rule.",
    },
  },
  {
    code: "testDesign",
    label: { ru: "тест-дизайн", en: "test design" },
    keywords: [
      "тест",
      "провер",
      "критери",
      "правил",
      "ожидаем",
      "неясн",
      "неоднознач",
      "test",
      "acceptance",
      "criteria",
      "expected",
      "rule",
      "ambiguous",
      "unclear",
    ],
    impact: {
      ru: "Снижает риск неполного или опасного тест-дизайна, построенного на предположениях.",
      en: "Reduces the risk of incomplete or unsafe test design based on assumptions.",
    },
    failure: {
      ru: "Предотвращает тестовое покрытие, которое пропускает важное бизнес-правило или негативный сценарий.",
      en: "Prevents test coverage that misses an important business rule or negative scenario.",
    },
  },
  {
    code: "product",
    label: { ru: "продукт", en: "product" },
    keywords: [
      "продукт",
      "сценар",
      "фича",
      "feature",
      "scenario",
      "flow",
      "product",
    ],
    impact: {
      ru: "Снижает риск неверного продуктового поведения в пользовательском или бизнес-сценарии.",
      en: "Reduces the risk of incorrect product behavior in a user or business scenario.",
    },
    failure: {
      ru: "Предотвращает выпуск сценария, который расходится с подтверждённым требованием.",
      en: "Prevents shipping a flow that diverges from the confirmed requirement.",
    },
  },
];

const DEFAULT_SECTION_ZONES: Record<FocusSourceKind, readonly RiskZoneCode[]> =
  {
    criticalChecks: ["product", "release"],
    risks: ["product"],
    ambiguities: ["testDesign", "decisions"],
    contradictions: ["testDesign", "release"],
    gaps: ["testDesign", "decisions"],
    dependencies: ["integration", "release"],
    nonTestableAreas: ["testDesign", "decisions"],
    questions: ["decisions", "testDesign"],
  };

const HIGH_IMPACT_ZONES = new Set<RiskZoneCode>([
  "money",
  "compliance",
  "release",
  "regression",
]);

const PM_ANALYST_SECTIONS = new Set<FocusSourceKind>([
  "ambiguities",
  "gaps",
  "nonTestableAreas",
  "questions",
]);

const TEST_DESIGN_SECTIONS = new Set<FocusSourceKind>([
  "ambiguities",
  "contradictions",
  "gaps",
  "nonTestableAreas",
  "questions",
]);

const MAX_QA_START_ITEMS = 4;
const MAX_GROUP_ITEMS = 4;
const MAX_EVIDENCE_ITEMS = 4;
const MIN_FOCUS_SCORE = 56;

@Injectable()
export class ReviewAnalyticsFocusService {
  public constructor(private readonly logger: StructuredLoggerService) {}

  decorateResult(result: AnalysisResultArtifact): AnalysisResultArtifact {
    const scopes = result.scopes.map((scope) => this.decorateScope(scope));
    const rootReview =
      scopes.length === 1
        ? (scopes[0]?.requirementsReview ??
          this.decorateReview(result.requirementsReview, {
            scopeId: "root",
            trackerKey: "root",
          }))
        : this.decorateReview(result.requirementsReview, {
            scopeId: "root",
            trackerKey: "root",
          });

    return {
      ...result,
      scopes,
      requirementsReview: rootReview,
      topIssuesRequirementsReview:
        scopes.length === 1
          ? (scopes[0]?.topIssuesRequirementsReview ??
            this.buildTopIssuesReview(rootReview, {
              scopeId: "root",
              trackerKey: "root",
            }))
          : this.buildTopIssuesReview(rootReview, {
              scopeId: "root",
              trackerKey: "root",
            }),
      reviewAnalyticsFocus:
        scopes.length === 1
          ? (scopes[0]?.reviewAnalyticsFocus ??
            rootReview?.reviewAnalyticsFocus ??
            null)
          : (rootReview?.reviewAnalyticsFocus ?? null),
    };
  }

  decorateScope(
    scope: AnalysisScopeResultArtifact,
  ): AnalysisScopeResultArtifact {
    const requirementsReview = this.decorateReview(scope.requirementsReview, {
      scopeId: scope.scopeId,
      trackerKey: scope.trackerKey,
    });

    return {
      ...scope,
      requirementsReview,
      topIssuesRequirementsReview: this.buildTopIssuesReview(
        requirementsReview,
        {
          scopeId: scope.scopeId,
          trackerKey: scope.trackerKey,
        },
      ),
      reviewAnalyticsFocus: requirementsReview?.reviewAnalyticsFocus ?? null,
    };
  }

  decorateReview(
    review: RequirementsReviewArtifact | null,
    metadata: Readonly<{ scopeId: string; trackerKey: string }>,
  ): RequirementsReviewArtifact | null {
    if (!review) {
      return null;
    }

    const reviewAnalyticsFocus = this.isUsableFocus(review.reviewAnalyticsFocus)
      ? review.reviewAnalyticsFocus
      : null;

    if (!reviewAnalyticsFocus) {
      return {
        ...review,
        reviewAnalyticsFocus: null,
      };
    }

    return {
      ...review,
      taskSummary: {
        ...review.taskSummary,
        qaFocus: this.deriveTaskSummaryQaFocus(
          review.taskSummary.qaFocus,
          reviewAnalyticsFocus,
        ),
      },
      reviewAnalyticsFocus,
    };
  }

  private buildTopIssuesReview(
    review: RequirementsReviewArtifact | null,
    metadata: Readonly<{ scopeId: string; trackerKey: string }>,
  ): RequirementsReviewArtifact | null {
    if (!review || !this.isUsableFocus(review.reviewAnalyticsFocus)) {
      return null;
    }

    const matcher = this.buildTopIssueMatcher(review.reviewAnalyticsFocus);
    const sections = FINDING_SECTION_KEYS.reduce<
      Record<FindingSectionKey, readonly RequirementsFinding[]>
    >(
      (accumulator, sectionKey) => ({
        ...accumulator,
        [sectionKey]: review[sectionKey].filter((finding, index) =>
          this.matchesTopIssue(sectionKey, finding, index, matcher),
        ),
      }),
      {
        risks: [],
        ambiguities: [],
        contradictions: [],
        gaps: [],
        dependencies: [],
        nonTestableAreas: [],
        criticalChecks: [],
      },
    );
    const questions = review.questions.filter((question, index) =>
      this.matchesTopIssue("questions", question, index, matcher),
    );
    const findingsCount = FINDING_SECTION_KEYS.reduce(
      (total, sectionKey) => total + sections[sectionKey].length,
      0,
    );

    if (findingsCount + questions.length === 0) {
      this.logger.warn("Top issues review skipped: focus did not match review items", {
        module: "core/module-ai/analysis",
        operation: "review_top_issues_build",
        scopeId: metadata.scopeId,
        trackerKey: metadata.trackerKey,
        focusGroupsCount: review.reviewAnalyticsFocus.groups.length,
      });

      return null;
    }

    return {
      ...review,
      risks: sections.risks,
      ambiguities: sections.ambiguities,
      contradictions: sections.contradictions,
      gaps: sections.gaps,
      dependencies: sections.dependencies,
      nonTestableAreas: sections.nonTestableAreas,
      criticalChecks: sections.criticalChecks,
      questions,
    };
  }

  private buildTopIssueMatcher(focus: ReviewAnalyticsFocus): TopIssueMatcher {
    const ids = new Set<string>();
    const titles = new Set<string>();

    for (const item of focus.groups.flatMap((group) => group.items)) {
      for (const id of [item.id, ...item.sourceIssueIds]) {
        this.addNormalizedId(ids, id);
      }

      for (const title of [item.title, ...item.sourceIssueTitles]) {
        this.addNormalizedText(titles, title);
      }
    }

    return { ids, titles };
  }

  private matchesTopIssue(
    sectionKey: FocusSourceKind,
    item: RequirementsFinding | RequirementsQuestion,
    index: number,
    matcher: TopIssueMatcher,
  ): boolean {
    const title = this.itemTitle(item);
    const body = this.itemBody(item);
    const normalizedTitle = this.normalizeTitle(title);

    if (this.matchesById(sectionKey, item, index, matcher.ids)) {
      return true;
    }

    if (normalizedTitle && matcher.titles.has(normalizedTitle)) {
      return true;
    }

    for (const focusTitle of matcher.titles) {
      if (
        focusTitle.length >= 24 &&
        (normalizedTitle.includes(focusTitle) ||
          focusTitle.includes(normalizedTitle))
      ) {
        return true;
      }
    }

    const normalizedItemText = this.normalizeTitle(`${title} ${body}`);
    if (
      normalizedItemText &&
      [...matcher.titles].some(
        (focusTitle) =>
          focusTitle.length >= 32 && normalizedItemText.includes(focusTitle),
      )
    ) {
      return true;
    }

    return false;
  }

  private matchesById(
    sectionKey: FocusSourceKind,
    item: RequirementsFinding | RequirementsQuestion,
    index: number,
    ids: ReadonlySet<string>,
  ): boolean {
    const candidates = [
      item.id,
      item.id ? `review-focus:${item.id}` : null,
      `${sectionKey}:${index + 1}`,
      `review:${sectionKey}:${index + 1}`,
      `review-focus:${sectionKey}:${index + 1}`,
    ];

    return candidates.some((candidate) =>
      candidate ? ids.has(this.normalizeId(candidate)) : false,
    );
  }

  private itemTitle(item: RequirementsFinding | RequirementsQuestion): string {
    return "title" in item ? item.title : item.question;
  }

  private itemBody(item: RequirementsFinding | RequirementsQuestion): string {
    return "description" in item ? item.description : item.rationale;
  }

  private addNormalizedId(target: Set<string>, value: string): void {
    const normalized = this.normalizeId(value);
    if (normalized) {
      target.add(normalized);
    }
  }

  private addNormalizedText(target: Set<string>, value: string): void {
    const normalized = this.normalizeTitle(value);
    if (normalized) {
      target.add(normalized);
    }
  }

  private normalizeId(value: string): string {
    return this.cleanText(value)
      .toLocaleLowerCase("ru-RU")
      .replace(/^review-focus:/, "")
      .replace(/^review:/, "")
      .replace(/\s+/g, "");
  }

  private normalizeTitle(value: string): string {
    return this.cleanText(value)
      .toLocaleLowerCase("ru-RU")
      .replace(/[«»"']/g, "")
      .replace(/[^\p{L}\p{N}]+/gu, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  private isUsableFocus(
    focus: ReviewAnalyticsFocus | null | undefined,
  ): focus is ReviewAnalyticsFocus {
    return Boolean(focus?.groups.some((group) => group.items.length > 0));
  }

  private deriveTaskSummaryQaFocus(
    currentItems: readonly string[],
    focus: ReviewAnalyticsFocus,
  ): readonly string[] {
    const focusItems = focus.groups
      .filter((group) => group.id === "review-focus-group:qaStart")
      .flatMap((group) => group.items)
      .map((item) => this.cleanText(item.qaFocus || item.title))
      .filter(Boolean);
    const usefulCurrentItems = currentItems
      .map((item) => this.cleanText(item))
      .filter((item) => item && !this.isGenericTaskSummaryQaFocus(item));
    const values = this.uniqueByNormalized([
      ...focusItems,
      ...usefulCurrentItems,
    ]);

    return values.length > 0 ? values.slice(0, 8) : currentItems;
  }

  private isGenericTaskSummaryQaFocus(value: string): boolean {
    const normalized = value.toLocaleLowerCase("ru-RU");
    return [
      "qa-сигнал",
      "qa signal",
      "findings",
      "questions",
      "open questions",
      "открытые вопросы",
      "критичные сценарии",
      "critical scenarios",
      "основной сценарий",
      "main scenario",
    ].some((marker) => normalized.includes(marker));
  }

  private uniqueByNormalized(values: readonly string[]): readonly string[] {
    const result: string[] = [];
    const seen = new Set<string>();

    for (const value of values) {
      const normalized = value
        .toLocaleLowerCase("ru-RU")
        .replace(/\s+/g, " ")
        .trim();
      if (!value || seen.has(normalized)) continue;

      seen.add(normalized);
      result.push(value);
    }

    return result;
  }

  build(review: RequirementsReviewArtifact): ReviewAnalyticsFocus | null {
    const language = this.resolveLanguage(review);
    const candidates = this.collectCandidates(review, language)
      .filter((candidate) => candidate.score >= MIN_FOCUS_SCORE)
      .sort(compareCandidates);

    if (!candidates.some((candidate) => candidate.priority !== "low")) {
      return null;
    }

    const groups = this.buildGroups(candidates, language);

    if (groups.length === 0) {
      return null;
    }

    return {
      ...ROOT_COPY[language],
      fieldLabels: FIELD_LABELS[language],
      groups,
    };
  }

  private safeBuild(
    review: RequirementsReviewArtifact | null,
    metadata: Readonly<{ scopeId: string; trackerKey: string }>,
  ): ReviewAnalyticsFocus | null {
    if (!review) {
      return null;
    }

    try {
      return this.build(review);
    } catch (error) {
      this.logger.warn("Review analytics focus skipped", {
        module: "core/module-ai/analysis",
        operation: "review_analytics_focus_build",
        scopeId: metadata.scopeId,
        trackerKey: metadata.trackerKey,
        errorName: error instanceof Error ? error.name : "UnknownError",
      });

      return null;
    }
  }

  private collectCandidates(
    review: RequirementsReviewArtifact,
    language: FocusLanguage,
  ): readonly FocusCandidate[] {
    const candidates: FocusCandidate[] = [];

    for (const sectionKey of FINDING_SECTION_KEYS) {
      review[sectionKey].forEach((finding, sourceIndex) => {
        const candidate = this.toFindingCandidate(
          sectionKey,
          sourceIndex,
          finding,
          language,
        );

        if (candidate) {
          candidates.push(candidate);
        }
      });
    }

    review.questions.forEach((question, sourceIndex) => {
      const candidate = this.toQuestionCandidate(
        sourceIndex,
        question,
        language,
      );

      if (candidate) {
        candidates.push(candidate);
      }
    });

    return candidates;
  }

  private toFindingCandidate(
    sectionKey: FindingSectionKey,
    sourceIndex: number,
    finding: RequirementsFinding,
    language: FocusLanguage,
  ): FocusCandidate | null {
    const title = this.cleanText(finding.title);
    const description = this.cleanText(finding.description);
    const evidence = this.mapEvidence(finding.evidenceRefs);

    if (
      !this.isCandidateTextUseful(title, description) ||
      evidence.length === 0
    ) {
      return null;
    }

    return this.createCandidate({
      sourceKind: sectionKey,
      sourceIndex,
      sourceItemId:
        finding.id ??
        this.buildFallbackSourceId(sectionKey, sourceIndex, [
          title,
          description,
        ]),
      title,
      description,
      impact: this.cleanText(finding.impact),
      action: this.cleanText(finding.action),
      severity: finding.severity,
      evidence,
      language,
    });
  }

  private toQuestionCandidate(
    sourceIndex: number,
    question: RequirementsQuestion,
    language: FocusLanguage,
  ): FocusCandidate | null {
    const title = this.cleanText(question.question);
    const description = this.cleanText(question.rationale);
    const evidence = this.mapEvidence(question.evidenceRefs);

    if (
      !this.isCandidateTextUseful(title, description) ||
      evidence.length === 0
    ) {
      return null;
    }

    const zoneCodes = this.resolveRiskZoneCodes(
      "questions",
      `${title} ${description}`,
    );
    const severity: ReviewSeverity = zoneCodes.some((zone) =>
      HIGH_IMPACT_ZONES.has(zone),
    )
      ? "high"
      : "medium";

    return this.createCandidate({
      sourceKind: "questions",
      sourceIndex,
      sourceItemId:
        question.id ??
        this.buildFallbackSourceId("questions", sourceIndex, [
          title,
          description,
        ]),
      title,
      description,
      impact: null,
      action: null,
      severity,
      evidence,
      language,
    });
  }

  private createCandidate(
    input: Readonly<{
      sourceKind: FocusSourceKind;
      sourceIndex: number;
      sourceItemId: string;
      title: string;
      description: string;
      impact: string | null;
      action: string | null;
      severity: ReviewSeverity;
      evidence: readonly ReviewAnalyticsFocusEvidence[];
      language: FocusLanguage;
    }>,
  ): FocusCandidate {
    const riskZoneCodes = this.resolveRiskZoneCodes(
      input.sourceKind,
      `${input.title} ${input.description}`,
    );
    const priority = this.resolvePriority(
      input.severity,
      input.sourceKind,
      riskZoneCodes,
    );
    const riskZones = riskZoneCodes.map(
      (code) => this.requireRiskZone(code).label[input.language],
    );

    return {
      id: `review-focus:${input.sourceItemId}`,
      sourceItemId: input.sourceItemId,
      sourceKind: input.sourceKind,
      sourceIndex: input.sourceIndex,
      title: this.truncateText(input.title, 300),
      description: this.truncateText(input.description, 900),
      impact: this.usefulDistinctText(input.impact, [
        input.title,
        input.description,
      ])
        ? this.truncateText(input.impact ?? "", 900)
        : null,
      action: this.usefulDistinctText(input.action, [
        input.title,
        input.description,
      ])
        ? this.truncateText(input.action ?? "", 900)
        : null,
      severity: input.severity,
      priority,
      riskZoneCodes,
      riskZones,
      evidence: input.evidence,
      score: this.calculateScore(
        input.severity,
        input.sourceKind,
        priority,
        riskZoneCodes,
        input.evidence.length,
      ),
    };
  }

  private buildGroups(
    candidates: readonly FocusCandidate[],
    language: FocusLanguage,
  ): readonly ReviewAnalyticsFocusGroup[] {
    const used = new Set<string>();
    const groups: ReviewAnalyticsFocusGroup[] = [];
    const qaStartCandidates = candidates.filter((candidate) =>
      this.shouldStartQa(candidate),
    );
    const qaStart = (
      qaStartCandidates.length > 0 ? qaStartCandidates : candidates
    ).slice(0, MAX_QA_START_ITEMS);

    this.pushGroup(groups, "qaStart", qaStart, used, language);

    for (const definition of GROUP_DEFINITIONS) {
      if (definition.code === "qaStart") {
        continue;
      }

      const groupCandidates = candidates
        .filter((candidate) => !used.has(candidate.id))
        .filter(
          (candidate) => this.resolveGroupCode(candidate) === definition.code,
        )
        .slice(0, MAX_GROUP_ITEMS);

      this.pushGroup(groups, definition.code, groupCandidates, used, language);
    }

    return groups;
  }

  private pushGroup(
    groups: ReviewAnalyticsFocusGroup[],
    code: FocusGroupCode,
    candidates: readonly FocusCandidate[],
    used: Set<string>,
    language: FocusLanguage,
  ): void {
    const uniqueCandidates = candidates.filter(
      (candidate) => !used.has(candidate.id),
    );

    if (uniqueCandidates.length === 0) {
      return;
    }

    for (const candidate of uniqueCandidates) {
      used.add(candidate.id);
    }

    const definition = this.requireGroupDefinition(code);

    groups.push({
      id: `review-focus-group:${code}`,
      title: definition.title[language],
      subtitle: definition.subtitle[language],
      items: uniqueCandidates.map((candidate) =>
        this.toItem(candidate, language),
      ),
    });
  }

  private toItem(
    candidate: FocusCandidate,
    language: FocusLanguage,
  ): ReviewAnalyticsFocusItem {
    const strongestZone = this.resolveStrongestRiskZone(
      candidate.riskZoneCodes,
    );
    const decisionQuestion = this.decisionQuestionFromCandidate(
      candidate,
      language,
    );

    return {
      id: candidate.id,
      title: candidate.title,
      priority: candidate.priority,
      priorityLabel: PRIORITY_LABELS[language][candidate.priority],
      riskZones: candidate.riskZones,
      summary: candidate.description,
      nextAction: candidate.action ?? this.buildQaFocus(candidate, language),
      owner: this.ownerFromCandidate(candidate, language),
      ...(decisionQuestion ? { decisionQuestion } : {}),
      qaFocus: candidate.action ?? this.buildQaFocus(candidate, language),
      pmAnalystFocus: this.buildPmAnalystFocus(candidate, language),
      businessImpact: candidate.impact ?? strongestZone.impact[language],
      preventedFailure: strongestZone.failure[language],
      unlocks: this.unlocksFromCandidate(candidate, language),
      sourceIssueIds: [candidate.sourceItemId],
      sourceIssueTitles: [candidate.title],
      evidence: candidate.evidence,
    };
  }

  private ownerFromCandidate(
    candidate: FocusCandidate,
    language: FocusLanguage,
  ): string {
    if (candidate.sourceKind === "dependencies") {
      return language === "en" ? "Integration owner" : "Владелец интеграции";
    }

    if (PM_ANALYST_SECTIONS.has(candidate.sourceKind)) {
      return language === "en" ? "PM/analyst" : "PM/аналитик";
    }

    return language === "en" ? "QA lead" : "QA lead";
  }

  private decisionQuestionFromCandidate(
    candidate: FocusCandidate,
    language: FocusLanguage,
  ): string | null {
    if (!PM_ANALYST_SECTIONS.has(candidate.sourceKind)) {
      return null;
    }

    return language === "en"
      ? `What exact rule should QA accept for: ${candidate.title}?`
      : `Какое точное правило QA должен принять по пункту: ${candidate.title}?`;
  }

  private unlocksFromCandidate(
    candidate: FocusCandidate,
    language: FocusLanguage,
  ): readonly string[] {
    if (candidate.sourceKind === "dependencies") {
      return language === "en"
        ? ["Stable integration checks", "Release confidence"]
        : ["Стабильные интеграционные проверки", "Уверенность перед релизом"];
    }

    if (PM_ANALYST_SECTIONS.has(candidate.sourceKind)) {
      return language === "en"
        ? ["Clear acceptance criteria", "Confident test design"]
        : ["Явные acceptance criteria", "Уверенный тест-дизайн"];
    }

    return language === "en"
      ? ["Focused regression coverage", "Risk-based QA start"]
      : ["Фокусное регресс-покрытие", "Risk-based старт QA"];
  }

  private buildQaFocus(
    candidate: FocusCandidate,
    language: FocusLanguage,
  ): string {
    if (language === "en") {
      if (candidate.sourceKind === "criticalChecks") {
        return `Start by validating this check against the source: ${candidate.title}. Cover the positive path, negative path, and repeated execution if state can change.`;
      }

      if (candidate.sourceKind === "dependencies") {
        return `Validate the dependency contract for: ${candidate.title}. Check success, provider error, timeout/unavailability, and product state after retry.`;
      }

      if (TEST_DESIGN_SECTIONS.has(candidate.sourceKind)) {
        return `Do not finalize coverage before this point is clarified: ${candidate.title}. Turn the confirmed rule into explicit acceptance checks.`;
      }

      return `Cover the scenario where this risk manifests: ${candidate.title}. Start from the highest-impact path and add negative/retry checks around the same evidence.`;
    }

    if (candidate.sourceKind === "criticalChecks") {
      return `Начать с проверки этого пункта по источнику: ${candidate.title}. Покрыть позитивный путь, негативный путь и повторное выполнение, если сценарий меняет состояние.`;
    }

    if (candidate.sourceKind === "dependencies") {
      return `Проверить контракт зависимости для пункта: ${candidate.title}. Нужны успех, ошибка провайдера, таймаут/недоступность и состояние продукта после ретрая.`;
    }

    if (TEST_DESIGN_SECTIONS.has(candidate.sourceKind)) {
      return `Не финализировать покрытие, пока не снят этот пункт: ${candidate.title}. После подтверждения превратить правило в явные acceptance-проверки.`;
    }

    return `Покрыть сценарий, в котором проявляется риск: ${candidate.title}. Начать с самого дорогого пути и добавить негативные/повторные проверки вокруг того же evidence.`;
  }

  private buildPmAnalystFocus(
    candidate: FocusCandidate,
    language: FocusLanguage,
  ): string {
    if (language === "en") {
      if (PM_ANALYST_SECTIONS.has(candidate.sourceKind)) {
        return `Give QA a concrete rule, expected result, and owner for this open point. Without that answer, test design will contain assumptions.`;
      }

      if (candidate.sourceKind === "dependencies") {
        return `Confirm the owner, readiness criteria, SLA/error semantics, and fallback behavior for the dependency before release confidence is claimed.`;
      }

      return `Confirm that the source-backed behavior is the intended product/business rule, especially for boundary, failure, and rollback scenarios.`;
    }

    if (PM_ANALYST_SECTIONS.has(candidate.sourceKind)) {
      return "Дать QA конкретное правило, ожидаемый результат и владельца решения по этому открытому пункту. Без ответа тест-дизайн будет содержать предположения.";
    }

    if (candidate.sourceKind === "dependencies") {
      return "Подтвердить владельца, критерии готовности, SLA/семантику ошибок и fallback-поведение зависимости до заявления релизной уверенности.";
    }

    return "Подтвердить, что поведение из источника является целевым продуктовым или бизнес-правилом, особенно для границ, ошибок и отката.";
  }

  private resolveRiskZoneCodes(
    sourceKind: FocusSourceKind,
    text: string,
  ): readonly RiskZoneCode[] {
    const normalized = text.toLocaleLowerCase("ru-RU");
    const codes = new Set<RiskZoneCode>();

    for (const zone of RISK_ZONES) {
      if (zone.keywords.some((keyword) => normalized.includes(keyword))) {
        codes.add(zone.code);
      }
    }

    for (const code of DEFAULT_SECTION_ZONES[sourceKind]) {
      codes.add(code);
    }

    return [...codes]
      .sort((left, right) => this.zoneRank(right) - this.zoneRank(left))
      .slice(0, 4);
  }

  private resolvePriority(
    severity: ReviewSeverity,
    sourceKind: FocusSourceKind,
    zones: readonly RiskZoneCode[],
  ): ReviewAnalyticsFocusPriority {
    if (severity === "critical") return "critical";
    if (severity === "high") return "high";

    const hasHighImpactZone = zones.some((zone) => HIGH_IMPACT_ZONES.has(zone));

    if (severity === "medium" && hasHighImpactZone) {
      return "high";
    }

    if (
      severity === "medium" ||
      sourceKind === "criticalChecks" ||
      sourceKind === "contradictions" ||
      sourceKind === "nonTestableAreas"
    ) {
      return "medium";
    }

    return "low";
  }

  private shouldStartQa(candidate: FocusCandidate): boolean {
    return (
      candidate.priority === "critical" ||
      candidate.priority === "high" ||
      candidate.sourceKind === "criticalChecks"
    );
  }

  private resolveGroupCode(candidate: FocusCandidate): FocusGroupCode {
    if (candidate.riskZoneCodes.includes("money")) {
      return "money";
    }

    if (candidate.riskZoneCodes.includes("regression")) {
      return "regression";
    }

    if (candidate.riskZoneCodes.includes("integration")) {
      return "integration";
    }

    if (PM_ANALYST_SECTIONS.has(candidate.sourceKind)) {
      return "pmAnalyst";
    }

    if (TEST_DESIGN_SECTIONS.has(candidate.sourceKind)) {
      return "testDesign";
    }

    return "releaseConfirmation";
  }

  private resolveStrongestRiskZone(
    codes: readonly RiskZoneCode[],
  ): RiskZoneDefinition {
    const [first] = codes;
    return this.requireRiskZone(first ?? "product");
  }

  private calculateScore(
    severity: ReviewSeverity,
    sourceKind: FocusSourceKind,
    priority: ReviewAnalyticsFocusPriority,
    zones: readonly RiskZoneCode[],
    evidenceCount: number,
  ): number {
    const zoneScore = zones.reduce(
      (total, zone) => total + this.zoneRank(zone),
      0,
    );
    const priorityBonus =
      priority === "critical" ? 22 : priority === "high" ? 14 : 0;

    return (
      SEVERITY_SCORE[severity] +
      SECTION_SCORE[sourceKind] +
      zoneScore +
      priorityBonus +
      Math.min(evidenceCount * 3, 12)
    );
  }

  private zoneRank(code: RiskZoneCode): number {
    if (code === "money") return 26;
    if (code === "compliance") return 24;
    if (code === "release") return 22;
    if (code === "regression") return 20;
    if (code === "integration") return 16;
    if (code === "operations") return 15;
    if (code === "users") return 14;
    if (code === "decisions") return 13;
    if (code === "testDesign") return 12;
    return 8;
  }

  private mapEvidence(
    references: readonly RequirementsEvidenceReference[],
  ): readonly ReviewAnalyticsFocusEvidence[] {
    const evidence = new Map<string, ReviewAnalyticsFocusEvidence>();

    for (const reference of references) {
      if (evidence.size >= MAX_EVIDENCE_ITEMS) {
        break;
      }

      const key = `${reference.evidenceId}:${reference.sourceId}`;
      if (evidence.has(key)) {
        continue;
      }

      const quote = this.truncateText(this.cleanText(reference.quote), 520);
      const url = reference.deepLinkUrl ?? reference.href ?? undefined;

      evidence.set(key, {
        sourceId: reference.sourceId,
        label: this.truncateText(this.cleanText(reference.label), 180),
        ...(quote.length > 0 ? { quote } : {}),
        ...(url ? { url } : {}),
      });
    }

    return [...evidence.values()];
  }

  private isCandidateTextUseful(title: string, description: string): boolean {
    return title.length >= 8 && description.length >= 18;
  }

  private usefulDistinctText(
    value: string | null,
    existingValues: readonly string[],
  ): boolean {
    const text = this.cleanText(value ?? "");

    return (
      text.length >= 18 &&
      !existingValues.some(
        (existing) =>
          this.cleanText(existing).toLocaleLowerCase("ru-RU") ===
          text.toLocaleLowerCase("ru-RU"),
      )
    );
  }

  private resolveLanguage(review: RequirementsReviewArtifact): FocusLanguage {
    const text = [
      review.taskSummary.title,
      review.taskSummary.goal,
      review.executiveSummary,
      ...FINDING_SECTION_KEYS.flatMap((section) =>
        review[section].flatMap((finding) => [
          finding.title,
          finding.description,
        ]),
      ),
      ...review.questions.flatMap((question) => [
        question.question,
        question.rationale,
      ]),
    ].join(" ");

    const cyrillicChars = text.match(/[А-Яа-яЁё]/g)?.length ?? 0;
    const latinChars = text.match(/[A-Za-z]/g)?.length ?? 0;

    return cyrillicChars >= 12 || cyrillicChars > latinChars * 0.35
      ? "ru"
      : "en";
  }

  private requireRiskZone(code: RiskZoneCode): RiskZoneDefinition {
    const zone = RISK_ZONES.find((item) => item.code === code);

    if (!zone) {
      throw new Error(
        `Review analytics focus risk zone is not configured: ${code}`,
      );
    }

    return zone;
  }

  private requireGroupDefinition(code: FocusGroupCode): FocusGroupDefinition {
    const definition = GROUP_DEFINITIONS.find((item) => item.code === code);

    if (!definition) {
      throw new Error(
        `Review analytics focus group is not configured: ${code}`,
      );
    }

    return definition;
  }

  private buildFallbackSourceId(
    sourceKind: FocusSourceKind,
    sourceIndex: number,
    parts: readonly string[],
  ): string {
    const hash = createHash("sha256")
      .update([sourceKind, String(sourceIndex), ...parts].join("\u0000"))
      .digest("hex")
      .slice(0, 16);

    return `review:auto:${sourceKind}:${sourceIndex + 1}:${hash}`;
  }

  private truncateText(value: string, maxLength: number): string {
    const text = this.cleanText(value);
    return text.length <= maxLength ? text : `${text.slice(0, maxLength - 1)}…`;
  }

  private cleanText(value: string): string {
    return value.replace(/\s+/g, " ").trim();
  }
}

function compareCandidates(
  left: FocusCandidate,
  right: FocusCandidate,
): number {
  if (right.score !== left.score) {
    return right.score - left.score;
  }

  if (right.evidence.length !== left.evidence.length) {
    return right.evidence.length - left.evidence.length;
  }

  return left.sourceIndex - right.sourceIndex;
}
