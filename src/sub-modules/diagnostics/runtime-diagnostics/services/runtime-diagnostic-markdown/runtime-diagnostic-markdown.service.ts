import { Injectable } from "@nestjs/common";

import {
  RUNTIME_DIAGNOSTIC_MARKDOWN_TITLE,
  RUNTIME_DIAGNOSTIC_SEVERITY_LABELS,
} from "../../constants/runtime-diagnostic/runtime-diagnostic.constants";
import type {
  RuntimeDiagnosticDescriptor,
  RuntimeDiagnosticMetadata,
} from "../../types/runtime-diagnostic/runtime-diagnostic.types";

@Injectable()
export class RuntimeDiagnosticMarkdownService {
  render(input: RuntimeDiagnosticDescriptor): string {
    return [
      `## ${RUNTIME_DIAGNOSTIC_MARKDOWN_TITLE}`,
      "",
      `- **Уровень:** ${RUNTIME_DIAGNOSTIC_SEVERITY_LABELS[input.severity]}`,
      `- **Модуль:** \`${this.inline(input.module)}\``,
      `- **Место:** \`${this.inline(input.location)}\``,
      `- **Операция:** ${this.text(input.operation)}`,
      `- **Этап анализа:** \`${this.inline(input.stage)}\``,
      `- **Код:** \`${this.inline(input.code)}\``,
      `- **Повторяемый сбой:** ${input.retryable ? "да" : "нет"}`,
      ...(this.hasHttpStatus(input.httpStatus)
        ? [`- **HTTP-статус upstream:** \`${input.httpStatus}\``]
        : []),
      "",
      "### Вероятная причина",
      this.text(input.probableCause),
      "",
      "### Ошибка первичной валидации",
      this.text(input.message),
      "",
      "### Технический контекст",
      ...this.metadataLines(input.metadata),
    ].join("\n");
  }

  private metadataLines(metadata: RuntimeDiagnosticMetadata | undefined): readonly string[] {
    const entries = Object.entries(metadata ?? {}).sort(([left], [right]) =>
      left.localeCompare(right),
    );

    if (entries.length === 0) {
      return ["_Дополнительный контекст не передан._"];
    }

    return entries.map(
      ([key, value]) => `- \`${this.inline(key)}\`: \`${this.inline(this.value(value))}\``,
    );
  }

  private hasHttpStatus(status: number | null | undefined): status is number {
    return Number.isInteger(status);
  }

  private value(value: string | number | boolean | null): string {
    return value === null ? "null" : String(value);
  }

  private inline(value: string): string {
    return value.replaceAll("`", "\\`").trim();
  }

  private text(value: string): string {
    return value.trim() || "—";
  }
}
