import { Injectable } from "@nestjs/common";

import { AiOutputError } from "../../../../../shared/errors/exceptions/ai-output/ai-output.error";
import { classifySourceEvidenceRole } from "../../../context/services/source-evidence-role-classifier/source-evidence-role-classifier";
import type { SourceContext } from "../../../context/types/source-context/model/source-context.types";
import type {
  GeneratedTestCase,
  TestCasesArtifact,
  TestCaseStep,
} from "../../types/test-cases/test-cases.types";

type SourceIdRepairIndex = Readonly<{
  known: ReadonlySet<string>;
  aliases: ReadonlyMap<string, string>;
}>;

type SpecificityIssue = Readonly<{
  caseId: string;
  field: "preconditions" | "steps" | "expectedResult" | "objective" | "trace";
  message: string;
}>;

const ENTRYPOINT_RE = /\b(чат|экран|раздел|вкладк|форма|поле|кнопк|страниц|crm|мобил|mobile|прилож|личн(?:ый|ом)? кабинет|api|endpoint|url|web|ios|android|hq|макет|figma)\b/i;
const REQUEST_ACTION_RE = /^\s*(отправить|написать|задать|ввести)\s+(запрос|сообщение|вопрос)\b/i;
const VAGUE_PRECONDITION_RE = /\b(агент|сервис|backend|бекенд|система)\b.{0,40}\b(развернут|доступен|работает)|\b(необходимые\s+)?(сервисные\s+)?аккаунты?\b.{0,40}\b(настроены?|созданы?)|\b(необходимые\s+)?роли\b.{0,40}\b(настроены?|выданы?)|\bпользователь\s+авторизован\b|\bдоступы\s+настроены\b/i;
const GENERIC_EXPECTED_RE = /\b(корректн|успешн|без\s+ошибок|ожидаем(?:ый|ое)|правильн(?:ый|о)|валидн(?:ый|о))\b/i;
const CONCRETE_ASSERTION_RE = /\b(статус|код|текст|сообщение|карточк|кнопк|экран|поле|значени|сч[её]тчик|заявк|новост|пропуск|ук|дом|квартир|ошибк|toast|banner|модал|таблиц|иконк|редирект|response|json|http|200|400|403|404|500)\b/i;
const BAD_TITLE_RE = /\b(проверка|проверить|корректн|валидн|работоспособност|check|verify|valid|correct)\b/i;
const COMPOUND_STEP_RE = /\bи\s+(нажать|выбрать|ввести|перейти|открыть|отметить|заполнить|сохранить|создать|добавить|удалить|проверить|сравнить|click|select|enter|open|save|create|add|delete)\b/i;

@Injectable()
export class TestCasesSemanticValidatorService {
  validate(
    artifact: TestCasesArtifact,
    context: SourceContext,
  ): TestCasesArtifact {
    this.assertUniqueCaseIds(artifact);

    const repairIndex = this.createRepairIndex(context);
    const repairedCases = artifact.cases.map((testCase) =>
      this.repairCaseSourceIds(testCase, repairIndex),
    );
    const repaired = {
      ...artifact,
      cases: repairedCases,
    };

    this.assertHumanRunnableSpecificity(repaired, context);

    return repaired;
  }

  private assertUniqueCaseIds(artifact: TestCasesArtifact): void {
    const ids = new Set<string>();

    for (const testCase of artifact.cases) {
      if (ids.has(testCase.id)) {
        throw new AiOutputError(
          "AI_TEST_CASE_DUPLICATE_ID",
          "AI provider returned duplicate test case identifiers",
        );
      }

      ids.add(testCase.id);
    }
  }

  private assertHumanRunnableSpecificity(
    artifact: TestCasesArtifact,
    context: SourceContext,
  ): void {
    const issues = artifact.cases.flatMap((testCase) =>
      this.specificityIssues(testCase),
    );

    const visualIssues = this.visualEvidenceIssues(artifact, context);
    const allIssues = [...issues, ...visualIssues];

    if (allIssues.length === 0) return;

    const severeCaseIds = new Set(
      artifact.cases
        .filter((testCase) =>
          issues.filter((issue) => issue.caseId === testCase.id).length >= 2,
        )
        .map((testCase) => testCase.id),
    );
    const issueRatio = allIssues.length / Math.max(artifact.cases.length, 1);

    if (severeCaseIds.size > 0 || issueRatio >= 0.35 || visualIssues.length > 0) {
      throw new AiOutputError(
        "AI_TEST_CASES_LOW_SPECIFICITY",
        "AI test cases contain vague, non-runnable QA steps or ignored visual evidence",
        {
          issuesCount: allIssues.length,
          severeCasesCount: severeCaseIds.size,
          issuePreview: allIssues
            .slice(0, 8)
            .map((issue) => `${issue.caseId}:${issue.field}:${issue.message}`)
            .join(" | "),
        },
      );
    }
  }

