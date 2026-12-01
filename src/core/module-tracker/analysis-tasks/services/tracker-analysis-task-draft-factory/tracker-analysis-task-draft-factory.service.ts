import { Injectable } from "@nestjs/common";

import { AppConfigService } from "../../../../../shared/config/services/app-config/app-config.service";
import type { AnalysisScopeResultArtifact } from "../../../../module-ai/analysis/types/analysis-result/analysis-result.types";
import { AnalysisAgentMetadataService } from "../../../../module-ai/agent/services/analysis-agent-metadata/analysis-agent-metadata.service";
import type { AnalysisScopePlan } from "../../../../module-ai/sessions/types/analysis-scope/analysis-scope.types";
import { AnalysisMode } from "../../../../module-ai/sessions/types/analysis-mode/analysis-mode";
import type { AnalysisSessionRecord } from "../../../../module-ai/sessions/types/analysis-session/analysis-session.types";
import type { TmsPublicationReceipt } from "../../../../module-test-management/tms-boundary/types/tms-publication/tms-publication.types";
import { TRACKER_ANALYSIS_MODE_LABELS } from "../../constants/analysis-mode-labels/analysis-mode-labels.constants";
import type {
  AnalysisTrackerTaskDraft,
  AnalysisTrackerTaskTmsPlanLink,
} from "../../types/analysis-tracker-task/analysis-tracker-task.types";

type TrackerAnalysisTaskDescriptionOptions = Readonly<{
  tmsPublication?: TmsPublicationReceipt | null;
}>;

@Injectable()
export class TrackerAnalysisTaskDraftFactoryService {
  public constructor(
    private readonly config: AppConfigService,
    private readonly agentMetadata: AnalysisAgentMetadataService,
  ) {}

  create(
    session: AnalysisSessionRecord,
    plan: AnalysisScopePlan,
    options: TrackerAnalysisTaskDescriptionOptions = {},
  ): AnalysisTrackerTaskDraft {
    return {
      sessionId: session.sessionId,
      scopeId: plan.scopeId,
      sourceIssueKey: plan.root.key,
      summary: `Sova QA: ${plan.root.key}`,
      description: this.createRunningDescription(session, plan, options),
    };
  }

  createRunningDescription(
    session: AnalysisSessionRecord,
    plan: AnalysisScopePlan,
    options: TrackerAnalysisTaskDescriptionOptions = {},
  ): string {
    const en = session.request.language === "en";
    return [
      this.buildAgentModeBlock(session),
      this.buildDescription({
        sourceIssueKey: plan.root.key,
        scopeIndex: plan.scopeIndex,
        scopesTotal: plan.scopesTotal,
        session,
        resultLinkLabel: en ? "open analysis" : "открыть анализ",
        resultUrl: this.buildProgressUrl(session.sessionId),
        tmsPlanLink: this.buildTmsPlanLink(options.tmsPublication),
      }),
    ].join("\n\n");
  }

  createCompletedDescription(
    session: AnalysisSessionRecord,
    scope: AnalysisScopeResultArtifact,
  ): string {
    return [
      this.buildAgentModeBlock(session),
      this.buildDescription({
        sourceIssueKey: scope.trackerKey,
        scopeIndex: scope.scopeIndex,
        scopesTotal: scope.scopesTotal,
        session,
        resultLinkLabel: this.resultLinkLabel(
          session.mode,
          session.request.language,
        ),
        resultUrl: this.buildCompletedResultUrl(session),
        tmsPlanLink: this.buildTmsPlanLink(scope.tmsPublication),
      }),
    ].join("\n\n");
  }


  private buildAgentModeBlock(session: AnalysisSessionRecord): string {
    const agentMode = this.agentMetadata.build({
      mode: session.mode,
      modelSelection: session.request.modelSelection,
    });

    return [
      session.request.language === "en"
        ? "## Sova · agent analysis contour"
        : "## Sova · агентский контур анализа",
      "",
      session.request.language === "en"
        ? `- Agent mode: **${agentMode.executionMode === "external" ? "external models" : "internal models"}**`
        : `- Режим агента: **${agentMode.executionMode === "external" ? "внешние модели" : "внутренние модели"}**`,
      session.request.language === "en"
        ? "- Execution: multi-step plan, context acquisition, result generation and readiness verification."
        : "- Исполнение: многошаговый план, сбор контекста, генерация результата и проверка готовности.",
      "",
      session.request.language === "en"
        ? "### Agent route models"
        : "### Модели агентского маршрута",
      ...agentMode.models.map((model) =>
        session.request.language === "en"
          ? [
              `- ${model.providerScope === "external" ? "External" : "Internal"}: \`${model.modelId}\``,
              `  - Name: ${model.label}`,
              `  - Role: ${model.roleLabels.join(", ")}`,
              `  - Route: ${model.routeLabel}`,
            ].join("\n")
          : [
              `- ${model.providerScope === "external" ? "Внешняя" : "Внутренняя"}: \`${model.modelId}\``,
              `  - Название: ${model.label}`,
              `  - Роль: ${model.roleLabels.join(", ")}`,
              `  - Маршрут: ${model.routeLabel}`,
            ].join("\n"),
      ),
    ].join("\n");
  }

