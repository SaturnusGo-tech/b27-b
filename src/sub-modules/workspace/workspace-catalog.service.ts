import { Injectable } from "@nestjs/common";
import { readFileSync } from "node:fs";
import { z } from "zod";

import { AppConfigService } from "../../shared/config/services/app-config/app-config.service";
import { ConfigurationError } from "../../shared/errors/exceptions/configuration/configuration.error";
import { ResourceNotFoundError } from "../../shared/errors/exceptions/not-found/not-found.error";
import type { TrackerIssueSnapshot } from "../../core/module-tracker/acquisition/types/tracker-issue/tracker-issue.types";

const issueKey = z.string().regex(/^[A-Z][A-Z0-9_]*-\d+$/).refine(key => !key.startsWith("SOVAOUT-"));
const project = z.object({
  id: z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/),
  title: z.string().min(1),
  issueKeys: z.array(issueKey),
});
const issue = z.object({
  key: issueKey,
  summary: z.string().min(1),
  description: z.string(),
  status: z.string().nullable().default(null),
  priority: z.string().nullable().default(null),
  issueType: z.string().nullable().default(null),
  tags: z.array(z.string()).default([]),
  attachments: z.array(z.object({
    id: z.string().nullable().default(null), name: z.string(),
    url: z.string().url().regex(/^https?:\/\//i), contentType: z.string().nullable().default(null),
    size: z.number().nonnegative().nullable().default(null),
  })).default([]),
  parentKey: issueKey.nullable().default(null),
  links: z.array(z.object({
    key: issueKey,
    relation: z.enum(["parent", "child", "epic", "related", "blocks", "blocked_by", "depends_on", "duplicates"]),
  })).default([]),
  comments: z.array(z.object({
    author: z.string().nullable().default(null),
    text: z.string(),
    createdAt: z.string().nullable().default(null),
  })).default([]),
});
const testCase = z.object({
  id: z.string(), projectId: z.string(), title: z.string(), description: z.string().nullable().default(null),
  preconditions: z.array(z.string()).default([]), tags: z.array(z.string()).default([]),
  steps: z.array(z.object({ action: z.string(), expectedResult: z.string() })).default([]),
  priority: z.string().nullable().default(null),
});
const catalog = z.object({ projects: z.array(project), issues: z.array(issue), testCases: z.array(testCase).default([]) });
const example = {
  projects: [{ id: "demo", title: "Example project", issueKeys: ["SOVA-1"] }],
  issues: [{
    key: "SOVA-1",
    summary: "Export a project checklist",
    description: "A project member can export the current checklist as UTF-8 CSV. Each row contains the item title and completion status. A project with no items exports a header row. Members without read access cannot export the checklist.",
  }],
};

@Injectable()
export class WorkspaceCatalogService {
  readonly projects: readonly z.infer<typeof project>[];
  readonly testCases: readonly z.infer<typeof testCase>[];
  private readonly issues: ReadonlyMap<string, z.infer<typeof issue>>;

  constructor(config: AppConfigService) {
    try {
      const path = config.workspace.catalogPath;
      const data = catalog.parse(path ? JSON.parse(readFileSync(path, "utf8")) : example);
      this.projects = data.projects;
      this.testCases = data.testCases;
      this.issues = new Map(data.issues.map(item => [item.key, item]));
      const references = data.projects.flatMap(item => item.issueKeys);
      references.push(...data.issues.flatMap(item => [
        ...item.links.map(link => link.key), ...(item.parentKey ? [item.parentKey] : []),
      ]));
      if (this.issues.size !== data.issues.length ||
          new Set(data.projects.map(item => item.id.toLowerCase())).size !== data.projects.length ||
          references.some(key => !this.issues.has(key))) {
        throw new Error("Duplicate keys or unknown issue references");
      }
    } catch {
      throw new ConfigurationError("SOVA_WORKSPACE_CATALOG must be readable JSON with valid projects, issues and references");
    }
  }

  getProject(id: string) {
    const found = this.projects.find(item => item.id.toLowerCase() === id.toLowerCase());
    if (!found) throw new ResourceNotFoundError("Workspace project");
    return found;
  }

  getIssue(key: string): TrackerIssueSnapshot {
    const found = this.issues.get(key.toUpperCase());
    if (!found) throw new ResourceNotFoundError("Workspace issue");
    return {
      sourceId: `tracker:${found.key}`, key: found.key, title: found.summary, description: found.description,
      browserUrl: `/api/workspace/issues/${found.key}`, status: found.status, parentKey: found.parentKey,
      links: found.links, comments: found.comments, tags: found.tags, attachments: found.attachments, historySignals: [],
      priority: found.priority, issueType: found.issueType, epicKey: null, createdAt: null, updatedAt: null,
    };
  }
}