  private specificityIssues(testCase: GeneratedTestCase): readonly SpecificityIssue[] {
    const issues: SpecificityIssue[] = [];

    if (BAD_TITLE_RE.test(testCase.title)) {
      issues.push({
        caseId: testCase.id,
        field: "objective",
        message: "title contains QA filler words instead of product path and business scenario",
      });
    }

    if (this.isVagueText(testCase.objective) && !CONCRETE_ASSERTION_RE.test(testCase.objective)) {
      issues.push({
        caseId: testCase.id,
        field: "objective",
        message: "generic objective without observable product assertion",
      });
    }

    if (testCase.preconditions.length === 0) {
      issues.push({
        caseId: testCase.id,
        field: "preconditions",
        message: "missing standalone preconditions",
      });
    }

    if (testCase.entryPoint && this.isVagueText(testCase.entryPoint) && !ENTRYPOINT_RE.test(testCase.entryPoint)) {
      issues.push({
        caseId: testCase.id,
        field: "steps",
        message: "entryPoint is not concrete enough for a human QA",
      });
    }

    for (const precondition of testCase.preconditions) {
      if (this.isVaguePrecondition(precondition)) {
        issues.push({
          caseId: testCase.id,
          field: "preconditions",
          message: "placeholder precondition without concrete stand, role, account or data",
        });
        break;
      }
    }

    const compoundActions = testCase.steps.filter((step) => COMPOUND_STEP_RE.test(normalize(step.action)));
    if (compoundActions.length > 0) {
      issues.push({
        caseId: testCase.id,
        field: "steps",
        message: "step contains multiple actions; one step must be one action",
      });
    }

    const genericActions = testCase.steps.filter((step) => this.isGenericAction(step));
    if (genericActions.length > 0) {
      issues.push({
        caseId: testCase.id,
        field: "steps",
        message: "generic action without entry point, exact user input/control or API surface",
      });
    }

    const genericExpected = testCase.steps.filter((step) => this.isGenericExpectedResult(step));
    if (genericExpected.length > 0) {
      issues.push({
        caseId: testCase.id,
        field: "expectedResult",
        message: "expected result is not independently verifiable",
      });
    }

    if (
      testCase.steps.length >= 3 &&
      genericActions.length >= Math.ceil(testCase.steps.length / 2)
    ) {
      issues.push({
        caseId: testCase.id,
        field: "steps",
        message: "compound checklist of unrelated vague intents",
      });
    }

    return issues;
  }

  private visualEvidenceIssues(
    artifact: TestCasesArtifact,
    context: SourceContext,
  ): readonly SpecificityIssue[] {
    const visualSourceIds = new Set(
      context.evidenceSegments
        .filter((segment) =>
          segment.evidenceKind === "visual_observation" &&
          classifySourceEvidenceRole(segment) === "design_mockup"
        )
        .map((segment) => segment.sourceId),
    );
    if (visualSourceIds.size === 0 || artifact.cases.length === 0) return [];

    const referencesVisualEvidence = artifact.cases.some((testCase) => {
      const sourceIds = testCase.trace?.sourceIds ?? testCase.sourceIds;
      return sourceIds.some((sourceId) => visualSourceIds.has(sourceId));
    });

    if (referencesVisualEvidence) return [];

    const hasUiProductEvidence = context.evidenceSegments.some(
      (segment) =>
        segment.evidenceKind === "visual_observation" &&
        classifySourceEvidenceRole(segment) === "design_mockup" &&
        ENTRYPOINT_RE.test(segment.quote),
    );
    if (!hasUiProductEvidence) return [];

    return [{
      caseId: artifact.cases[0]?.id ?? "TC-UNKNOWN",
      field: "trace",
      message: "visual evidence with UI details was not used in any test case trace",
    }];
  }

  private isVaguePrecondition(value: string): boolean {
    const text = normalize(value);
    if (!VAGUE_PRECONDITION_RE.test(text)) return false;
    return !/\b(dev|test|stage|prod|sandbox|стенд|роль\s+[A-ZА-Яa-zа-я0-9._-]+|аккаунт\s+[A-ZА-Яa-zа-я0-9._-]+|feature\s*flag|флаг|id\s*[:=]|url|https?:\/\/)\b/i.test(text);
  }

