import { Injectable } from "@nestjs/common";

import type { SourceContext } from "../../../context/types/source-context/model/source-context.types";
import type {
  GeneratedTestCase,
  TestCasesArtifact,
} from "../../types/test-cases/test-cases.types";

const GENERIC_PRODUCT_MARKERS = new Set([
  "qa",
  "test",
  "tests",
  "testing",
  "тест",
  "тесты",
  "автотесты",
  "frontend",
  "backend",
  "front",
  "back",
  "bug",
  "critical",
  "high",
  "medium",
  "low",
  "prod",
  "production",
  "stage",
  "dev",
  "release",
  "sprint",
  "регресс",
  "релиз",
]);

@Injectable()
export class TestCaseProductTitleNormalizerService {
  normalize(artifact: TestCasesArtifact, context: SourceContext): TestCasesArtifact {
    const prefix = this.resolveProductPrefix(context);

    return {
      ...artifact,
      cases: artifact.cases.map((testCase) =>
        this.normalizeCase(testCase, prefix, context),
      ),
    };
  }

  private normalizeCase(
    testCase: GeneratedTestCase,
    prefix: string,
    context: SourceContext,
  ): GeneratedTestCase {
    const title = this.withProductPrefix(testCase.title, prefix);
    const preconditions =
      testCase.preconditions.length > 0
        ? testCase.preconditions
        : [this.defaultPrecondition(context)];

    return {
      ...testCase,
      title,
      preconditions,
    };
  }

  private withProductPrefix(title: string, prefix: string): string {
    const stripped = this.stripTechnicalTitlePrefix(title);
    const escapedPrefix = this.escapeRegExp(prefix);
    const alreadyPrefixed = new RegExp(
      `^${escapedPrefix}\\s*(?:—|–|-|:|/)\\s*`,
      "i",
    );

    if (alreadyPrefixed.test(stripped)) {
      return stripped.replace(alreadyPrefixed, `${prefix} — `).slice(0, 500);
    }

    return `${prefix} — ${stripped}`.replace(/\s+/g, " ").trim().slice(0, 500);
  }

  private stripTechnicalTitlePrefix(title: string): string {
    const stripped = title
      .replace(/^\s*(?:TC|ТК|ТС)[-_\s:]*[A-ZА-ЯЁ0-9][A-ZА-ЯЁ0-9-]*\s*(?:[:—–-]\s*)?/i, "")
      .replace(/^\s*\d{1,4}\s*[\).:—-]\s*/g, "")
      .replace(/^\s*(?:case|кейс|сценарий)\s*\d{1,4}\s*[:—–-]\s*/i, "")
      .replace(/\s+/g, " ")
      .trim();

    return stripped || "Проверка пользовательского сценария";
  }

  private resolveProductPrefix(context: SourceContext): string {
    const root = this.resolveRootTask(context);
    const marker =
      this.fromTrackerTags(root?.tags ?? []) ??
      this.fromTrackerTags(context.trackerTasks.flatMap((task) => task.tags)) ??
      this.fromText(root ? `${root.title}\n${root.description}` : "") ??
      this.fromText(context.aiContextText) ??
      this.fromQueue(root?.key ?? null) ??
      "SOVA";

    return marker;
  }

  private resolveRootTask(context: SourceContext): SourceContext["trackerTasks"][number] | null {
    const primary = new Set(context.sourceIndex.primarySourceIds);
    return (
      context.trackerTasks.find((task) => primary.has(task.sourceId)) ??
      context.trackerTasks[0] ??
      null
    );
  }

  private fromTrackerTags(tags: readonly string[]): string | null {
    for (const tag of tags) {
      const marker = this.normalizeMarker(tag);
      if (marker) return marker;
    }

    return null;
  }

  private fromText(text: string): string | null {
    const markerAfterDomainWord = text.match(
      /(?:продукт|сервис|модуль|контур|домен|плат[её]ж|интеграц|product|service|module|domain)\s+["«]?([A-Za-zА-Яа-яЁё0-9._-]{2,40})/i,
    )?.[1];
    const fromDomainWord = markerAfterDomainWord
      ? this.normalizeMarker(markerAfterDomainWord.replace(/\.+$/, ""))
      : null;
    if (fromDomainWord) return fromDomainWord;

    const acronym = text.match(/\b([A-ZА-ЯЁ]{2,12}[A-ZА-ЯЁ0-9_-]{0,12})\b/u)?.[1];
    const fromAcronym = acronym ? this.normalizeMarker(acronym) : null;
    return fromAcronym;
  }

  private fromQueue(key: string | null): string | null {
    const queue = key?.split("-")[0] ?? "";
    return this.normalizeMarker(queue);
  }

  private normalizeMarker(value: string): string | null {
    const cleaned = value
      .replace(/[^\p{L}\p{N}._-]+/gu, " ")
      .trim()
      .split(/\s+/g)
      .find((token) => token.length >= 2 && token.length <= 32);

    if (!cleaned) return null;

    const key = cleaned.toLowerCase();
    if (GENERIC_PRODUCT_MARKERS.has(key)) return null;

    if (/^[a-zа-яё][a-zа-яё0-9._-]*$/u.test(cleaned)) {
      return `${cleaned[0]?.toUpperCase() ?? ""}${cleaned.slice(1)}`;
    }

    return cleaned;
  }

  private defaultPrecondition(context: SourceContext): string {
    const root = this.resolveRootTask(context);
    return root
      ? `Доступен тестовый контур продукта и исходная задача ${root.key}; конкретные стенды, тестовые данные и макеты берутся из связанных evidence-источников.`
      : "Доступен тестовый контур продукта; конкретные стенды, тестовые данные и макеты берутся из связанных evidence-источников.";
  }

  private escapeRegExp(value: string): string {
    return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }
}
