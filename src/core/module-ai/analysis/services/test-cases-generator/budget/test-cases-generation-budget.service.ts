import { Injectable } from "@nestjs/common";

import { AppConfigService } from "../../../../../../shared/config/services/app-config/app-config.service";
import { StructuredLoggerService } from "../../../../../../shared/observability/services/structured-logger/structured-logger.service";
import type { SourceContext } from "../../../../context/types/source-context/model/source-context.types";
import type {
  GeneratedTestCase,
  TestCasesArtifact,
  TestCasesGenerationBudget,
} from "../../../types/test-cases/test-cases.types";

const MINIMUM_REASONABLE_TEST_CASE_COUNT = 1;
const MAX_EFFECTIVE_MINIMUM_COUNT = 1;
const ADAPTIVE_SOFT_TARGET_CAP = 24;
const ADAPTIVE_HARD_MAX_CAP = 30;
const PRIORITY_SCORE: Record<GeneratedTestCase["priority"], number> = {
  critical: 400,
  high: 300,
  medium: 200,
  low: 100,
};
const TYPE_SCORE: Record<GeneratedTestCase["testType"], number> = {
  functional: 50,
  integration: 45,
  negative: 40,
  boundary: 35,
  regression: 25,
};

@Injectable()
export class TestCasesGenerationBudgetService {
  constructor(
    private readonly config: AppConfigService,
    private readonly logger: StructuredLoggerService,
  ) {}

  resolveGlobal(context: SourceContext, chunkCount = 1): TestCasesGenerationBudget {
    const configured = this.config.testCases.generationBudget;
    const publicationCap = Math.max(
      MINIMUM_REASONABLE_TEST_CASE_COUNT,
      this.config.tms.maxCasesPerPublication,
    );
    const configuredMaxCount = Math.min(
      publicationCap,
      Math.max(MINIMUM_REASONABLE_TEST_CASE_COUNT, configured.maxCount),
    );
    const minCount = Math.min(
      configuredMaxCount,
      Math.max(
        MINIMUM_REASONABLE_TEST_CASE_COUNT,
        Math.min(configured.minCount, MAX_EFFECTIVE_MINIMUM_COUNT),
      ),
    );
    const adaptiveTargetCount = this.resolveAdaptiveSoftTarget(context);
    const targetCount = Math.min(
      configuredMaxCount,
      Math.max(
        minCount,
        Math.min(configured.targetCount, adaptiveTargetCount),
      ),
    );
    const maxCount = Math.min(
      configuredMaxCount,
      Math.max(
        targetCount,
        Math.min(ADAPTIVE_HARD_MAX_CAP, Math.ceil(targetCount * 1.5)),
      ),
    );

    return {
      mode: "global",
      minCount,
      targetCount,
      maxCount,
      chunkCount: Math.max(1, chunkCount),
      chunkIndex: null,
      chunkTargetCount: targetCount,
      chunkMaxCount: maxCount,
      publicationCap,
      sourceCount: context.sourceIndex.usedSourceIds.length,
      trackerTasksCount: context.trackerTasks.length,
      documentationBindingsCount: context.documentationBindings.length,
      evidenceSegmentsCount: context.evidenceSegments.length,
    };
  }


  selectGenerationContexts(
    contexts: readonly SourceContext[],
    rootContext: SourceContext,
  ): readonly SourceContext[] {
    const maxGenerationChunks = Math.max(
      1,
      this.config.testCases.generationBudget.maxGenerationChunks,
    );
    if (contexts.length <= maxGenerationChunks) return contexts;

    const selected = this.rankContexts(contexts)
      .slice(0, maxGenerationChunks)
      .sort((left, right) => left.index - right.index)
      .map((entry) => entry.context);

    this.logger.info("AI test cases generation chunks compacted by budget", {
      module: "core/module-ai/analysis",
      operation: "test_cases_generation_chunk_budget_compaction",
      originalChunksCount: contexts.length,
      selectedChunksCount: selected.length,
      omittedChunksCount: contexts.length - selected.length,
      maxGenerationChunks,
      targetCount: this.config.testCases.generationBudget.targetCount,
      maxCount: this.config.testCases.generationBudget.maxCount,
      rootSourceCount: rootContext.sourceIndex.usedSourceIds.length,
      rootTrackerTasksCount: rootContext.trackerTasks.length,
      rootEvidenceSegmentsCount: rootContext.evidenceSegments.length,
    });

    return selected;
  }

