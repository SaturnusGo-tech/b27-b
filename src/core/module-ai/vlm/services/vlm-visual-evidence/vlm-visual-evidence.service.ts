import { createHash } from "node:crypto";

import { Injectable } from "@nestjs/common";

import type { SourceEvidenceSegment } from "../../../context/types/source-evidence/model/source-evidence.types";
import type { VlmGenerateSuccess } from "../../types/vlm-api/vlm-api.types";
import type { VlmStoredVisualAsset } from "../../types/vlm-visual-source/vlm-visual-source.types";

@Injectable()
export class VlmVisualEvidenceService {
  build(
    asset: VlmStoredVisualAsset,
    result: VlmGenerateSuccess,
  ): SourceEvidenceSegment {
    const quote = this.quote(asset, result);

    return {
      evidenceId: this.evidenceId(asset.source.parentSourceId, asset.hash, quote),
      sourceId: asset.source.parentSourceId,
      sourceKind: "tracker",
      evidenceKind: "visual_observation",
      label: `${asset.source.taskKey} · визуальный источник · ${asset.source.name}`,
      href: null,
      quote,
    };
  }

  private quote(asset: VlmStoredVisualAsset, result: VlmGenerateSuccess): string {
    return [
      `Visual source type: ${asset.source.sourceType}`,
      `Visual source id: ${asset.source.sourceId}`,
      `File name: ${asset.source.name}`,
      asset.source.contextLabel ? `Source context: ${asset.source.contextLabel}` : null,
      asset.source.contextText ? `Nearby source text: ${asset.source.contextText}` : null,
      `VLM observation: ${result.responseText}`,
      result.extractedText ? `OCR text: ${result.extractedText}` : null,
      `VLM request id: ${result.requestId}`,
    ]
      .filter(Boolean)
      .join("\n");
  }

  private evidenceId(parentSourceId: string, hash: string, quote: string): string {
    const digest = createHash("sha256")
      .update(`${parentSourceId}\u0000${hash}\u0000${quote}`)
      .digest("hex")
      .slice(0, 24);
    return `evidence:visual:${digest}`;
  }
}
