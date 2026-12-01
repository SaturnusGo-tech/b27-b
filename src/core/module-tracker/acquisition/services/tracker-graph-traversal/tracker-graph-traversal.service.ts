import { Injectable } from "@nestjs/common";

import { AppConfigService } from "../../../../../shared/config/services/app-config/app-config.service";
import { AppError } from "../../../../../shared/errors/exceptions/app-error/app-error";
import type { NormalizedTrackerReference } from "../../../../../sub-modules/sources/references/types/tracker-reference/tracker-reference.types";
import type {
  TrackerAcquisitionResult,
  TrackerMissedTask,
  TrackerScopeReferenceSnapshot,
  TrackerTraversalFailure,
  TrackerTraversalProgress,
  TrackerTraversalWarning,
} from "../../types/tracker-acquisition/tracker-acquisition.types";
import type {
  TrackerIssueLink,
  TrackerIssueSnapshot,
  TrackerRelationKind,
} from "../../types/tracker-issue/tracker-issue.types";
import { TrackerIssueClientPort } from "../../types/tracker-issue-client/tracker-issue-client.types";
import type {
  TrackerTraversalNode,
  TrackerTraversalProgressHandler,
} from "../../types/tracker-traversal/tracker-traversal.types";
import { TrackerLinkedTaskFrontierService } from "../tracker-linked-task-frontier/tracker-linked-task-frontier.service";

const MIN_EFFECTIVE_TRAVERSAL_DEPTH = 50;
const MIN_EFFECTIVE_TASKS_PER_SESSION = 10_000;
const MIN_EFFECTIVE_RELATED_TASKS_PER_NODE = 5_000;

type TrackerRootExpansion = Readonly<{
  nodes: readonly TrackerTraversalNode[];
  missedTasks: readonly TrackerMissedTask[];
  warnings: readonly TrackerTraversalWarning[];
  scopeReferences: readonly TrackerScopeReferenceSnapshot[];
}>;

@Injectable()
export class TrackerGraphTraversalService {
  constructor(
    private readonly config: AppConfigService,
    private readonly client: TrackerIssueClientPort,
    private readonly linkedTaskFrontier: TrackerLinkedTaskFrontierService,
  ) {}

