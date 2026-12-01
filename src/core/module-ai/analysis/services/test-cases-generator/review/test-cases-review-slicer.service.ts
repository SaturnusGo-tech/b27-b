import { Injectable } from "@nestjs/common";

import type { SourceContext } from "../../../../context/types/source-context/model/source-context.types";
import type {
  RequirementsFinding,
  RequirementsQuestion,
  RequirementsReviewArtifact,
} from "../../../types/requirements-review/requirements-review.types";
import type {
  ReviewAnalyticsFocus,
  ReviewAnalyticsFocusGroup,
  ReviewAnalyticsFocusItem,
} from "../../../types/review-analytics-focus/review-analytics-focus.types";

type ReviewEvidenceRef = Readonly<{ evidenceId: string; sourceId: string }>;

@Injectable()
export class TestCasesReviewSlicerService {
  slice(
    review: RequirementsReviewArtifact | null,
    context: SourceContext,
  ): RequirementsReviewArtifact | null {
    if (!review) {
      return null;
    }

    const allowed = new Set(context.sourceIndex.usedSourceIds);
    const allowedEvidence = new Set(
      context.evidenceSegments.map((segment) => segment.evidenceId),
    );

    return {
      taskSummary: review.taskSummary,
      taskSummaryPage: review.taskSummaryPage,
      executiveSummary: this.truncate(review.executiveSummary, 6_000),
      risks: this.filterFindings(review.risks, allowed, allowedEvidence),
      ambiguities: this.filterFindings(review.ambiguities, allowed, allowedEvidence),
      contradictions: this.filterFindings(review.contradictions, allowed, allowedEvidence),
      gaps: this.filterFindings(review.gaps, allowed, allowedEvidence),
      dependencies: this.filterFindings(review.dependencies, allowed, allowedEvidence),
      nonTestableAreas: this.filterFindings(review.nonTestableAreas, allowed, allowedEvidence),
      criticalChecks: this.filterFindings(review.criticalChecks, allowed, allowedEvidence),
      questions: this.filterQuestions(review.questions, allowed, allowedEvidence),
      reviewAnalyticsFocus: this.filterReviewAnalyticsFocus(
        review.reviewAnalyticsFocus ?? null,
        allowed,
      ),
    };
  }

  private filterFindings(
    items: readonly RequirementsFinding[],
    allowed: ReadonlySet<string>,
    allowedEvidence: ReadonlySet<string>,
  ): readonly RequirementsFinding[] {
    return items
      .filter((item) =>
        this.belongsToChunk(
          item.sourceIds,
          item.evidenceRefs,
          allowed,
          allowedEvidence,
        ),
      )
      .map((item) => ({
        ...item,
        sourceIds: this.filterSourceIds(item.sourceIds, allowed),
        evidenceRefs: this.filterEvidenceRefs(
          item.evidenceRefs,
          allowed,
          allowedEvidence,
        ),
      }));
  }

  private filterQuestions(
    items: readonly RequirementsQuestion[],
    allowed: ReadonlySet<string>,
    allowedEvidence: ReadonlySet<string>,
  ): readonly RequirementsQuestion[] {
    return items
      .filter((item) =>
        this.belongsToChunk(
          item.sourceIds,
          item.evidenceRefs,
          allowed,
          allowedEvidence,
        ),
      )
      .map((item) => ({
        ...item,
        sourceIds: this.filterSourceIds(item.sourceIds, allowed),
        evidenceRefs: this.filterEvidenceRefs(
          item.evidenceRefs,
          allowed,
          allowedEvidence,
        ),
      }));
  }

  private filterReviewAnalyticsFocus(
    focus: ReviewAnalyticsFocus | null,
    allowed: ReadonlySet<string>,
  ): ReviewAnalyticsFocus | null {
    if (!focus) return null;

    const groups = focus.groups
      .map((group): ReviewAnalyticsFocusGroup => ({
        ...group,
        items: group.items
          .filter((item) => this.focusItemBelongsToChunk(item, allowed))
          .map((item) => ({
            ...item,
            evidence: item.evidence.filter((ref) => allowed.has(ref.sourceId)),
          })),
      }))
      .filter((group) => group.items.length > 0);

    return groups.length > 0
      ? {
          ...focus,
          groups,
        }
      : null;
  }

  private focusItemBelongsToChunk(
    item: ReviewAnalyticsFocusItem,
    allowed: ReadonlySet<string>,
  ): boolean {
    return item.evidence.length === 0 || item.evidence.some((ref) => allowed.has(ref.sourceId));
  }

  private belongsToChunk(
    sourceIds: readonly string[],
    evidenceRefs: readonly ReviewEvidenceRef[],
    allowed: ReadonlySet<string>,
    allowedEvidence: ReadonlySet<string>,
  ): boolean {
    if (evidenceRefs.length > 0 && allowedEvidence.size > 0) {
      return evidenceRefs.some((ref) => allowedEvidence.has(ref.evidenceId));
    }

    return sourceIds.length === 0 || sourceIds.some((sourceId) => allowed.has(sourceId));
  }

  private filterSourceIds(
    sourceIds: readonly string[],
    allowed: ReadonlySet<string>,
  ): readonly string[] {
    return sourceIds.filter((sourceId) => allowed.has(sourceId));
  }

  private filterEvidenceRefs<T extends ReviewEvidenceRef>(
    refs: readonly T[],
    allowed: ReadonlySet<string>,
    allowedEvidence: ReadonlySet<string>,
  ): readonly T[] {
    if (allowedEvidence.size === 0) {
      return refs.filter((ref) => allowed.has(ref.sourceId));
    }

    return refs.filter((ref) => allowedEvidence.has(ref.evidenceId));
  }

  private truncate(value: string, maxChars: number): string {
    return value.length <= maxChars ? value : `${value.slice(0, maxChars - 3)}...`;
  }
}
