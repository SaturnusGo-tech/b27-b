import {
  Body,
  Controller,
  Get,
  Header,
  Headers,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Res,
  Sse,
  StreamableFile,
} from "@nestjs/common";
import type { MessageEvent } from "@nestjs/common";
import type { Response } from "express";
import type { Observable } from "rxjs";

import { DomainValidationError } from "../../../../../shared/errors/exceptions/validation/validation.error";
import { RequestUserIdService } from "../../../../../shared/identity/services/request-user-id/request-user-id.service";
import type { RequestHeaderCollection } from "../../../../../shared/identity/types/request-user/request-user.types";
import type { AnalysisResultArtifact } from "../../../analysis/types/analysis-result/analysis-result.types";
import type { AnalysisActiveJobsSummary } from "../../../execution/types/analysis-job/model/analysis-job.types";
import { AnalysisJobsRepository } from "../../../execution/repositories/analysis-jobs/analysis-jobs.repository";
import type { AnalysisPipelineDraft } from "../../types/analysis-pipeline-draft/analysis-pipeline-draft.types";
import type {
  AnalysisSessionWorkflowResponse,
} from "../../types/analysis-session/analysis-session.types";
import type { AnalysisSessionPreflightResult } from "../../types/analysis-session-preflight/analysis-session-preflight.types";
import {
  CreateAnalysisSessionDto,
  RetryFailedAnalysisSessionDto,
} from "../../dto/create-analysis-session/create-analysis-session.dto";
import { PreviewAnalysisPipelineDto } from "../../dto/preview-analysis-pipeline/preview-analysis-pipeline.dto";
import { SuggestWikiDocumentationTitleDto } from "../../dto/suggest-wiki-documentation-title/suggest-wiki-documentation-title.dto";
import { AnalysisPipelineDraftService } from "../../services/analysis-pipeline-draft/analysis-pipeline-draft.service";
import { AnalysisSessionCreateService } from "../../services/analysis-session-create/analysis-session-create.service";
import { AnalysisSessionCancelService } from "../../services/analysis-session-cancel/analysis-session-cancel.service";
import { AnalysisSessionPreflightService } from "../../services/analysis-session-preflight/analysis-session-preflight.service";
import {
  AnalysisWikiTitleSuggestionService,
  type AnalysisWikiTitleSuggestion,
} from "../../services/analysis-wiki-title-suggestion/analysis-wiki-title-suggestion.service";
import { AnalysisSessionReadService } from "../../services/analysis-session-read/analysis-session-read.service";
import { AnalysisSessionResultService } from "../../services/analysis-session-result/analysis-session-result.service";
import { AnalysisSessionRetryService } from "../../services/analysis-session-retry/analysis-session-retry.service";
import { AnalysisSessionWorkflowService } from "../../services/analysis-session-workflow/analysis-session-workflow.service";
import { AnalysisReviewReportService } from "../../services/analysis-review-report/analysis-review-report.service";
import { ProgressStreamService } from "../../../../../sub-modules/progress/events/services/progress-stream/progress-stream.service";

@Controller("api/analysis/sessions")
export class AnalysisSessionsController {
  public constructor(
    private readonly createService: AnalysisSessionCreateService,
    private readonly cancelService: AnalysisSessionCancelService,
    private readonly preflightService: AnalysisSessionPreflightService,
    private readonly wikiTitleSuggestions: AnalysisWikiTitleSuggestionService,
    private readonly readService: AnalysisSessionReadService,
    private readonly resultService: AnalysisSessionResultService,
    private readonly retryService: AnalysisSessionRetryService,
    private readonly pipelineDrafts: AnalysisPipelineDraftService,
    private readonly workflows: AnalysisSessionWorkflowService,
    private readonly reviewReports: AnalysisReviewReportService,
    private readonly streams: ProgressStreamService,
    private readonly jobs: AnalysisJobsRepository,
    private readonly users: RequestUserIdService,
  ) {}

  @Post("pipeline-draft")
  async previewPipeline(
    @Body() body: PreviewAnalysisPipelineDto,
  ): Promise<AnalysisPipelineDraft> {
    return this.pipelineDrafts.preview(body);
  }

  @Post("preflight")
  async preflight(
    @Body() body: CreateAnalysisSessionDto,
  ): Promise<AnalysisSessionPreflightResult> {
    return this.preflightService.inspect(body);
  }

