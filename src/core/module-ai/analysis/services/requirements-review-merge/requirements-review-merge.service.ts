import { Injectable } from "@nestjs/common";

import type {
  RequirementsFinding,
  RequirementsQuestion,
  RequirementsReviewArtifact,
} from "../../types/requirements-review/requirements-review.types";

const FINDINGS_LIMIT = 40;
const CRITICAL_CHECKS_LIMIT = 60;
const QUESTIONS_LIMIT = 60;

@Injectable()
export class RequirementsReviewMergeService {
  merge(
    primary: RequirementsReviewArtifact,
    acceptance: RequirementsReviewArtifact | null,
  ): RequirementsReviewArtifact {
    if (!acceptance) {
      return primary;
    }

    return {
      taskSummary: primary.taskSummary,
      taskSummaryPage: primary.taskSummaryPage,
      executiveSummary: primary.executiveSummary,
      risks: this.mergeFindings(primary.risks, acceptance.risks, FINDINGS_LIMIT),
      ambiguities: this.mergeFindings(
        primary.ambiguities,
        acceptance.ambiguities,
        FINDINGS_LIMIT,
      ),
      contradictions: this.mergeFindings(
        primary.contradictions,
        acceptance.contradictions,
        FINDINGS_LIMIT,
      ),
      gaps: this.mergeFindings(primary.gaps, acceptance.gaps, FINDINGS_LIMIT),
      dependencies: this.mergeFindings(
        primary.dependencies,
        acceptance.dependencies,
        FINDINGS_LIMIT,
      ),
      nonTestableAreas: this.mergeFindings(
        primary.nonTestableAreas,
        acceptance.nonTestableAreas,
        FINDINGS_LIMIT,
      ),
      criticalChecks: this.mergeFindings(
        primary.criticalChecks,
        acceptance.criticalChecks,
        CRITICAL_CHECKS_LIMIT,
      ),
      questions: this.mergeQuestions(
        primary.questions,
        acceptance.questions,
        QUESTIONS_LIMIT,
      ),
      sourceLedger: primary.sourceLedger,
      coverageMap: primary.coverageMap,
      chunkManifest: primary.chunkManifest,
    };
  }

  private mergeFindings(
    primary: readonly RequirementsFinding[],
    acceptance: readonly RequirementsFinding[],
    limit: number,
  ): readonly RequirementsFinding[] {
    const seen = new Set<string>();
    const merged: RequirementsFinding[] = [];

    for (const item of [...primary, ...acceptance]) {
      const key = this.normalizedKey(item.title, item.description);

      if (seen.has(key)) {
        continue;
      }

      seen.add(key);
      merged.push(item);

      if (merged.length >= limit) {
        break;
      }
    }

    return merged;
  }

  private mergeQuestions(
    primary: readonly RequirementsQuestion[],
    acceptance: readonly RequirementsQuestion[],
    limit: number,
  ): readonly RequirementsQuestion[] {
    const seen = new Set<string>();
    const merged: RequirementsQuestion[] = [];

    for (const item of [...primary, ...acceptance]) {
      const key = this.normalizedKey(item.question, item.rationale);

      if (seen.has(key)) {
        continue;
      }

      seen.add(key);
      merged.push(item);

      if (merged.length >= limit) {
        break;
      }
    }

    return merged;
  }

  private normalizedKey(left: string, right: string): string {
    return `${left}\n${right}`.toLowerCase().replace(/\s+/g, " ").trim();
  }
}
