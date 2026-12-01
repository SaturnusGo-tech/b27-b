import { Injectable } from "@nestjs/common";

import { AiOutputError } from "../../../../../shared/errors/exceptions/ai-output/ai-output.error";
import type { SourceContext } from "../../../context/types/source-context/model/source-context.types";
import type { RequirementsEvidenceReferenceIndex } from "../../types/requirements-evidence/requirements-evidence.types";
import type {
  RequirementsFinding,
  RequirementsFindingDraft,
  RequirementsQuestion,
  RequirementsQuestionDraft,
  RequirementsReviewArtifact,
  RequirementsReviewDraftArtifact,
  RequirementsTaskSummary,
} from "../../types/requirements-review/requirements-review.types";
import { RequirementsEvidenceResolverService } from "../requirements-evidence-resolver/requirements-evidence-resolver.service";

@Injectable()
export class RequirementsReviewSemanticValidatorService {
  public constructor(
    private readonly evidenceResolver: RequirementsEvidenceResolverService,
  ) {}

  validate(
    artifact: RequirementsReviewDraftArtifact,
    context: SourceContext,
  ): RequirementsReviewArtifact {
    const evidenceIndex = this.evidenceResolver.createReferenceIndex(context);

    return {
      taskSummary: this.normalizeTaskSummary(artifact.taskSummary),
      taskSummaryPage: null,
      executiveSummary: artifact.executiveSummary,
      risks: artifact.risks.map((finding) =>
        this.enrichFinding(finding, evidenceIndex),
      ),
      ambiguities: artifact.ambiguities.map((finding) =>
        this.enrichFinding(finding, evidenceIndex),
      ),
      contradictions: artifact.contradictions.map((finding) =>
        this.enrichFinding(finding, evidenceIndex),
      ),
      gaps: artifact.gaps.map((finding) =>
        this.enrichFinding(finding, evidenceIndex),
      ),
      dependencies: artifact.dependencies.map((finding) =>
        this.enrichFinding(finding, evidenceIndex),
      ),
      nonTestableAreas: artifact.nonTestableAreas.map((finding) =>
        this.enrichFinding(finding, evidenceIndex),
      ),
      criticalChecks: artifact.criticalChecks.map((finding) =>
        this.enrichFinding(finding, evidenceIndex),
      ),
      questions: artifact.questions.map((question) =>
        this.enrichQuestion(question, evidenceIndex),
      ),
      reviewAnalyticsFocus: artifact.reviewAnalyticsFocus ?? null,
    };
  }

  private normalizeTaskSummary(
    summary: RequirementsTaskSummary,
  ): RequirementsTaskSummary {
    return {
      title: this.cleanText(summary.title),
      goal: this.cleanText(summary.goal),
      scope: this.cleanList(summary.scope),
      actors: this.cleanList(summary.actors),
      systems: this.cleanList(summary.systems),
      qaFocus: this.cleanList(summary.qaFocus),
      coverage: this.cleanText(summary.coverage),
    };
  }

  private enrichFinding(
    finding: RequirementsFindingDraft,
    evidenceIndex: RequirementsEvidenceReferenceIndex,
  ): RequirementsFinding {
    this.assertHumanCopyIsNotDuplicated(finding);

    const evidenceRefs = this.evidenceResolver.resolve(
      finding.evidence,
      evidenceIndex,
    );

    return {
      title: finding.title,
      description: finding.description,
      impact: finding.impact,
      action: finding.action,
      severity: finding.severity,
      sourceIds: this.unique(evidenceRefs.map((reference) => reference.sourceId)),
      evidenceRefs,
    };
  }

  private enrichQuestion(
    question: RequirementsQuestionDraft,
    evidenceIndex: RequirementsEvidenceReferenceIndex,
  ): RequirementsQuestion {
    const evidenceRefs = this.evidenceResolver.resolve(
      question.evidence,
      evidenceIndex,
    );

    return {
      question: question.question,
      rationale: question.rationale,
      sourceIds: this.unique(evidenceRefs.map((reference) => reference.sourceId)),
      evidenceRefs,
    };
  }

  private unique(values: readonly string[]): readonly string[] {
    return [...new Set(values)];
  }

  private cleanList(values: readonly string[]): readonly string[] {
    return this.unique(
      values
        .map((value) => this.cleanText(value))
        .filter((value) => value.length > 0),
    );
  }

  private cleanText(value: string): string {
    return value.replace(/\s+/g, " ").trim();
  }

  private assertHumanCopyIsNotDuplicated(
    finding: RequirementsFindingDraft,
  ): void {
    const fields = {
      title: this.normalizeComparable(finding.title),
      description: this.normalizeComparable(finding.description),
      impact: this.normalizeComparable(finding.impact),
      action: this.normalizeComparable(finding.action),
    };

    const duplicated =
      fields.title === fields.description ||
      fields.description === fields.impact ||
      fields.description === fields.action ||
      fields.impact === fields.action;

    if (!duplicated) {
      return;
    }

    throw new AiOutputError(
      "AI_REQUIREMENTS_REVIEW_SCHEMA_INVALID",
      "AI requirements review finding contains duplicated title, description, impact or action",
    );
  }

  private normalizeComparable(value: string): string {
    return value
      .replace(/\s+/g, " ")
      .replace(/[.。!?;:]+$/g, "")
      .trim()
      .toLocaleLowerCase("ru-RU");
  }
}
