import { Injectable } from "@nestjs/common";

@Injectable()
export class AnalysisSessionDisplayNameService {
  fromRunCount(trackerKey: string | null | undefined, previousRunsCount: number): string {
    return this.format(trackerKey, Math.max(1, previousRunsCount + 1));
  }

  format(trackerKey: string | null | undefined, version: number): string {
    const safeVersion = Number.isSafeInteger(version) && version > 0 ? version : 1;
    return `V${safeVersion}`;
  }

  normalize(value: string | null | undefined): string | null {
    const normalized = value?.trim().replace(/\s+/g, " ");
    return normalized ? normalized.slice(0, 160) : null;
  }
}
