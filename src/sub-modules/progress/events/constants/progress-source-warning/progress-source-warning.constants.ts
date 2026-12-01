export const PROGRESS_TRACKER_LIMIT_WARNING_BY_KIND = {
  depth: {
    code: "TRACKER_DEPTH_LIMIT_REACHED",
    message:
      "Часть дочерних задач пропущена из-за лимита глубины обхода Tracker-графа.",
  },
  tasks: {
    code: "TRACKER_TASK_LIMIT_REACHED",
    message:
      "Часть дочерних задач пропущена из-за общего лимита задач на одну сессию анализа.",
  },
  relations: {
    code: "TRACKER_RELATION_LIMIT_REACHED",
    message:
      "Часть дочерних задач пропущена из-за лимита связей у одной Tracker-задачи.",
  },
} as const;
