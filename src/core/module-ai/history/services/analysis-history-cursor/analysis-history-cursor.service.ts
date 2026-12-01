import { Injectable } from "@nestjs/common";
import { Buffer } from "node:buffer";

import { DomainValidationError } from "../../../../../shared/errors/exceptions/validation/validation.error";
import type { AnalysisHistoryCursor } from "../../types/analysis-history/analysis-history.types";

@Injectable()
export class AnalysisHistoryCursorService {
  encode(cursor: AnalysisHistoryCursor): string {
    return Buffer.from(JSON.stringify(cursor), "utf8").toString("base64url");
  }

  decode(raw: string | undefined): AnalysisHistoryCursor | null {
    if (!raw) return null;

    try {
      const decoded = Buffer.from(raw, "base64url").toString("utf8");
      const payload = JSON.parse(decoded) as Record<string, unknown>;
      const historyNumber = payload.historyNumber;

      if (
        typeof historyNumber !== "number" ||
        !Number.isSafeInteger(historyNumber) ||
        historyNumber <= 0
      ) {
        throw new Error("Invalid cursor payload");
      }

      return { historyNumber };
    } catch {
      throw new DomainValidationError(
        "ANALYSIS_HISTORY_CURSOR_INVALID",
        "History cursor is invalid or expired",
      );
    }
  }
}
