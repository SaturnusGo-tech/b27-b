import { createHash } from "node:crypto";
import { Injectable } from "@nestjs/common";

import type {
  AnalysisResultArtifact,
  AnalysisScopeResultArtifact,
} from "../../types/analysis-result/analysis-result.types";
import type {
  RequirementsFinding,
  RequirementsQuestion,
  RequirementsReviewArtifact,
} from "../../types/requirements-review/requirements-review.types";

type FindingSectionKey =
  | "risks"
  | "ambiguities"
  | "contradictions"
  | "gaps"
  | "dependencies"
  | "nonTestableAreas"
  | "criticalChecks";

const FINDING_SECTION_KEYS: readonly FindingSectionKey[] = [
  "risks",
  "ambiguities",
  "contradictions",
  "gaps",
  "dependencies",
  "nonTestableAreas",
  "criticalChecks",
];

@Injectable()
export class RequirementsReviewItemIdentityService {
  decorateResult(result: AnalysisResultArtifact): AnalysisResultArtifact {
    const scopes = result.scopes.map((scope) => this.decorateScope(scope));

    return {
      ...result,
      scopes,
      requirementsReview:
        scopes.length === 1 ? scopes[0]?.requirementsReview ?? null : result.requirementsReview,
    };
  }

  decorateScope(scope: AnalysisScopeResultArtifact): AnalysisScopeResultArtifact {
    return {
      ...scope,
      requirementsReview: this.decorateReview(scope.scopeId, scope.requirementsReview),
    };
  }

  decorateReview(
    scopeId: string,
    review: RequirementsReviewArtifact | null,
  ): RequirementsReviewArtifact | null {
    if (!review) {
      return null;
    }

    const decorated: RequirementsReviewArtifact = {
      ...review,
      risks: this.decorateFindings(scopeId, "risks", review.risks),
      ambiguities: this.decorateFindings(
        scopeId,
        "ambiguities",
        review.ambiguities,
      ),
      contradictions: this.decorateFindings(
        scopeId,
        "contradictions",
        review.contradictions,
      ),
      gaps: this.decorateFindings(scopeId, "gaps", review.gaps),
      dependencies: this.decorateFindings(
        scopeId,
        "dependencies",
        review.dependencies,
      ),
      nonTestableAreas: this.decorateFindings(
        scopeId,
        "nonTestableAreas",
        review.nonTestableAreas,
      ),
      criticalChecks: this.decorateFindings(
        scopeId,
        "criticalChecks",
        review.criticalChecks,
      ),
      questions: review.questions.map((question, index) =>
        this.decorateQuestion(scopeId, index, question),
      ),
    };

    return this.ensureUniqueIds(scopeId, decorated);
  }

  private decorateFindings(
    scopeId: string,
    section: FindingSectionKey,
    findings: readonly RequirementsFinding[],
  ): readonly RequirementsFinding[] {
    return findings.map((finding, index) =>
      this.decorateFinding(scopeId, section, index, finding),
    );
  }

  private decorateFinding(
    scopeId: string,
    section: FindingSectionKey,
    index: number,
    finding: RequirementsFinding,
  ): RequirementsFinding {
    return {
      ...finding,
      id:
        finding.id ??
        this.buildId(scopeId, section, index, [
          finding.title,
          finding.description,
          finding.severity,
        ]),
    };
  }

  private decorateQuestion(
    scopeId: string,
    index: number,
    question: RequirementsQuestion,
  ): RequirementsQuestion {
    return {
      ...question,
      id:
        question.id ??
        this.buildId(scopeId, "questions", index, [
          question.question,
          question.rationale,
        ]),
    };
  }

  private ensureUniqueIds(
    scopeId: string,
    review: RequirementsReviewArtifact,
  ): RequirementsReviewArtifact {
    const seen = new Set<string>();

    const ensure = <T extends RequirementsFinding | RequirementsQuestion>(
      section: string,
      items: readonly T[],
    ): readonly T[] =>
      items.map((item, index) => {
        const baseId = item.id ?? this.buildId(scopeId, section, index, []);

        if (!seen.has(baseId)) {
          seen.add(baseId);
          return { ...item, id: baseId };
        }

        const nextId = `${baseId}-${index + 1}`;
        seen.add(nextId);
        return { ...item, id: nextId };
      });

    return {
      ...review,
      risks: ensure("risks", review.risks),
      ambiguities: ensure("ambiguities", review.ambiguities),
      contradictions: ensure("contradictions", review.contradictions),
      gaps: ensure("gaps", review.gaps),
      dependencies: ensure("dependencies", review.dependencies),
      nonTestableAreas: ensure("nonTestableAreas", review.nonTestableAreas),
      criticalChecks: ensure("criticalChecks", review.criticalChecks),
      questions: ensure("questions", review.questions),
    };
  }

  private buildId(
    scopeId: string,
    section: string,
    index: number,
    parts: readonly string[],
  ): string {
    const hash = createHash("sha256")
      .update([scopeId, section, String(index), ...parts].join("\u0000"))
      .digest("hex")
      .slice(0, 16);

    return `review:${scopeId}:${section}:${index + 1}:${hash}`;
  }
}
