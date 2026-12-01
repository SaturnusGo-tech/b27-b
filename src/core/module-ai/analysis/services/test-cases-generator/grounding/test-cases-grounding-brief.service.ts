import { Injectable } from "@nestjs/common";

import type { SourceContext } from "../../../../context/types/source-context/model/source-context.types";
import type { SourceEvidenceSegment } from "../../../../context/types/source-evidence/model/source-evidence.types";
import type { RequirementsReviewArtifact } from "../../../types/requirements-review/requirements-review.types";
import type { TestCasesTmsKnowledgeProfile } from "../../../types/test-cases-tms-knowledge/test-cases-tms-knowledge.types";

export type TestCasesGroundingBrief = Readonly<{
  version: "test-cases-grounding-brief-v1";
  mode: "tms_style_available" | "source_only";
  matchedTmsExamplesCount: number;
  sourceCounts: Readonly<{
    trackerTasks: number;
    documentationBindings: number;
    evidenceSegments: number;
    visualEvidenceSegments: number;
  }>;
  rootTasks: readonly Readonly<{
    sourceId: string;
    key: string;
    title: string;
    status: string | null;
    tags: readonly string[];
  }>[];
  visualEvidence: readonly GroundingEvidenceExcerpt[];
  concreteEvidence: readonly GroundingEvidenceExcerpt[];
  reviewSignals: readonly string[];
  mandatoryRules: readonly string[];
  forbiddenVaguePhrases: readonly string[];
}>;

type GroundingEvidenceExcerpt = Readonly<{
  evidenceId: string;
  sourceId: string;
  evidenceKind: string;
  label: string;
  quote: string;
  href: string | null;
}>;

const MAX_ROOT_TASKS = 12;
const MAX_VISUAL_EVIDENCE = 20;
const MAX_CONCRETE_EVIDENCE = 48;
const MAX_QUOTE_CHARS = 700;

@Injectable()
export class TestCasesGroundingBriefService {
  build(
    context: SourceContext,
    review: RequirementsReviewArtifact | null,
    tmsKnowledge: TestCasesTmsKnowledgeProfile | null,
    language: "ru" | "en",
  ): TestCasesGroundingBrief {
    const matchedTmsExamplesCount = tmsKnowledge?.matchedExamplesCount ?? 0;
    const visualEvidence = context.evidenceSegments.filter(
      (segment) => segment.evidenceKind === "visual_observation",
    );

    return {
      version: "test-cases-grounding-brief-v1",
      mode: matchedTmsExamplesCount > 0 ? "tms_style_available" : "source_only",
      matchedTmsExamplesCount,
      sourceCounts: {
        trackerTasks: context.trackerTasks.length,
        documentationBindings: context.documentationBindings.length,
        evidenceSegments: context.evidenceSegments.length,
        visualEvidenceSegments: visualEvidence.length,
      },
      rootTasks: context.trackerTasks.slice(0, MAX_ROOT_TASKS).map((task) => ({
        sourceId: task.sourceId,
        key: task.key,
        title: task.title,
        status: task.status ?? null,
        tags: task.tags.slice(0, 12),
      })),
      visualEvidence: visualEvidence
        .slice(0, MAX_VISUAL_EVIDENCE)
        .map((segment) => this.toExcerpt(segment)),
      concreteEvidence: this.rankConcreteEvidence(context.evidenceSegments)
        .slice(0, MAX_CONCRETE_EVIDENCE)
        .map((segment) => this.toExcerpt(segment)),
      reviewSignals: this.reviewSignals(review),
      mandatoryRules: this.mandatoryRules(language, matchedTmsExamplesCount),
      forbiddenVaguePhrases: this.forbiddenVaguePhrases(language),
    };
  }

  private rankConcreteEvidence(
    evidenceSegments: readonly SourceEvidenceSegment[],
  ): readonly SourceEvidenceSegment[] {
    return [...evidenceSegments].sort((left, right) =>
      this.evidencePriority(right) - this.evidencePriority(left),
    );
  }

