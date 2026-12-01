import { Injectable } from "@nestjs/common";

import type {
  GeneratedTestCase,
  TestCasesArtifact,
} from "../../../../module-ai/analysis/types/test-cases/test-cases.types";

@Injectable()
export class TrackerAnalysisTestCasesMarkdownService {
  create(artifact: TestCasesArtifact): string {
    return [
      `## Тест-кейсы (${artifact.cases.length})`,
      "",
      ...artifact.cases.flatMap((testCase) => this.renderTestCase(testCase)),
    ]
      .join("\n")
      .trim();
  }

  private renderTestCase(testCase: GeneratedTestCase): readonly string[] {
    return [
      `### ${testCase.id} — ${testCase.title.trim()}`,
      "",
      `- Приоритет: **${testCase.priority}**`,
      `- Тип: **${testCase.testType}**`,
      `- Цель: ${testCase.objective.trim()}`,
      testCase.actor ? `- Роль/актор: ${testCase.actor.trim()}` : null,
      testCase.entryPoint ? `- Точка входа: ${testCase.entryPoint.trim()}` : null,
      testCase.coverageReason ? `- Почему покрываем: ${testCase.coverageReason.trim()}` : null,
      testCase.testData?.length ? `- Тестовые данные: ${testCase.testData.map((item) => item.trim()).join("; ")}` : null,
      testCase.customFields ? `- Поля TMS: группа=${testCase.customFields.productGroup ?? "—"}; продукт=${testCase.customFields.product ?? "—"}; регресс=${testCase.customFields.regression === null ? "—" : String(testCase.customFields.regression)}` : null,
      testCase.sourceIds.length > 0
        ? `- Источники: ${testCase.sourceIds.map((sourceId) => `\`${sourceId}\``).join(", ")}`
        : null,
      "",
      ...this.renderPreconditions(testCase.preconditions),
      ...this.renderSteps(testCase.steps),
      "",
    ].filter((line): line is string => line !== null);
  }

  private renderPreconditions(
    preconditions: readonly string[],
  ): readonly string[] {
    if (preconditions.length === 0) {
      return [];
    }

    return [
      "**Предусловия:**",
      ...preconditions.map(
        (precondition, index) => `${index + 1}. ${precondition.trim()}`,
      ),
      "",
    ];
  }

  private renderSteps(
    steps: GeneratedTestCase["steps"],
  ): readonly string[] {
    if (steps.length === 0) {
      return [];
    }

    return [
      "**Шаги:**",
      ...steps.flatMap((step, index) => [
        `${index + 1}. Действие: ${step.action.trim()}`,
        `   Ожидаемый результат: ${step.expectedResult.trim()}`,
      ]),
    ];
  }
}
