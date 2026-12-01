import { Injectable } from "@nestjs/common";

import { AppConfigService } from "../../../../../shared/config/services/app-config/app-config.service";
import type {
  TrackerLinkedTaskFrontierDecision,
  TrackerLinkedTaskFrontierInput,
  TrackerLinkedTaskFrontierResult,
} from "../../types/tracker-linked-task-frontier/tracker-linked-task-frontier.types";
import type {
  TrackerIssueLink,
  TrackerRelationKind,
} from "../../types/tracker-issue/tracker-issue.types";
import {
  TRACKER_HIGH_VALUE_LINK_RELATIONS,
  TRACKER_LINK_FRONTIER_RISK_KEYWORDS,
  TRACKER_MEDIUM_VALUE_LINK_RELATIONS,
} from "../../constants/tracker-linked-task-frontier/tracker-linked-task-frontier.constants";

@Injectable()
export class TrackerLinkedTaskFrontierService {
  public constructor(private readonly config: AppConfigService) {}

  select(input: TrackerLinkedTaskFrontierInput): TrackerLinkedTaskFrontierResult {
    const threshold = this.config.analysisLimits.linkedTaskPromotionMinScore;
    const remainingScopeSlots =
      this.config.analysisLimits.maxPromotedLinkedTasks - input.promotedCount;
    if (remainingScopeSlots <= 0) {
      return {
        selectedRelations: [],
        decisions: this.skippedBecauseScopeLimit(input.task.links, threshold),
      };
    }

    const candidates = input.task.links
      .filter((link) => link.relation !== "parent")
      .map((link) =>
        this.score(
          link,
          input.alreadySeenKeys,
          this.taskSearchText(input.task),
          threshold,
        ),
      )
      .sort((left, right) => {
        if (right.score !== left.score) return right.score - left.score;
        return this.relationPriority(right.relation) - this.relationPriority(left.relation);
      });

    const selected: TrackerIssueLink[] = [];
    const decisions: TrackerLinkedTaskFrontierDecision[] = [];
    const maxForNode = Math.min(
      this.config.analysisLimits.maxPromotedLinkedTasksPerNode,
      remainingScopeSlots,
    );

    for (const candidate of candidates) {
      const selectedForNode =
        candidate.score >= threshold &&
        !input.alreadySeenKeys.has(candidate.key) &&
        selected.length < maxForNode;

      if (selectedForNode) {
        selected.push({ key: candidate.key, relation: candidate.relation });
        decisions.push({ ...candidate, selected: true });
        continue;
      }

      if (this.shouldExplainSkipped(candidate, threshold)) {
        decisions.push({ ...candidate, selected: false });
      }
    }

    return { selectedRelations: selected, decisions };
  }

  private score(
    link: TrackerIssueLink,
    alreadySeenKeys: ReadonlySet<string>,
    taskSearchText: string,
    threshold: number,
  ): Omit<TrackerLinkedTaskFrontierDecision, "selected"> {
    const key = link.key.toUpperCase();
    let score = 0;
    const reasons: string[] = [];

    if (TRACKER_HIGH_VALUE_LINK_RELATIONS.has(link.relation)) {
      score += 5;
      reasons.push(`${this.relationLabel(link.relation)} влияет на реализацию`);
    } else if (TRACKER_MEDIUM_VALUE_LINK_RELATIONS.has(link.relation)) {
      score += 3;
      reasons.push(`${this.relationLabel(link.relation)} может уточнить scope`);
    } else if (link.relation === "related") {
      score += 1;
      reasons.push("обычная связанная задача");
    }

    if (taskSearchText.includes(key.toLowerCase())) {
      score += 2;
      reasons.push("ключ связи явно упомянут в тексте текущей задачи");
    }

    const matchedRiskKeywords = TRACKER_LINK_FRONTIER_RISK_KEYWORDS.filter((keyword) =>
      taskSearchText.includes(keyword),
    ).slice(0, 3);
    if (matchedRiskKeywords.length > 0 && link.relation !== "related") {
      score += 1;
      reasons.push(`в текущей задаче есть риск-маркеры: ${matchedRiskKeywords.join(", ")}`);
    }

    if (alreadySeenKeys.has(key)) {
      score = 0;
      reasons.push("задача уже есть в scope или очереди обхода");
    }

    return {
      key,
      relation: link.relation,
      reason: reasons.join("; ") || "нет сильного сигнала, что связь меняет требования",
      score,
      threshold,
    };
  }

  private skippedBecauseScopeLimit(
    links: readonly TrackerIssueLink[],
    threshold: number,
  ): readonly TrackerLinkedTaskFrontierDecision[] {
    return links
      .filter((link) => TRACKER_HIGH_VALUE_LINK_RELATIONS.has(link.relation))
      .slice(0, 3)
      .map((link) => ({
        selected: false,
        key: link.key.toUpperCase(),
        relation: link.relation,
        reason: "лимит promoted-связей scope уже исчерпан",
        score: threshold,
        threshold,
      }));
  }

  private shouldExplainSkipped(
    candidate: Omit<TrackerLinkedTaskFrontierDecision, "selected">,
    threshold: number,
  ): boolean {
    if (candidate.score >= threshold - 1) return true;
    return TRACKER_HIGH_VALUE_LINK_RELATIONS.has(candidate.relation);
  }

  private relationPriority(relation: TrackerRelationKind): number {
    if (relation === "blocked_by") return 5;
    if (relation === "blocks") return 4;
    if (relation === "depends_on") return 4;
    if (relation === "child") return 3;
    if (relation === "epic") return 3;
    if (relation === "duplicates") return 2;
    return 1;
  }

  private relationLabel(relation: TrackerRelationKind): string {
    if (relation === "blocked_by") return "Блокер";
    if (relation === "blocks") return "Блокируемая задача";
    if (relation === "depends_on") return "Зависимость";
    if (relation === "child") return "Подзадача";
    if (relation === "epic") return "Связанный эпик";
    if (relation === "duplicates") return "Дубликат";
    return "Связь";
  }

  private taskSearchText(input: TrackerLinkedTaskFrontierInput["task"]): string {
    return [
      input.key,
      input.title,
      input.description,
      input.comments.map((comment) => comment.text).join(" "),
      input.historySignals.map((signal) => signal.summary).join(" "),
    ]
      .join(" ")
      .toLowerCase();
  }
}
