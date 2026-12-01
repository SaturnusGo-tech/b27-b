import { Injectable } from "@nestjs/common";
import { WorkspaceExportsService, type WorkspaceExport } from "../../../workspace/workspace-exports.service";
import { ResourceNotFoundError } from "../../../../shared/errors/exceptions/not-found/not-found.error";
import type { WikiPageWriteInput, WikiPageSummary } from "../../types/wiki-api/wiki-api.types";
import { WikiSlugPolicyService } from "../wiki-slug-policy/wiki-slug-policy.service";

@Injectable()
export class WikiApiClientService {
  constructor(private readonly exports: WorkspaceExportsService, private readonly slugs: WikiSlugPolicyService) {}

  async findPageBySlug(slug: string, sessionId: string) {
    const row = await this.exports.find(await this.exports.owner(sessionId), "document", slug);
    return { page: row ? this.summary(row) : null };
  }

  async suggestSlug(root: string, title: string, sessionId: string) {
    const slug = `${root}/${this.slugs.slugifyTitle(title)}`;
    const { page } = await this.findPageBySlug(slug, sessionId);
    return { slug, occupied: Boolean(page), suggestions: page ? [`${slug}-${sessionId}`] : [] };
  }

  async createPage(input: WikiPageWriteInput, sessionId: string) {
    return this.summary(await this.exports.save(await this.exports.owner(sessionId), "document",
      input.slug, input.title, { body: input.body, sessionId }, true));
  }

  async updatePage(id: string, input: WikiPageWriteInput, sessionId: string) {
    const owner = await this.exports.owner(sessionId);
    const row = await this.exports.get(id, owner);
    if (row.kind !== "document" || row.resource_key !== input.slug) throw new ResourceNotFoundError("Workspace document");
    return this.summary(await this.exports.save(owner, "document", input.slug, input.title, { body: input.body, sessionId }));
  }

  private summary(row: WorkspaceExport): WikiPageSummary {
    return { id: row.id, slug: row.resource_key, title: row.title, url: `/api/workspace/exports/${row.id}`, isDraft: false };
  }
}