  async collect(
    roots: readonly NormalizedTrackerReference[],
    onProgress: TrackerTraversalProgressHandler,
  ): Promise<TrackerAcquisitionResult> {
    const expansion = await this.expandRootReferences(roots);
    const queue: TrackerTraversalNode[] = [...expansion.nodes];
    const visited = new Set<string>();
    const enqueued = new Set(queue.map((node) => node.key));
    const discoveredTaskKeys = new Set<string>([
      ...roots.map((root) => root.key),
      ...queue.map((node) => node.key),
    ]);
    const tasks: TrackerIssueSnapshot[] = [];
    const missedTasks: TrackerMissedTask[] = [...expansion.missedTasks];
    const warnings: TrackerTraversalWarning[] = [...expansion.warnings];
    const scopeReferences: TrackerScopeReferenceSnapshot[] = [
      ...expansion.scopeReferences,
    ];
    const limits = this.getEffectiveLimits();
    let promotedLinkedTasksCount = 0;

    while (queue.length > 0) {
      if (tasks.length >= limits.maxTasksPerSession) {
        warnings.push({
          code: "TRACKER_TASK_LIMIT_REACHED",
          message:
            "Tracker traversal stopped because the emergency per-session task guard was reached",
        });
        await onProgress({ type: "limit_reached", limit: "tasks" });
        break;
      }

      const node = queue.shift();
      if (!node || visited.has(node.key)) continue;
      visited.add(node.key);

      if (node.depth > limits.maxTraversalDepth) {
        warnings.push({
          code: "TRACKER_DEPTH_LIMIT_REACHED",
          message: `Tracker task ${node.key} was discovered beyond the emergency traversal depth guard`,
          taskKey: node.key,
        });
        await onProgress({ type: "limit_reached", limit: "depth", key: node.key });
        continue;
      }

      await onProgress({ type: "task_opening", key: node.key, relation: node.relation });

      try {
        const issue = await this.client.fetchIssue(node.key);
        const task = {
          ...issue,
          browserUrl: this.createBrowserUrl(node.browserUrlBase, issue.key),
        };
        tasks.push(task);
        const traversalRelations = node.traverseChildTasks
          ? this.buildTraversalRelations(
              task.links,
              node.relation === "root",
            )
          : [];
        const promotedFrontier =
          node.allowLinkedTaskPromotion &&
          !(node.relation === "root" && node.traverseChildTasks)
            ? this.linkedTaskFrontier.select({
                task,
                alreadySeenKeys: this.alreadySeenKeys(visited, enqueued),
                promotedCount: promotedLinkedTasksCount,
              })
            : { selectedRelations: [], decisions: [] };
        const promotedRelations = promotedFrontier.selectedRelations;
        promotedLinkedTasksCount += promotedRelations.length;
        await onProgress({
          type: "task_description_collected",
          key: node.key,
          relation: node.relation,
          descriptionChars: task.description.length,
        });
        await onProgress({
          type: "task_comments_collected",
          key: node.key,
          relation: node.relation,
          commentsCount: task.comments.length,
          commentTextChars: this.sum(task.comments.map((comment) => comment.text.length)),
        });
        await onProgress({
          type: "task_history_collected",
          key: node.key,
          relation: node.relation,
          historySignalsCount: task.historySignals.length,
        });
        await onProgress({
          type: "task_links_collected",
          key: node.key,
          relation: node.relation,
          linksCount: task.links.length,
          traversalLinksCount: traversalRelations.length + promotedRelations.length,
        });
        for (const decision of promotedFrontier.decisions) {
          await onProgress({
            type: decision.selected ? "task_link_promoted" : "task_link_skipped",
            key: node.key,
            relation: node.relation,
            linkedKey: decision.key,
            linkedRelation: decision.relation,
            reason: decision.reason,
            score: decision.score,
            threshold: decision.threshold,
          });
        }
        await onProgress({ type: "task_collected", key: node.key, relation: node.relation });

        if (traversalRelations.length > 0) {
          await this.enqueueTraversalRelations(
            queue,
            enqueued,
            discoveredTaskKeys,
            warnings,
            task.key,
            node.depth,
            traversalRelations,
            node.browserUrlBase,
            limits.maxRelatedTasksPerNode,
            true,
            onProgress,
          );
        }

        if (promotedRelations.length > 0) {
          await this.enqueueTraversalRelations(
            queue,
            enqueued,
            discoveredTaskKeys,
            warnings,
            task.key,
            node.depth,
            promotedRelations,
            node.browserUrlBase,
            promotedRelations.length,
            false,
            onProgress,
          );
        }
      } catch (error) {
        const failure = this.toTraversalFailure(node.key, error);
        missedTasks.push({
          key: node.key,
          relation: node.relation,
          discoveredFrom: node.discoveredFrom,
          code: failure.code,
          message: failure.message,
        });
        await onProgress({
          type: "task_failed",
          key: node.key,
          relation: node.relation,
          ...failure,
        });
      }
    }

    return {
      scopeReferences,
      tasks,
      missedTasks,
      warnings,
      discoveredTaskKeys: [...discoveredTaskKeys],
    };
  }

  private async expandRootReferences(
    roots: readonly NormalizedTrackerReference[],
  ): Promise<TrackerRootExpansion> {
    const nodes: TrackerTraversalNode[] = [];
    const missedTasks: TrackerMissedTask[] = [];
    const warnings: TrackerTraversalWarning[] = [];
    const scopeReferences: TrackerScopeReferenceSnapshot[] = [];

    for (const root of roots) {
      if (root.kind === "issue") {
        nodes.push({
          key: root.key,
          depth: 0,
          relation: "root",
          discoveredFrom: null,
          traverseChildTasks: root.includeChildTasks,
          allowLinkedTaskPromotion: true,
          browserUrlBase: root.browserUrlBase,
        });
        continue;
      }

      try {
        const collection = await this.client.fetchScopeIssueKeys(root);
        scopeReferences.push(collection.scopeReference);
        warnings.push(...collection.warnings);

        for (const issueKey of collection.issueKeys) {
          nodes.push({
            key: issueKey.toUpperCase(),
            depth: 0,
            relation: root.kind === "portfolio" ? "portfolio_task" : "project_task",
            discoveredFrom: root.key,
            traverseChildTasks: root.includeChildTasks,
            allowLinkedTaskPromotion: true,
            browserUrlBase: root.browserUrlBase,
          });
        }
      } catch (error) {
        const failure = this.toTraversalFailure(root.key, error);
        missedTasks.push({
          key: root.key,
          relation: "root",
          discoveredFrom: null,
          code: failure.code,
          message: failure.message,
        });
      }
    }

    return {
      nodes,
      missedTasks,
      warnings,
      scopeReferences,
    };
  }

