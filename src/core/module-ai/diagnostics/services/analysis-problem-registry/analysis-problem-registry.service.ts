import { Injectable } from "@nestjs/common";

import { AppConfigService } from "../../../../../shared/config/services/app-config/app-config.service";
import type { AiModelTarget } from "../../../analysis/types/ai-completions/ai-completions.types";
import type { AiCompletionFailure } from "../../../analysis/services/ai-chat-completion-failure/ai-chat-completion-failure.service";
import type {
  AnalysisProblem,
  AnalysisProblemDetails,
  AnalysisProblemsSummary,
  AnalysisProblemSeverity,
  AnalysisProblemSource,
} from "../../types/analysis-problem.types";
import { AnalysisProblemClassifierService } from "../analysis-problem-classifier/analysis-problem-classifier.service";

type UpsertProblemInput = Readonly<{
  id: string;
  source: AnalysisProblemSource;
  severity: AnalysisProblemSeverity;
  title: string;
  message: string;
  code: string;
  model: string | null;
  provider: string | null;
  role: string | null;
  statusCode: number | null;
  details: AnalysisProblemDetails;
}>;

type RequirementsReviewContextProblemInput = Readonly<{
  schemaName: string;
  streamKind: string;
  role: string;
  model: string | null;
  code: string;
  message: string;
  chunkId: string | null;
}>;

@Injectable()
export class AnalysisProblemRegistryService {
  private readonly problems = new Map<string, AnalysisProblem>();

  public constructor(
    private readonly config: AppConfigService,
    private readonly classifier: AnalysisProblemClassifierService,
  ) {}

  recordAiRuntimeFailure(
    input: Readonly<{ schemaName: string; prompt: string }>,
    target: AiModelTarget,
    error: AiCompletionFailure,
  ): void {
    const statusCode = this.classifier.status(error.metadata);
    const text = this.classifier.text(error.metadata);
    const title = this.classifier.titleForRuntime(error);
    const isRequirementsReviewContextProblem =
      error.code === "AI_REQUIREMENTS_REVIEW_SCHEMA_INVALID";

    this.upsert({
      id: `runtime:${target.model}:${error.code}:${statusCode ?? "unknown"}`,
      source: "ai_runtime",
      severity: isRequirementsReviewContextProblem
        ? "warning"
        : this.classifier.severity(statusCode, text),
      title,
      message: this.runtimeMessage(error, statusCode),
      code: error.code,
      model: target.model,
      provider: target.provider,
      role: target.role,
      statusCode,
      details: this.classifier.runtimeDetails(target, error, input),
    });
  }

  recordRequirementsReviewContextProblem(
    input: RequirementsReviewContextProblemInput,
  ): void {
    this.upsert({
      id: `runtime:requirements_review:${input.code}`,
      source: "ai_runtime",
      severity: "warning",
      title: "Недостаточно контекста для анализа",
      message:
        "SOVA не смогла собрать валидный requirements review по текущей задаче: в источниках мало проверяемых требований или связей. Добавьте описание, acceptance criteria, дочерние задачи, комментарии или документацию и запустите run заново.",
      code: input.code,
      model: input.model,
      provider: null,
      role: input.role,
      statusCode: null,
      details: {
        schemaName: input.schemaName,
        streamKind: input.streamKind,
        chunkId: input.chunkId,
        originalMessage: input.message,
        recommendation: "add_task_context_and_restart_run",
      },
    });
  }

  recordAiHealthFailure(input: UpsertProblemInput): void {
    this.upsert(input);
  }

  resolve(id: string): void {
    const current = this.problems.get(id);
    if (!current || current.status === "resolved") return;

    this.problems.set(id, {
      ...current,
      status: "resolved",
      lastSeenAt: new Date().toISOString(),
      resolvedAt: new Date().toISOString(),
    });
  }

  snapshot(): AnalysisProblemsSummary {
    this.evictExpiredRuntimeProblems();
    const active = [...this.problems.values()]
      .filter((problem) => problem.status === "active")
      .sort((left, right) => right.lastSeenAt.localeCompare(left.lastSeenAt))
      .slice(0, this.config.aiDiagnostics.maxProblems);

    return {
      generatedAt: new Date().toISOString(),
      total: active.length,
      criticalCount: active.filter((problem) => problem.severity === "critical").length,
      warningCount: active.filter((problem) => problem.severity === "warning").length,
      problems: active,
    };
  }

  private upsert(input: UpsertProblemInput): void {
    const now = new Date().toISOString();
    const current = this.problems.get(input.id);

    this.problems.set(input.id, {
      ...input,
      status: "active",
      count: (current?.count ?? 0) + 1,
      firstSeenAt: current?.firstSeenAt ?? now,
      lastSeenAt: now,
      resolvedAt: null,
    });
  }

  private evictExpiredRuntimeProblems(): void {
    const expiresBefore = Date.now() - this.config.aiDiagnostics.runtimeTtlMs;

    for (const [id, problem] of this.problems.entries()) {
      if (problem.source !== "ai_runtime") continue;
      if (new Date(problem.lastSeenAt).getTime() >= expiresBefore) continue;
      this.problems.delete(id);
    }
  }

  private runtimeMessage(error: AiCompletionFailure, status: number | null): string {
    if (error.code === "AI_REQUIREMENTS_REVIEW_SCHEMA_INVALID") {
      return "SOVA не смогла собрать валидный requirements review по текущей задаче: в источниках мало проверяемых требований или связей. Добавьте описание, acceptance criteria, дочерние задачи, комментарии или документацию и запустите run заново.";
    }

    const statusText = status ? `HTTP ${status}. ` : "";
    return `${statusText}${error.message}`;
  }
}