  private isGenericAction(step: TestCaseStep): boolean {
    const action = normalize(step.action);
    if (!REQUEST_ACTION_RE.test(action)) return false;
    return !ENTRYPOINT_RE.test(action) || action.split(" ").length <= 8;
  }

  private isGenericExpectedResult(step: TestCaseStep): boolean {
    const expected = normalize(step.expectedResult);
    if (!GENERIC_EXPECTED_RE.test(expected)) return false;
    return expected.length <= 120 && !CONCRETE_ASSERTION_RE.test(expected);
  }

  private isVagueText(value: string): boolean {
    return /\b(проверить|убедиться|валидировать|работает|корректно|correctly|works)\b/i.test(value);
  }

  private repairCaseSourceIds(
    testCase: GeneratedTestCase,
    index: SourceIdRepairIndex,
  ): GeneratedTestCase {
    const repaired = this.unique(
      testCase.sourceIds.flatMap((sourceId) => {
        const canonical = this.resolveCanonicalSourceId(sourceId, index);
        return canonical ? [canonical] : [];
      }),
    ).slice(0, 20);

    if (repaired.length > 0) {
      return this.withTrace(testCase, repaired);
    }

    throw new AiOutputError(
      "AI_OUTPUT_UNKNOWN_SOURCE",
      "AI provider referenced an unknown source identifier",
    );
  }

  private withTrace(
    testCase: GeneratedTestCase,
    sourceIds: readonly string[],
  ): GeneratedTestCase {
    return {
      ...testCase,
      sourceIds,
      trace: {
        sourceIds,
        evidenceIds: testCase.trace?.evidenceIds ?? [],
        reviewRefs: testCase.trace?.reviewRefs ?? [],
        qaFocusRefs: testCase.trace?.qaFocusRefs ?? [],
        coverageItemIds: testCase.trace?.coverageItemIds ?? [],
        tmsKnowledgeExampleIds: testCase.trace?.tmsKnowledgeExampleIds ?? [],
      },
    };
  }

  private createRepairIndex(context: SourceContext): SourceIdRepairIndex {
    const known = new Set(context.sourceIndex.usedSourceIds);
    const aliases = new Map<string, string>();

    for (const sourceId of known) {
      aliases.set(sourceId, sourceId);
    }

    for (const task of context.trackerTasks) {
      aliases.set(task.key, task.sourceId);
      aliases.set(task.sourceId, task.sourceId);
      aliases.set(`tracker:${task.key}`, task.sourceId);
      aliases.set(`${task.sourceId}:description`, task.sourceId);
      task.comments.forEach((_comment, index) => {
        aliases.set(`${task.sourceId}:comment:${index + 1}`, task.sourceId);
      });
    }

    for (const binding of context.documentationBindings) {
      const sourceId = binding.documentation.sourceId;
      aliases.set(sourceId, sourceId);
      if (binding.trackerSourceId) {
        aliases.set(`${binding.trackerSourceId}:documentation`, sourceId);
      }
    }

    for (const segment of context.evidenceSegments) {
      const canonical = this.resolveKnownPrefix(segment.sourceId, known);
      if (canonical) {
        aliases.set(segment.sourceId, canonical);
      }
    }

    return {
      known,
      aliases,
    };
  }

  private resolveCanonicalSourceId(
    rawSourceId: string,
    index: SourceIdRepairIndex,
  ): string | null {
    const sourceId = rawSourceId.trim();
    if (!sourceId) return null;

    const alias = index.aliases.get(sourceId);
    if (alias) return alias;

    const knownPrefix = this.resolveKnownPrefix(sourceId, index.known);
    if (knownPrefix) return knownPrefix;

    const trackerKey = this.extractTrackerKey(sourceId);
    if (trackerKey) {
      return index.aliases.get(trackerKey) ??
        index.aliases.get(`tracker:${trackerKey}`) ??
        null;
    }

    return null;
  }

  private resolveKnownPrefix(
    sourceId: string,
    known: ReadonlySet<string>,
  ): string | null {
    let candidate = sourceId;

    while (candidate.includes(":")) {
      if (known.has(candidate)) return candidate;
      candidate = candidate.slice(0, candidate.lastIndexOf(":"));
    }

    return known.has(candidate) ? candidate : null;
  }

  private extractTrackerKey(sourceId: string): string | null {
    return sourceId.match(/\b([A-Z][A-Z0-9]+-\d+)\b/)?.[1] ?? null;
  }

  private unique(values: readonly string[]): readonly string[] {
    return [...new Set(values)];
  }
}

function normalize(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}