  resolveChunk(
    globalBudget: TestCasesGenerationBudget,
    chunkIndex: number,
    chunk: SourceContext,
  ): TestCasesGenerationBudget {
    const chunkCount = Math.max(1, globalBudget.chunkCount);
    const safeIndex = Math.min(Math.max(1, chunkIndex), chunkCount);
    const targetBase = Math.floor(globalBudget.targetCount / chunkCount);
    const targetRemainder = globalBudget.targetCount % chunkCount;
    const configuredChunkMax = Math.max(
      MINIMUM_REASONABLE_TEST_CASE_COUNT,
      this.config.testCases.generationBudget.maxCasesPerChunk,
    );
    const chunkTargetCount = Math.min(
      configuredChunkMax,
      Math.max(
        1,
        targetBase + (safeIndex <= targetRemainder ? 1 : 0),
      ),
    );
    const maxBase = Math.ceil(globalBudget.maxCount / chunkCount);
    const chunkMaxCount = Math.max(
      chunkTargetCount,
      Math.min(
        configuredChunkMax,
        maxBase + 1,
      ),
    );

    return {
      ...globalBudget,
      mode: "chunk",
      chunkIndex: safeIndex,
      chunkTargetCount,
      chunkMaxCount,
      sourceCount: chunk.sourceIndex.usedSourceIds.length,
      trackerTasksCount: chunk.trackerTasks.length,
      documentationBindingsCount: chunk.documentationBindings.length,
      evidenceSegmentsCount: chunk.evidenceSegments.length,
    };
  }

  compact(
    artifact: TestCasesArtifact,
    context: SourceContext,
    budget: TestCasesGenerationBudget,
  ): TestCasesArtifact {
    const effective = this.effectiveCounts(budget);
    const uniqueCases = this.deduplicate(artifact.cases);
    const compacted = this.selectCases(uniqueCases, effective);
    const normalizedCases = this.withStableSequentialIds(compacted);

    if (artifact.cases.length !== normalizedCases.length) {
      this.logger.info("AI test cases artifact compacted by generation budget", {
        module: "core/module-ai/analysis",
        operation: "test_cases_generation_budget_compaction",
        originalCasesCount: artifact.cases.length,
        deduplicatedCasesCount: uniqueCases.length,
        compactedCasesCount: normalizedCases.length,
        minCount: effective.minCount,
        targetCount: effective.targetCount,
        maxCount: effective.maxCount,
        budgetMode: budget.mode,
        chunkIndex: budget.chunkIndex,
        publicationCap: budget.publicationCap,
        sourceCount: context.sourceIndex.usedSourceIds.length,
      });
    }

    if (normalizedCases.length < effective.minCount) {
      this.logger.warn("AI test cases artifact is below effective quality floor after compaction", {
        module: "core/module-ai/analysis",
        operation: "test_cases_generation_budget_minimum_warning",
        casesCount: normalizedCases.length,
        minCount: effective.minCount,
        targetCount: effective.targetCount,
        maxCount: effective.maxCount,
        budgetMode: budget.mode,
        chunkIndex: budget.chunkIndex,
        sourceCount: context.sourceIndex.usedSourceIds.length,
      });
    }

    return {
      ...artifact,
      cases: normalizedCases,
    };
  }


  private rankContexts(
    contexts: readonly SourceContext[],
  ): readonly Readonly<{ index: number; context: SourceContext; score: number }>[] {
    const ranked = contexts.map((context, index) => ({
      index,
      context,
      score: this.contextScore(context),
    }));
    const bySource = new Map<string, Readonly<{ index: number; context: SourceContext; score: number }>>();

    for (const entry of ranked) {
      const sourceKey = entry.context.sourceIndex.primarySourceIds[0] ??
        entry.context.sourceIndex.usedSourceIds[0] ??
        `chunk:${entry.index}`;
      const existing = bySource.get(sourceKey);
      if (!existing || entry.score > existing.score) {
        bySource.set(sourceKey, entry);
      }
    }

    const sourceLeaders = [...bySource.values()]
      .sort((left, right) => right.score - left.score || left.index - right.index);
    const selected = new Map<number, Readonly<{ index: number; context: SourceContext; score: number }>>();
    for (const entry of sourceLeaders) {
      selected.set(entry.index, entry);
    }

    for (const entry of ranked.sort((left, right) => right.score - left.score || left.index - right.index)) {
      selected.set(entry.index, entry);
    }

    return [...selected.values()];
  }

  private contextScore(context: SourceContext): number {
    const visualEvidenceCount = context.evidenceSegments.filter(
      (segment) => segment.evidenceKind === "visual_observation",
    ).length;
    const textualEvidenceCount = Math.max(
      0,
      context.evidenceSegments.length - visualEvidenceCount,
    );
    const sourceCount = new Set(context.sourceIndex.usedSourceIds).size;
    const contextDensity = Math.min(40, Math.floor(context.aiContextText.length / 2_000));

    return context.trackerTasks.length * 140 +
      context.documentationBindings.length * 110 +
      sourceCount * 35 +
      visualEvidenceCount * 16 +
      Math.min(48, textualEvidenceCount * 2) +
      contextDensity;
  }

  private resolveAdaptiveSoftTarget(context: SourceContext): number {
    const trackerTasksCount = context.trackerTasks.length;
    const documentationBindingsCount = context.documentationBindings.length;
    const visualEvidenceCount = context.evidenceSegments.filter(
      (segment) => segment.evidenceKind === "visual_observation",
    ).length;
    const rawTarget = 5 +
      Math.ceil(trackerTasksCount * 0.55) +
      Math.ceil(documentationBindingsCount * 0.35) +
      Math.min(4, Math.ceil(visualEvidenceCount / 10));

    return Math.min(
      ADAPTIVE_SOFT_TARGET_CAP,
      Math.max(MINIMUM_REASONABLE_TEST_CASE_COUNT, rawTarget),
    );
  }

