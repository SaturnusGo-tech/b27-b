import { Injectable } from "@nestjs/common";

import type { EditableTestCasesSnapshot } from "../../../test-cases-editing/types/editable-test-cases/editable-test-cases.types";
import type {
  TmsPublicationReadiness,
  TmsReadinessBlocker,
} from "../../types/tms-publication/tms-publication.types";

@Injectable()
export class TmsReadinessService {
  assess(snapshot: EditableTestCasesSnapshot): TmsPublicationReadiness {
    const blockers: TmsReadinessBlocker[] = [];

    if (snapshot.cases.length === 0) {
      blockers.push({
        code: "TMS_EMPTY_TEST_CASE_SET",
        message: "There are no editable test cases prepared for publication.",
      });
    }

    const duplicateId = this.findDuplicateId(snapshot.cases.map((item) => item.id));
    if (duplicateId) {
      blockers.push({
        code: "TMS_DUPLICATE_TEST_CASE_ID",
        message: "Editable test cases contain duplicate identifiers.",
      });
    }

    return {
      ready: blockers.length === 0,
      blockers,
    };
  }

  private findDuplicateId(ids: readonly string[]): string | null {
    const seen = new Set<string>();
    for (const id of ids) {
      if (seen.has(id)) {
        return id;
      }
      seen.add(id);
    }
    return null;
  }
}