  private evidencePriority(segment: SourceEvidenceSegment): number {
    const quote = segment.quote.toLowerCase();
    const hasInteraction = /чат|агент|экран|кнопк|раздел|вкладк|форма|поле|crm|мобил|mobile|api|endpoint|url|макет|figma|скрин|показан|отображ/i.test(quote)
      ? 4
      : 0;
    const visual = segment.evidenceKind === "visual_observation" ? 8 : 0;
    const description = segment.evidenceKind === "tracker_description" ? 5 : 0;
    const comment = segment.evidenceKind === "tracker_comment" ? 4 : 0;
    const documentation = segment.evidenceKind === "documentation_text" ? 3 : 0;
    const hasExactValue = /[«"'`]|\b[A-ZА-Я0-9._-]{3,}\b|\b\d+[\w-]*\b/.test(segment.quote) ? 2 : 0;
    return visual + description + comment + documentation + hasInteraction + hasExactValue;
  }

  private toExcerpt(segment: SourceEvidenceSegment): GroundingEvidenceExcerpt {
    return {
      evidenceId: segment.evidenceId,
      sourceId: segment.sourceId,
      evidenceKind: segment.evidenceKind,
      label: segment.label,
      quote: safePreview(normalizeWhitespace(segment.quote), MAX_QUOTE_CHARS),
      href: segment.href,
    };
  }

  private reviewSignals(review: RequirementsReviewArtifact | null): readonly string[] {
    if (!review) return [];
    return [
      ...(review.reviewAnalyticsFocus?.groups.flatMap((group) =>
        group.items.flatMap((item) => [item.title, item.qaFocus, item.businessImpact]),
      ) ?? []),
      ...review.risks.flatMap((risk) => [risk.title, risk.action, risk.impact]),
      ...review.ambiguities.flatMap((ambiguity) => [ambiguity.title, ambiguity.action]),
      ...review.contradictions.flatMap((contradiction) => [contradiction.title, contradiction.action]),
      ...review.gaps.flatMap((gap) => [gap.title, gap.action]),
      ...review.dependencies.flatMap((dependency) => [dependency.title, dependency.action]),
      ...review.nonTestableAreas.flatMap((area) => [area.title, area.action]),
      ...review.criticalChecks.flatMap((check) => [check.title, check.action]),
      ...review.questions.map((question) => question.question),
    ].filter(Boolean).slice(0, 36);
  }

  private mandatoryRules(
    language: "ru" | "en",
    matchedTmsExamplesCount: number,
  ): readonly string[] {
    if (language === "en") {
      return [
        matchedTmsExamplesCount > 0
          ? "TMS examples may guide style only; current-source evidence remains mandatory."
          : "No relevant TMS style examples were found. Use source-only mode: every action, precondition and expected result must be derived from tracker/docs/visual evidence.",
        "Do not write placeholder preconditions like 'service accounts are configured' unless the evidence names the exact account, role, stand or configuration.",
        "Every user action must name the entry point: app, screen, section, chat, CRM page, API endpoint or exact UI control when evidence contains it.",
        "For chat-agent scenarios, include the exact channel/entrypoint and a quoted user utterance or a source-derived request text.",
        "Split unrelated product capabilities into separate test cases; do not pack meters, tickets, news and passes into one scenario.",
      ];
    }

    return [
      matchedTmsExamplesCount > 0
        ? "TMS-примеры могут задавать только стиль; факты текущего source context остаются обязательными."
        : "Релевантные TMS-примеры не найдены. Работай в source-only режиме: каждое действие, предусловие и expectedResult должны выводиться из tracker/docs/visual evidence.",
      "Не пиши placeholder-preconditions вроде 'сервисные аккаунты настроены', если evidence не называет конкретный аккаунт, роль, стенд или настройку.",
      "Каждое действие пользователя должно называть точку входа: приложение, экран, раздел, чат, страницу CRM, API endpoint или конкретный UI-control, если это есть в evidence.",
      "Для сценариев с чат-агентом указывай канал/точку входа и текст запроса пользователя в кавычках либо source-derived формулировку запроса.",
      "Разделяй разные возможности продукта на отдельные test cases; не объединяй показания счётчиков, заявки, новости и пропуска в один сценарий.",
    ];
  }

  private forbiddenVaguePhrases(language: "ru" | "en"): readonly string[] {
    return language === "en"
      ? [
          "service accounts are configured",
          "agent is deployed and available",
          "user is authorized",
          "send a request",
          "correct response is displayed",
          "works correctly",
          "required roles are configured",
        ]
      : [
          "необходимые сервисные аккаунты настроены",
          "агент развернут и доступен",
          "пользователь авторизован",
          "отправить запрос",
          "отображается корректный ответ",
          "работает корректно",
          "необходимые роли настроены",
        ];
  }
}

function normalizeWhitespace(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

function safePreview(value: string, limit: number): string {
  return value.length <= limit ? value : `${value.slice(0, limit - 3)}...`;
}
