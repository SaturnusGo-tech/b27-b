import { Injectable } from "@nestjs/common";
import type { WikiDocumentationDesignInput, WikiDocumentationDesignProfileId, WikiRenderedDocumentationPage } from "../../types/wiki-design/wiki-design.types";

@Injectable()
export class WikiDocumentationDesignService {
  async design(input: WikiDocumentationDesignInput): Promise<WikiRenderedDocumentationPage> {
    const profile = this.selectProfile(input);
    const summary = this.profileSummary(profile, input);
    return {
      title: input.title,
      content: `# ${input.title}\n\n${input.markdownBody.trim()}\n`,
      design: {
        profileId: profile, profileLabel: summary.label, selectedReason: summary.reason,
        templateId: null, templateKey: null, templateMode: "markdown", templateSource: "none", openApiOperations: [],
      },
    };
  }

  private selectProfile(
    input: WikiDocumentationDesignInput,
  ): WikiDocumentationDesignProfileId {
    if (input.decisionStatus !== "product_documentation") {
      return "human_review_required";
    }

    const body = input.markdownBody.toLowerCase();
    const riskSignals = this.countMatches(body, [
      "critical",
      "критич",
      "risk",
      "риск",
      "противореч",
      "blocker",
    ]);
    const qaSignals = this.countMatches(body, [
      "тест",
      "coverage",
      "покрыт",
      "acceptance",
      "qa",
      "edge cases",
    ]);

    if (riskSignals >= 4) {
      return "risk_control_review";
    }

    if (qaSignals >= 5) {
      return "qa_coverage_review";
    }

    return "product_feature_review";
  }

  private profileSummary(
    profile: WikiDocumentationDesignProfileId,
    input: WikiDocumentationDesignInput,
  ): Readonly<{ label: string; reason: string }> {
    if (profile === "risk_control_review") {
      return {
        label: "risk-first Wiki review",
        reason:
          "агент нашёл много сигналов рисков, противоречий или критичных проверок",
      };
    }

    if (profile === "qa_coverage_review") {
      return {
        label: "QA coverage Wiki review",
        reason:
          "агент нашёл сильный фокус на acceptance criteria, тестах и покрытии",
      };
    }

    if (profile === "human_review_required") {
      return {
        label: "human-review Wiki draft",
        reason:
          `решение по документации: ${input.decisionStatus}; автопубликация должна быть осторожной`,
      };
    }

    return {
      label: "product feature Wiki documentation",
      reason:
        "scope похож на продуктовую функциональность с бизнес-правилами и сценариями",
    };
  }

  private countMatches(body: string, needles: readonly string[]): number {
    return needles.reduce(
      (count, needle) => count + (body.includes(needle) ? 1 : 0),
      0,
    );
  }
}
