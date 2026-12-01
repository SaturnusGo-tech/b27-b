import { Injectable } from "@nestjs/common";

import { StructuredLoggerService } from "../../../../../../../shared/observability/services/structured-logger/structured-logger.service";
import type { AnalysisAgentDecision } from "../../../../types/analysis-agent/analysis-agent.types";
import type { AnalysisAgentModelDecisionOutcome } from "../../runtime-types/analysis-agent-reasoning-runtime.types";

@Injectable()
export class AnalysisAgentDecisionTimeoutRunner {
  public constructor(private readonly logger: StructuredLoggerService) {}

  public async run(input: Readonly<{
    run: (signal: AbortSignal) => Promise<unknown>;
    timeoutMs: number;
    fallback: () => AnalysisAgentDecision;
    log: Readonly<Record<string, string | number | boolean | null>>;
  }>): Promise<unknown> {
    let timeout: NodeJS.Timeout | null = null;
    const controller = new AbortController();
    const guarded = input.run(controller.signal)
      .then((value): AnalysisAgentModelDecisionOutcome => ({ kind: "value", value }))
      .catch((error): AnalysisAgentModelDecisionOutcome => ({ kind: "error", error }));

    const timeoutSignal = new Promise<"timeout">((resolve) => {
      timeout = setTimeout(() => resolve("timeout"), input.timeoutMs);
      timeout.unref?.();
    });

    const outcome = await Promise.race([guarded, timeoutSignal]);
    if (timeout) clearTimeout(timeout);

    if (outcome === "timeout") {
      controller.abort("agent_reasoning_timeout");
      this.logger.warn("Analysis agent reasoning decision timed out", {
        module: "core/module-ai/agent",
        ...input.log,
        code: "AGENT_REASONING_TIMEOUT",
        timeoutMs: input.timeoutMs,
      });
      return input.fallback();
    }

    if (outcome.kind === "error") throw outcome.error;
    return outcome.value;
  }
}