  private effectiveCounts(
    budget: TestCasesGenerationBudget,
  ): Readonly<{ minCount: number; targetCount: number; maxCount: number }> {
    if (budget.mode === "chunk") {
      return {
        minCount: Math.min(1, budget.chunkTargetCount),
        targetCount: budget.chunkTargetCount,
        maxCount: budget.chunkMaxCount,
      };
    }

    return {
      minCount: budget.minCount,
      targetCount: budget.targetCount,
      maxCount: budget.maxCount,
    };
  }

  private deduplicate(
    cases: readonly GeneratedTestCase[],
  ): readonly GeneratedTestCase[] {
    const byKey = new Map<string, GeneratedTestCase>();

    for (const item of cases) {
      const key = this.semanticKey(item);
      const existing = byKey.get(key);
      if (!existing || this.caseScore(item) > this.caseScore(existing)) {
        byKey.set(key, item);
      }
    }

    return [...byKey.values()];
  }

  private selectCases(
    cases: readonly GeneratedTestCase[],
    budget: Readonly<{ minCount: number; targetCount: number; maxCount: number }>,
  ): readonly GeneratedTestCase[] {
    const ranked = [...cases].sort((left, right) => this.caseScore(right) - this.caseScore(left));
    const qualityRanked = ranked.filter((item) => this.isHighValueCase(item));
    const genericFallbackCount = Math.min(
      budget.targetCount,
      Math.max(budget.minCount, 3),
    );
    const candidates = qualityRanked.length > 0
      ? qualityRanked
      : ranked.slice(0, genericFallbackCount);
    const selected: GeneratedTestCase[] = [];
    const selectedKeys = new Set<string>();

    const push = (item: GeneratedTestCase): void => {
      if (selected.length >= budget.maxCount) return;
      const semanticKey = this.semanticKey(item);
      if (selectedKeys.has(item.id) || selectedKeys.has(semanticKey)) return;
      selected.push(item);
      selectedKeys.add(item.id);
      selectedKeys.add(semanticKey);
    };

    for (const item of candidates) {
      if (selected.length >= budget.targetCount) break;
      push(item);
    }

    for (const item of ranked) {
      if (selected.length >= budget.minCount) break;
      push(item);
    }

    return selected.slice(0, budget.maxCount);
  }

  private withStableSequentialIds(
    cases: readonly GeneratedTestCase[],
  ): readonly GeneratedTestCase[] {
    return cases.map((item, index) => ({
      ...item,
      id: `TC-${String(index + 1).padStart(3, "0")}`,
    }));
  }

  private caseScore(item: GeneratedTestCase): number {
    const sourceCount = new Set(item.trace?.sourceIds ?? item.sourceIds).size;
    const stepCount = item.steps.length;
    const qualityScore = this.isHighValueCase(item) ? 90 : 0;
    const specificityScore = Math.min(
      80,
      Math.floor((item.objective.length + item.preconditions.join(" ").length) / 80) +
        stepCount * 8 +
        sourceCount * 12,
    );

    return PRIORITY_SCORE[item.priority] + TYPE_SCORE[item.testType] + specificityScore + qualityScore;
  }

  private isHighValueCase(item: GeneratedTestCase): boolean {
    if (item.priority === "critical" || item.priority === "high") return true;
    if (item.testType === "negative" || item.testType === "integration" || item.testType === "boundary") {
      return true;
    }

    const sourceCount = new Set(item.trace?.sourceIds ?? item.sourceIds).size;
    const text = this.caseText(item);
    const hasRiskSignal = /деньг|оплат|платеж|эквайр|сбп|подписк|доступ|роль|прав|токен|секрет|утеч|безопас|персональн|данн|потер|регресс|массов|интеграц|ошиб|негатив|границ|блокир|заявк|пропуск|счетчик|показани|домофон|баннер|уведом|поиск|диплинк|заказ|приложен|алис|люди|сервис|виджет|консьерж|чат|питом|избран|каталог|бронир|ипотек|приемк|critical|high|risk|security|payment|subscription|access|token|regression|boundary|negative/.test(text);

    return hasRiskSignal || item.steps.length >= 3 || (sourceCount > 1 && item.steps.length >= 2);
  }

  private caseText(item: GeneratedTestCase): string {
    return this.normalize([
      item.title,
      item.objective,
      item.preconditions.join("\n"),
      item.steps
        .map((step) => `${step.action}\n${step.expectedResult}`)
        .join("\n"),
    ].filter(Boolean).join("\n"));
  }

  private semanticKey(item: GeneratedTestCase): string {
    const firstAction = item.steps[0]?.action ?? "";
    return this.normalize([
      item.title,
      item.objective,
      firstAction,
    ].join("\n"));
  }

  private normalize(value: string): string {
    return value
      .toLowerCase()
      .replace(/tc-[a-z0-9-]+/gi, "")
      .replace(/[«»"'`.,:;!?()[\]{}]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }
}