  private buildDescription(input: Readonly<{
    sourceIssueKey: string;
    scopeIndex: number;
    scopesTotal: number;
    session: AnalysisSessionRecord;
    resultLinkLabel: string;
    resultUrl: string;
    tmsPlanLink: AnalysisTrackerTaskTmsPlanLink | null;
  }>): string {
    const en = input.session.request.language === "en";
    const lines = [
      en
        ? "Automatically created by Sova to support analysis runs for the source issue."
        : "Автоматически создано Sova для сопровождения аналитических запусков по исходной задаче.",
      "",
      `${en ? "- Source issue" : "- Исходная задача"}: \`${input.sourceIssueKey}\``,
      `${en ? "- Mode" : "- Режим"}: ${this.modeLabel(input.session.mode, input.session.request.language)}`,
      `${en ? "- Analysis scope" : "- Контур анализа"}: ${input.scopeIndex}/${input.scopesTotal}`,
      `${en ? "- Sova session" : "- Сессия Sova"}: \`${input.session.sessionId}\``,
      `${en ? "- Sova analysis" : "- Анализ Sova"}: [${input.resultLinkLabel}](${input.resultUrl})`,
      ...this.tmsPlanLines(input.tmsPlanLink, en),
      "",
      en
        ? "This workspace report links to the source issue and this analysis session."
        : "Отчёт связан с исходной задачей и этой сессией анализа.",
    ];

    return lines.join("\n");
  }

  private tmsPlanLines(
    link: AnalysisTrackerTaskTmsPlanLink | null,
    en: boolean,
  ): readonly string[] {
    if (!link) return [];

    const lines = [
      `${en ? "- TMS test plan" : "- TMS test plan"}: [${link.testPlanId}](${link.url})`,
    ];

    if (link.testSuiteId) {
      lines.push(`${en ? "- TMS suite" : "- TMS suite"}: \`${link.testSuiteId}\``);
    }
    if (link.iterationId) {
      lines.push(`${en ? "- TMS run" : "- TMS run"}: \`${link.iterationId}\``);
    }
    if (link.executionStatus !== "not_requested") {
      lines.push(`${en ? "- TMS execution status" : "- Статус запуска TMS"}: \`${link.executionStatus}\``);
    }

    return lines;
  }

  private buildTmsPlanLink(
    publication: TmsPublicationReceipt | null | undefined,
  ): AnalysisTrackerTaskTmsPlanLink | null {
    const plan = publication?.planPublication;
    if (!publication || !plan || plan.status !== "created" || !plan.testPlanId) {
      return null;
    }

    return {
      projectId: publication.projectId,
      testPlanId: plan.testPlanId,
      testSuiteId: plan.testSuiteId,
      iterationId: plan.iterationId,
      executionStatus: plan.executionStatus,
      url: plan.testPlanUrl ?? `/api/workspace/exports/${encodeURIComponent(plan.testPlanId)}`,
    };
  }

  private modeLabel(mode: AnalysisMode, language: "ru" | "en"): string {
    if (language !== "en") {
      return TRACKER_ANALYSIS_MODE_LABELS[mode];
    }

    if (mode === AnalysisMode.TestCasesOnly) {
      return "Test cases";
    }

    return mode === AnalysisMode.RequirementsReview
      ? "Requirements review"
      : "Requirements review and test cases";
  }

  private resultLinkLabel(mode: AnalysisMode, language: "ru" | "en"): string {
    if (language === "en") {
      return mode === AnalysisMode.TestCasesOnly
        ? "open test cases"
        : "open review";
    }

    return mode === AnalysisMode.TestCasesOnly
      ? "перейти к тест-кейсам"
      : "перейти к ревью";
  }

  private buildProgressUrl(sessionId: string): string {
    return this.buildWebAppUrl(`analysis/${encodeURIComponent(sessionId)}`);
  }

  private buildCompletedResultUrl(session: AnalysisSessionRecord): string {
    const sessionId = encodeURIComponent(session.sessionId);
    const resultPath =
      session.mode === AnalysisMode.TestCasesOnly
        ? `analysis/${sessionId}/test-cases`
        : `analysis/${sessionId}/review`;

    return this.buildWebAppUrl(resultPath);
  }

  private buildWebAppUrl(path: string): string {
    return new URL(path, `${this.config.sovaWebAppBaseUrl}/`).toString();
  }
}
