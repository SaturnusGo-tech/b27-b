import { Injectable } from "@nestjs/common";

import { TrackerIssueClientPort } from "../../../../module-tracker/acquisition/types/tracker-issue-client/tracker-issue-client.types";
import { TrackerReferenceNormalizerService } from "../../../../../sub-modules/sources/references/services/tracker-reference-normalizer/tracker-reference-normalizer.service";
import { DomainValidationError } from "../../../../../shared/errors/exceptions/validation/validation.error";
import type { AnalysisTrackerReferenceDto } from "../../dto/create-analysis-session/create-analysis-session.dto";

export type AnalysisWikiTitleSuggestionSource = "tracker" | "fallback";

export type AnalysisWikiTitleSuggestion = Readonly<{
  title: string;
  sourceTaskKey: string;
  sourceTaskTitle: string | null;
  source: AnalysisWikiTitleSuggestionSource;
}>;

@Injectable()
export class AnalysisWikiTitleSuggestionService {
  private static readonly MAX_TITLE_LENGTH = 180;

  public constructor(
    private readonly normalizer: TrackerReferenceNormalizerService,
    private readonly trackerIssues: TrackerIssueClientPort,
  ) {}

  async suggest(input: Readonly<{
    trackerReferences: readonly AnalysisTrackerReferenceDto[];
    language?: "ru" | "en";
  }>): Promise<AnalysisWikiTitleSuggestion> {
    const [root] = this.normalizer.normalizeAll(input.trackerReferences);

    if (!root) {
      throw new DomainValidationError(
        "TRACKER_REFERENCE_EMPTY",
        "At least one Tracker reference is required for Wiki title suggestion",
      );
    }

    try {
      const issue = await this.trackerIssues.fetchIssue(root.key);
      const title = this.formatTitle(issue.key, issue.title, input.language);

      return {
        title,
        sourceTaskKey: issue.key,
        sourceTaskTitle: issue.title,
        source: "tracker",
      };
    } catch {
      return {
        title: this.formatTitle(root.key, null, input.language),
        sourceTaskKey: root.key,
        sourceTaskTitle: null,
        source: "fallback",
      };
    }
  }

  private formatTitle(
    taskKey: string,
    taskTitle: string | null,
    language: "ru" | "en" = "ru",
  ): string {
    const normalizedTitle = this.normalizeTitle(taskTitle);
    const suffix = language === "en" ? "SOVA documentation" : "документация SOVA";

    if (normalizedTitle) {
      return this.composeTitle(normalizedTitle, suffix);
    }

    const fallbackTitle =
      language === "en"
        ? `SOVA documentation for ${taskKey}`
        : `Документация SOVA по задаче ${taskKey}`;

    return this.truncate(
      fallbackTitle,
      AnalysisWikiTitleSuggestionService.MAX_TITLE_LENGTH,
    );
  }

  private normalizeTitle(title: string | null): string | null {
    const normalized = title
      ?.replace(/\s+/g, " ")
      .replace(/^(?:[A-ZА-ЯЁ]\s*:\s*)+/u, "")
      .replace(/\b[A-ZА-ЯЁ]+-\d+\b\s*[:—–-]\s*/gu, "")
      .replace(/^Груминг\s*:\s*/iu, "")
      .replace(/^\[([^\]]+)\]\s*/u, "$1: ")
      .replace(/^[\s:—–-]+|[\s:—–-]+$/g, "")
      .trim();

    return normalized || null;
  }

  private composeTitle(title: string, suffix: string): string {
    const separator = " — ";
    const availableTitleLength =
      AnalysisWikiTitleSuggestionService.MAX_TITLE_LENGTH -
      separator.length -
      suffix.length;

    return `${this.truncate(title, availableTitleLength)}${separator}${suffix}`;
  }

  private truncate(value: string, maxLength: number): string {
    if (value.length <= maxLength) {
      return value;
    }

    return `${value.slice(0, maxLength - 1).trimEnd()}...`;
  }
}
