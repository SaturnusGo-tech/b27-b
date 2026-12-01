import { Controller, Get, Headers, Param, Res } from "@nestjs/common";
import type { Response } from "express";

import { ResourceNotFoundError } from "../../shared/errors/exceptions/not-found/not-found.error";
import { RequestUserIdService } from "../../shared/identity/services/request-user-id/request-user-id.service";
import type { RequestHeaderCollection } from "../../shared/identity/types/request-user/request-user.types";
import { WorkspaceCatalogService } from "./workspace-catalog.service";
import { WorkspaceExportsService } from "./workspace-exports.service";

@Controller("api/workspace")
export class WorkspaceController {
  constructor(
    private readonly catalog: WorkspaceCatalogService,
    private readonly exports: WorkspaceExportsService,
    private readonly users: RequestUserIdService,
  ) {}

  @Get("projects")
  projects() {
    return { projects: this.catalog.projects };
  }

  @Get("projects/:id")
  project(@Param("id") id: string) {
    return this.catalog.getProject(id);
  }

  @Get("issues/:key")
  async issue(@Param("key") key: string, @Headers() headers: RequestHeaderCollection) {
    if (!key.startsWith("SOVAOUT-")) return this.catalog.getIssue(key);
    const row = await this.exports.get(key.slice("SOVAOUT-".length), await this.users.resolve(headers));
    if (row.kind !== "issue") throw new ResourceNotFoundError("Workspace issue");
    return { key, title: row.title, ...row.payload };
  }

  @Get("sessions/:id/exports")
  async sessionExports(@Param("id") id: string, @Headers() headers: RequestHeaderCollection) {
    return { exports: await this.exports.forSession(await this.users.resolve(headers), id) };
  }

  @Get("exports/:id")
  async download(@Param("id") id: string, @Headers() headers: RequestHeaderCollection, @Res() res: Response) {
    const row = await this.exports.get(id, await this.users.resolve(headers));
    res.setHeader("Cache-Control", "private, no-store");
    if (row.kind === "document") {
      res.type("text/markdown").attachment(`sova-document-${id}.md`).send(row.payload.body);
      return;
    }
    res.attachment(`sova-${row.kind}-${id}.json`).json(row.payload);
  }
}
