import { Controller, Get, Header, Headers, Param, Res, StreamableFile } from "@nestjs/common";
import type { Response } from "express";

import { RequestUserIdService } from "../../../../../shared/identity/services/request-user-id/request-user-id.service";
import type { RequestHeaderCollection } from "../../../../../shared/identity/types/request-user/request-user.types";
import { VlmVisualAssetAccessService } from "../../services/vlm-visual-asset-access/vlm-visual-asset-access.service";
import { VlmVisualAssetStoreService } from "../../services/vlm-visual-asset-store/vlm-visual-asset-store.service";

@Controller("api/analysis/vlm-assets")
export class VlmVisualAssetsController {
  public constructor(
    private readonly assets: VlmVisualAssetStoreService,
    private readonly access: VlmVisualAssetAccessService,
    private readonly users: RequestUserIdService,
  ) {}

  @Get(":sessionId/:fileName")
  @Header("Cache-Control", "private, max-age=600")
  @Header("X-Content-Type-Options", "nosniff")
  async getAsset(
    @Param("sessionId") sessionId: string,
    @Param("fileName") fileName: string,
    @Headers() headers: RequestHeaderCollection,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    await this.access.assertCanRead(sessionId, await this.users.resolve(headers));
    const asset = await this.assets.readStoredAsset(sessionId, fileName);

    response.setHeader("Content-Type", asset.mimeType);
    response.setHeader("Content-Length", String(asset.bytes));
    response.setHeader("Content-Disposition", `inline; filename="${asset.fileName}"`);

    return new StreamableFile(asset.body);
  }
}
