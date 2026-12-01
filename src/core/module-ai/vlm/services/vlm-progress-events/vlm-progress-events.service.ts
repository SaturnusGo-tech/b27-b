import { Injectable } from "@nestjs/common";

import { ProgressEventFactoryService } from "../../../../../sub-modules/progress/events/services/progress-event-factory/progress-event-factory.service";
import { ProgressPublisherService } from "../../../../../sub-modules/progress/events/services/progress-publisher/progress-publisher.service";
import type { ProgressPayload } from "../../../../../sub-modules/progress/events/types/progress-event/progress-event.types";
import { AnalysisStage } from "../../../sessions/types/analysis-stage/analysis-stage";
import type {
  VlmGenerateFailure,
  VlmGenerateSuccess,
} from "../../types/vlm-api/vlm-api.types";
import type {
  VlmStoredVisualAsset,
  VlmVisualSourceCandidate,
} from "../../types/vlm-visual-source/vlm-visual-source.types";
import { VlmVisualAssetStoreService } from "../vlm-visual-asset-store/vlm-visual-asset-store.service";

@Injectable()
export class VlmProgressEventsService {
  public constructor(
    private readonly events: ProgressEventFactoryService,
    private readonly publisher: ProgressPublisherService,
    private readonly assets: VlmVisualAssetStoreService,
  ) {}

  async visualSourcesDetected(
    sessionId: string,
    rootKey: string,
    count: number,
  ): Promise<void> {
    await this.publisher.publish(sessionId, this.events.stageStarted(
      AnalysisStage.ContextAssembly,
      `SOVA обнаружила визуальные источники: ${count}`,
      { toolName: "vlm_visual_reader", sourceType: "vlm", rootKey },
    ));
  }

  async visualSourceReading(
    sessionId: string,
    candidate: VlmVisualSourceCandidate,
  ): Promise<void> {
    await this.publisher.publish(sessionId, this.events.stageStarted(
      AnalysisStage.ContextAssembly,
      "SOVA нашла изображение и отправляет его в VLM",
      this.visualPayload(candidate, {
        actionItems: [
          this.actionItem("Картинка обнаружена", `Источник: ${candidate.taskKey}`),
          ...(candidate.contextText
            ? [this.actionItem("Сверяю картинку с текстом рядом", candidate.contextText)]
            : []),
          this.actionItem(
            "Передаю изображение в VLM",
            "Модель извлекает визуальные признаки, текст и смысл изображения",
            "running",
          ),
        ],
      }),
    ));
  }

  async visualSourceDegraded(
    sessionId: string,
    asset: VlmStoredVisualAsset,
    result: VlmGenerateFailure,
  ): Promise<void> {
    await this.publisher.publish(sessionId, this.events.stageCompleted(
      AnalysisStage.ContextAssembly,
      "VLM не смогла описать изображение",
      this.visualAssetPayload(sessionId, asset, {
        sourceBytes: asset.bytes,
        errorCode: result.code,
        actionItems: [
          this.actionItem("Картинка обнаружена", `Источник: ${asset.source.taskKey}`),
          ...(asset.source.contextText
            ? [this.actionItem("Текст рядом с картинкой учтён", this.preview(asset.source.contextText, 220))]
            : []),
          this.actionItem("VLM вернула degraded-результат", result.safeMessage),
        ],
      }),
    ));
  }

  async visualSourceObserved(
    sessionId: string,
    asset: VlmStoredVisualAsset,
    result: VlmGenerateSuccess,
  ): Promise<void> {
    const observation = this.preview(result.responseText);

    await this.publisher.publish(sessionId, this.events.stageCompleted(
      AnalysisStage.ContextAssembly,
      `VLM описала изображение: ${observation}`,
      this.visualAssetPayload(sessionId, asset, {
        sourceBytes: asset.bytes,
        vlmRequestId: result.requestId,
        evidenceKind: "visual_observation",
        visualObservation: observation,
        visualObservationFull: this.normalize(result.responseText),
        ocrText: result.extractedText ? this.preview(result.extractedText, 320) : null,
        ocrTextFull: result.extractedText ? this.normalize(result.extractedText) : null,
        actionItems: [
          this.actionItem("Картинка обнаружена", `Источник: ${asset.source.taskKey}`),
          ...(asset.source.contextText
            ? [this.actionItem("Текст рядом с картинкой учтён", this.preview(asset.source.contextText, 220))]
            : []),
          this.actionItem("VLM проанализировала изображение", observation),
          ...(result.extractedText
            ? [this.actionItem("OCR извлёк текст", this.preview(result.extractedText, 220))]
            : []),
        ],
      }),
    ));
  }

  async analysisCompleted(
    sessionId: string,
    rootKey: string,
    count: number,
  ): Promise<void> {
    await this.publisher.publish(sessionId, this.events.stageCompleted(
      AnalysisStage.ContextAssembly,
      `VLM-анализ завершён: наблюдений ${count}`,
      { toolName: "vlm_visual_reader", sourceType: "vlm", rootKey },
    ));
  }

  private visualPayload(
    candidate: VlmVisualSourceCandidate,
    extra: ProgressPayload = {},
  ): ProgressPayload {
    return {
      toolName: "vlm_visual_reader",
      sourceType: "vlm",
      taskKey: candidate.taskKey,
      fileName: candidate.name,
      visualSourceId: candidate.sourceId,
      visualSourceType: candidate.sourceType,
      visualSourceContextLabel: candidate.contextLabel,
      visualSourceContextText: candidate.contextText,
      ...extra,
    };
  }

  private visualAssetPayload(
    sessionId: string,
    asset: VlmStoredVisualAsset,
    extra: ProgressPayload = {},
  ): ProgressPayload {
    return {
      ...this.visualPayload(asset.source),
      visualSourceImageUrl: this.assets.visualPreviewUrl(asset),
      visualSourceImageMimeType: asset.mimeType,
      visualSourceImageBytes: asset.bytes,
      ...extra,
    };
  }

  private actionItem(
    title: string,
    detail: string | null,
    status: "completed" | "running" = "completed",
  ): ProgressPayload {
    return { title, detail, status, kind: "vlm_visual_evidence" };
  }

  private preview(value: string, maxChars = 520): string {
    const normalized = this.normalize(value);
    return normalized.length <= maxChars
      ? normalized
      : `${normalized.slice(0, Math.max(0, maxChars - 1)).trimEnd()}…`;
  }

  private normalize(value: string): string {
    const normalized = value.replace(/\s+/g, " ").trim();
    return normalized;
  }
}