  @Post("wiki-title-suggestion")
  async suggestWikiDocumentationTitle(
    @Body() body: SuggestWikiDocumentationTitleDto,
  ): Promise<AnalysisWikiTitleSuggestion> {
    return this.wikiTitleSuggestions.suggest(body);
  }

  @Post()
  async create(
    @Body() body: CreateAnalysisSessionDto,
    @Headers() headers: RequestHeaderCollection,
  ): Promise<AnalysisSessionWorkflowResponse> {
    return this.workflows.attach(
      await this.createService.create(body, await this.users.resolve(headers)),
    );
  }

  @Get("active")
  async active(
    @Headers() headers: RequestHeaderCollection,
  ): Promise<AnalysisActiveJobsSummary> {
    return this.jobs.activeForUser(await this.users.resolve(headers));
  }

  @Post(":sessionId/retry")
  async retryFailed(
    @Param("sessionId", new ParseUUIDPipe({ version: "4" })) sessionId: string,
    @Body() body: RetryFailedAnalysisSessionDto,
    @Headers() headers: RequestHeaderCollection,
  ): Promise<AnalysisSessionWorkflowResponse> {
    return this.workflows.attach(
      await this.retryService.retryFailed(
        sessionId,
        await this.users.resolve(headers),
        body,
      ),
    );
  }

  @Post(":sessionId/cancel")
  async cancel(
    @Param("sessionId", new ParseUUIDPipe({ version: "4" })) sessionId: string,
    @Headers() headers: RequestHeaderCollection,
  ): Promise<AnalysisSessionWorkflowResponse> {
    await this.readService.get(sessionId, await this.users.resolve(headers));
    return this.workflows.attach(await this.cancelService.cancel(sessionId));
  }

  @Get(":sessionId/workflow")
  async getWorkflow(
    @Param("sessionId", new ParseUUIDPipe({ version: "4" })) sessionId: string,
    @Headers() headers: RequestHeaderCollection,
  ): Promise<AnalysisPipelineDraft> {
    return (
      await this.workflows.attach(
        await this.readService.get(sessionId, await this.users.resolve(headers)),
      )
    ).workflow;
  }

  @Get(":sessionId")
  async getStatus(
    @Param("sessionId", new ParseUUIDPipe({ version: "4" })) sessionId: string,
    @Headers() headers: RequestHeaderCollection,
  ): Promise<AnalysisSessionWorkflowResponse> {
    return this.workflows.attach(
      await this.readService.get(sessionId, await this.users.resolve(headers)),
    );
  }

  @Get(":sessionId/result")
  async getResult(
    @Param("sessionId", new ParseUUIDPipe({ version: "4" })) sessionId: string,
    @Headers() headers: RequestHeaderCollection,
  ): Promise<AnalysisResultArtifact> {
    return this.resultService.get(sessionId, await this.users.resolve(headers));
  }

  @Get(":sessionId/review-report.pdf")
  @Header("Content-Type", "application/pdf")
  async downloadReviewReport(
    @Param("sessionId", new ParseUUIDPipe({ version: "4" })) sessionId: string,
    @Headers() headers: RequestHeaderCollection,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    const pdf = await this.reviewReports.generatePdf(
      sessionId,
      await this.users.resolve(headers),
    );
    response.setHeader(
      "Content-Disposition",
      `attachment; filename="${this.reviewReports.fileName(sessionId)}"`,
    );
    response.setHeader("Content-Length", String(pdf.byteLength));
    response.setHeader("Cache-Control", "no-store");
    return new StreamableFile(pdf);
  }

  @Sse(":sessionId/events/stream")
  async stream(
    @Param("sessionId", new ParseUUIDPipe({ version: "4" })) sessionId: string,
    @Query("afterSequence") afterSequence: string | undefined,
    @Query("userId") queryUserId: string | undefined,
    @Headers("last-event-id") lastEventId: string | undefined,
    @Headers() headers: RequestHeaderCollection,
  ): Promise<Observable<MessageEvent>> {
    const userId = await this.users.resolveForEventStream(headers, queryUserId);
    await this.readService.get(sessionId, userId);
    return this.streams.stream(sessionId, this.parseSequence(afterSequence ?? lastEventId));
  }

  private parseSequence(raw: string | undefined): number {
    if (!raw) return 0;
    const parsed = Number(raw);
    if (!Number.isSafeInteger(parsed) || parsed < 0) {
      throw new DomainValidationError(
        "PROGRESS_SEQUENCE_INVALID",
        "afterSequence must be a non-negative integer",
      );
    }
    return parsed;
  }
}