  private getEffectiveLimits(): Readonly<{
    maxTraversalDepth: number;
    maxTasksPerSession: number;
    maxRelatedTasksPerNode: number;
  }> {
    // The old env defaults were suitable for a small demo run, but a production
    // agent must inspect large epics. These floors keep only runaway guards.
    return {
      maxTraversalDepth: Math.max(
        this.config.analysisLimits.maxTraversalDepth,
        MIN_EFFECTIVE_TRAVERSAL_DEPTH,
      ),
      maxTasksPerSession: Math.max(
        this.config.analysisLimits.maxTasksPerSession,
        MIN_EFFECTIVE_TASKS_PER_SESSION,
      ),
      maxRelatedTasksPerNode: Math.max(
        this.config.analysisLimits.maxRelatedTasksPerNode,
        MIN_EFFECTIVE_RELATED_TASKS_PER_NODE,
      ),
    };
  }

  private toTraversalFailure(taskKey: string, error: unknown): TrackerTraversalFailure {
    if (error instanceof AppError) {
      const status = Number(error.metadata?.status);
      return {
        code: error.code,
        message: error.safeMessage,
        retryable: error.retryable,
        category: error.category,
        httpStatus: Number.isInteger(status) ? status : null,
        ...(error.metadata ? { metadata: error.metadata } : {}),
      };
    }

    return {
      code: "TRACKER_TASK_UNAVAILABLE",
      message: `Tracker task ${taskKey} could not be read`,
      retryable: false,
      category: null,
      httpStatus: null,
    };
  }

  private buildTraversalRelations(
    links: readonly TrackerIssueLink[],
    includeDirectScopeLinks = false,
  ): readonly TrackerIssueLink[] {
    const deduped = new Map<string, TrackerIssueLink>();

    for (const link of links) {
      if (link.relation === "parent") continue;
      if (!this.isTraversalRelation(link.relation, includeDirectScopeLinks)) continue;
      const key = `${link.relation}:${link.key.toUpperCase()}`;
      deduped.set(key, {
        key: link.key.toUpperCase(),
        relation: link.relation,
      });
    }

    return [...deduped.values()];
  }

  private isTraversalRelation(
    relation: TrackerRelationKind,
    includeDirectScopeLinks: boolean,
  ): boolean {
    if (includeDirectScopeLinks && relation !== "parent") return true;

    return (
      relation === "child" ||
      relation === "epic" ||
      relation === "blocks" ||
      relation === "blocked_by" ||
      relation === "depends_on"
    );
  }

  private shouldTraverseChildrenOfRelation(relation: TrackerRelationKind): boolean {
    return relation === "child" || relation === "epic";
  }

  private sum(values: readonly number[]): number {
    return values.reduce((total, value) => total + value, 0);
  }

  private createBrowserUrl(browserUrlBase: string, issueKey: string): string {
    const normalizedBase = browserUrlBase.replace(/\/+$/, "");

    return `${normalizedBase}/${encodeURIComponent(issueKey)}`;
  }

  private alreadySeenKeys(
    visited: ReadonlySet<string>,
    enqueued: ReadonlySet<string>,
  ): ReadonlySet<string> {
    return new Set([...visited, ...enqueued]);
  }

  private async enqueueTraversalRelations(
    queue: TrackerTraversalNode[],
    enqueued: Set<string>,
    discovered: Set<string>,
    warnings: TrackerTraversalWarning[],
    issueKey: string,
    currentDepth: number,
    relations: readonly TrackerIssueLink[],
    browserUrlBase: string,
    maxRelatedTasksPerNode: number,
    allowLinkedTaskPromotion: boolean,
    onProgress: TrackerTraversalProgressHandler,
  ): Promise<void> {
    const max = maxRelatedTasksPerNode;
    if (relations.length > max) {
      warnings.push({
        code: "TRACKER_RELATION_LIMIT_REACHED",
        message: `Only the first ${max} linked Tracker tasks from ${issueKey} were scheduled by the emergency relation guard`,
        taskKey: issueKey,
      });
      await onProgress({ type: "limit_reached", limit: "relations", key: issueKey });
    }

    for (const relation of relations.slice(0, max)) {
      const key = relation.key.toUpperCase();
      discovered.add(key);
      if (enqueued.has(key)) continue;
      enqueued.add(key);
      queue.push({
        key,
        depth: currentDepth + 1,
        relation: relation.relation,
        discoveredFrom: issueKey,
        traverseChildTasks: this.shouldTraverseChildrenOfRelation(relation.relation),
        allowLinkedTaskPromotion:
          allowLinkedTaskPromotion && this.shouldTraverseChildrenOfRelation(relation.relation),
        browserUrlBase,
      });
    }
  }
}
