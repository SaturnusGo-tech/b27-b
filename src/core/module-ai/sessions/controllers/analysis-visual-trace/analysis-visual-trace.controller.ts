import {
  Controller,
  Get,
  Headers,
  Param,
  ParseUUIDPipe,
  Post,
  Res,
} from "@nestjs/common";
import type { Response } from "express";

import { DomainValidationError } from "../../../../../shared/errors/exceptions/validation/validation.error";
import { RequestUserIdService } from "../../../../../shared/identity/services/request-user-id/request-user-id.service";
import type { RequestHeaderCollection } from "../../../../../shared/identity/types/request-user/request-user.types";
import { AnalysisSessionReadService } from "../../services/analysis-session-read/analysis-session-read.service";
import { AnalysisVisualTraceService } from "../../services/analysis-visual-trace/analysis-visual-trace.service";
import { AnalysisVisualTraceStreamService } from "../../services/analysis-visual-trace-stream/analysis-visual-trace-stream.service";
import type { AnalysisVisualTraceStreamToken } from "../../services/analysis-visual-trace-stream/contracts/analysis-visual-trace-stream.types";
import type { AnalysisVisualTraceSnapshot } from "../../types/analysis-visual-trace/analysis-visual-trace.types";

@Controller("api/analysis/sessions/:sessionId/visual-trace")
export class AnalysisVisualTraceController {
  public constructor(
    private readonly traces: AnalysisVisualTraceService,
    private readonly readService: AnalysisSessionReadService,
    private readonly users: RequestUserIdService,
    private readonly stream: AnalysisVisualTraceStreamService,
  ) {}

  @Get()
  async getSnapshot(
    @Param("sessionId", new ParseUUIDPipe({ version: "4" })) sessionId: string,
    @Headers() headers: RequestHeaderCollection,
  ): Promise<AnalysisVisualTraceSnapshot> {
    await this.readService.get(sessionId, await this.users.resolve(headers));
    return this.traces.getSnapshot(sessionId);
  }

  @Post("start")
  async start(
    @Param("sessionId", new ParseUUIDPipe({ version: "4" })) sessionId: string,
    @Headers() headers: RequestHeaderCollection,
  ): Promise<AnalysisVisualTraceSnapshot> {
    await this.readService.get(sessionId, await this.users.resolve(headers));
    return this.traces.start(sessionId);
  }

  @Post("stop")
  async stop(
    @Param("sessionId", new ParseUUIDPipe({ version: "4" })) sessionId: string,
    @Headers() headers: RequestHeaderCollection,
  ): Promise<AnalysisVisualTraceSnapshot> {
    await this.readService.get(sessionId, await this.users.resolve(headers));
    return this.traces.stop(sessionId);
  }


  @Post("stream-token")
  async createStreamToken(
    @Param("sessionId", new ParseUUIDPipe({ version: "4" })) sessionId: string,
    @Headers() headers: RequestHeaderCollection,
  ): Promise<AnalysisVisualTraceStreamToken> {
    const userId = await this.users.resolve(headers);
    await this.readService.get(sessionId, userId);
    return this.stream.createStreamToken(sessionId, userId);
  }

  @Get("frame")
  async getFrame(
    @Param("sessionId", new ParseUUIDPipe({ version: "4" })) sessionId: string,
    @Headers() headers: RequestHeaderCollection,
    @Res() response: Response,
  ): Promise<void> {
    await this.readService.get(sessionId, await this.users.resolve(headers));
    const frame = this.traces.getFrame(sessionId);

    if (!frame) {
      throw new DomainValidationError(
        "VISUAL_TRACE_FRAME_NOT_AVAILABLE",
        "Visual trace frame is not available yet",
      );
    }

    response.setHeader("Content-Type", frame.mime);
    response.setHeader("Cache-Control", "no-store");
    response.setHeader("X-Sova-Visual-Trace-Version", String(frame.version));
    response.setHeader("X-Sova-Visual-Trace-Updated-At", frame.updatedAt);
    response.send(frame.body);
  }
}
