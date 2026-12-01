import { Injectable } from "@nestjs/common";

import * as Layout from "../constants/analysis-pipeline-draft-layout.constants";

export type PipelineDraftTaskLayoutRow = Readonly<{
  taskX: number;
  sourceX: number;
  centerY: number;
  sourceIds: readonly string[];
}>;

export type PipelineDraftTaskLayoutOptions = Readonly<{
  decorativeOffsetsEnabled: boolean;
  maxTaskLanes: number;
}>;

type TaskSlot = Readonly<{
  taskId: string;
  depth: number;
  column: number;
  lane: number;
  sourceIds: readonly string[];
}>;

@Injectable()
export class AnalysisPipelineDraftLayoutLanesService {
  createRows(
    orderedTaskIds: readonly string[],
    depthByTask: ReadonlyMap<string, number>,
    sourceIdsByTask: ReadonlyMap<string, readonly string[]>,
    options: PipelineDraftTaskLayoutOptions = {
      decorativeOffsetsEnabled: true,
      maxTaskLanes: Layout.PIPELINE_DRAFT_MAX_TASK_LANES,
    },
  ): Map<string, PipelineDraftTaskLayoutRow> {
    const rows = new Map<string, PipelineDraftTaskLayoutRow>();
    const slots = this.taskSlots(
      orderedTaskIds,
      depthByTask,
      sourceIdsByTask,
      options.maxTaskLanes,
    );
    const laneCenters = this.laneCenters(this.laneHeights(slots));

    for (const slot of slots) {
      const taskX =
        Layout.PIPELINE_DRAFT_ROOT_X +
        slot.column * Layout.PIPELINE_DRAFT_TASK_COLUMN_GAP +
        this.laneStaggerX(slot.lane, options.decorativeOffsetsEnabled);
      rows.set(slot.taskId, {
        taskX,
        sourceX: taskX + Layout.PIPELINE_DRAFT_SOURCE_GAP_X,
        centerY: laneCenters[slot.lane] ?? Layout.PIPELINE_DRAFT_TOP_PADDING,
        sourceIds: slot.sourceIds,
      });
    }

    return rows;
  }

  private taskSlots(
    orderedTaskIds: readonly string[],
    depthByTask: ReadonlyMap<string, number>,
    sourceIdsByTask: ReadonlyMap<string, readonly string[]>,
    maxTaskLanes: number,
  ): TaskSlot[] {
    const laneCount = this.taskLaneCount(orderedTaskIds.length, maxTaskLanes);
    const rootCount = orderedTaskIds.filter(
      (taskId) => (depthByTask.get(taskId) ?? 1) === 0,
    ).length;
    const rootColumns = Math.max(1, Math.ceil(rootCount / laneCount));
    const rootLaneStart =
      rootCount > 0 && rootCount <= laneCount
        ? Math.floor((laneCount - rootCount) / 2)
        : 0;
    let rootIndex = 0;
    let secondaryIndex = 0;

    return orderedTaskIds.map((taskId) => {
      const depth = depthByTask.get(taskId) ?? 1;
      const sourceIds = sourceIdsByTask.get(taskId) ?? [];

      if (depth === 0) {
        const lane =
          rootCount <= laneCount
            ? rootLaneStart + rootIndex
            : rootIndex % laneCount;
        const column =
          rootCount <= laneCount ? 0 : Math.floor(rootIndex / laneCount);
        rootIndex += 1;

        return { taskId, depth, column, lane, sourceIds };
      }

      const slot: TaskSlot = {
        taskId,
        depth,
        column: rootColumns + Math.floor(secondaryIndex / laneCount),
        lane: secondaryIndex % laneCount,
        sourceIds,
      };
      secondaryIndex += 1;

      return slot;
    });
  }

  private taskLaneCount(taskCount: number, maxTaskLanes: number): number {
    if (taskCount <= 1) return 1;
    return Math.min(
      maxTaskLanes,
      Math.max(2, Math.ceil(Math.sqrt(taskCount))),
    );
  }

  private laneHeights(slots: readonly TaskSlot[]): number[] {
    const laneCount = Math.max(1, ...slots.map((slot) => slot.lane + 1));
    const heights = Array.from({ length: laneCount }, () => 144);

    for (const slot of slots) {
      heights[slot.lane] = Math.max(
        heights[slot.lane] ?? 144,
        slot.sourceIds.length * Layout.PIPELINE_DRAFT_SOURCE_GAP + 28,
      );
    }

    return heights;
  }

  private laneCenters(laneHeights: readonly number[]): number[] {
    let cursorY = Layout.PIPELINE_DRAFT_TOP_PADDING;

    return laneHeights.map((height) => {
      const centerY = cursorY + height / 2;
      cursorY += height + Layout.PIPELINE_DRAFT_LANE_GAP;
      return centerY;
    });
  }

  private laneStaggerX(lane: number, enabled: boolean): number {
    if (!enabled) return 0;
    const pattern = [0, 1, -0.55, 1.45, 0.35, 1.85] as const;
    const multiplier = pattern[lane % pattern.length] ?? 0;
    return Math.round(multiplier * Layout.PIPELINE_DRAFT_LANE_STAGGER_X);
  }
}
