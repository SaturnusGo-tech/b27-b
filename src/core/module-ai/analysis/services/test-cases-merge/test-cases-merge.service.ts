import { Injectable } from "@nestjs/common";

import type {
  GeneratedTestCase,
  TestCasesArtifact,
} from "../../types/test-cases/test-cases.types";

const TEST_CASES_LIMIT = 300;
const ACCEPTANCE_CASE_ID_PREFIX = "TC-EXT";
const CHUNK_CASE_ID_PREFIX = "TC-MERGED";

@Injectable()
export class TestCasesMergeService {
  merge(
    primary: TestCasesArtifact,
    acceptance: TestCasesArtifact | null,
  ): TestCasesArtifact {
    if (!acceptance) {
      return primary;
    }

    const seen = new Set<string>();
    const ids = new Set<string>();
    const cases: GeneratedTestCase[] = [];

    for (const item of primary.cases) {
      this.pushIfNew(item, seen, ids, cases);
    }

    for (const item of acceptance.cases) {
      const next = this.withUniqueId(
        item,
        cases.length + 1,
        ids,
        ACCEPTANCE_CASE_ID_PREFIX,
      );
      this.pushIfNew(next, seen, ids, cases);
    }

    return {
      ...primary,
      cases: cases.slice(0, TEST_CASES_LIMIT),
    };
  }


  mergeAcceptedEdits(
    primary: TestCasesArtifact,
    acceptance: TestCasesArtifact | null,
  ): TestCasesArtifact {
    if (!acceptance) {
      return primary;
    }

    const acceptedById = new Map(
      acceptance.cases.map((item) => [item.id, item] as const),
    );
    const acceptedByKey = new Map(
      acceptance.cases.map((item) => [this.normalizedKey(item.title, item.objective), item] as const),
    );

    return {
      ...primary,
      cases: primary.cases.map((item) => {
        const accepted = acceptedById.get(item.id) ??
          acceptedByKey.get(this.normalizedKey(item.title, item.objective));
        if (!accepted) return item;

        return {
          ...accepted,
          id: item.id,
          sourceIds: accepted.sourceIds.length > 0 ? accepted.sourceIds : item.sourceIds,
          trace: {
            sourceIds: accepted.trace?.sourceIds?.length ? accepted.trace.sourceIds : item.trace?.sourceIds ?? item.sourceIds,
            evidenceIds: accepted.trace?.evidenceIds ?? item.trace?.evidenceIds ?? [],
            reviewRefs: accepted.trace?.reviewRefs ?? item.trace?.reviewRefs ?? [],
            qaFocusRefs: accepted.trace?.qaFocusRefs ?? item.trace?.qaFocusRefs ?? [],
            coverageItemIds: accepted.trace?.coverageItemIds ?? item.trace?.coverageItemIds ?? [],
            tmsKnowledgeExampleIds: accepted.trace?.tmsKnowledgeExampleIds ?? item.trace?.tmsKnowledgeExampleIds ?? [],
          },
        };
      }),
    };
  }

  mergeMany(artifacts: readonly TestCasesArtifact[]): TestCasesArtifact {
    const seen = new Set<string>();
    const ids = new Set<string>();
    const cases: GeneratedTestCase[] = [];

    for (const artifact of artifacts) {
      for (const item of artifact.cases) {
        const next = this.withUniqueId(
          item,
          cases.length + 1,
          ids,
          CHUNK_CASE_ID_PREFIX,
        );
        this.pushIfNew(next, seen, ids, cases);
      }
    }

    const base = artifacts[0];

    return {
      ...(base ?? { cases: [] }),
      cases: cases.slice(0, TEST_CASES_LIMIT),
    };
  }

  private pushIfNew(
    item: GeneratedTestCase,
    seen: Set<string>,
    ids: Set<string>,
    cases: GeneratedTestCase[],
  ): void {
    const key = this.normalizedKey(item.title, item.objective);

    if (seen.has(key) || ids.has(item.id) || cases.length >= TEST_CASES_LIMIT) {
      return;
    }

    seen.add(key);
    ids.add(item.id);
    cases.push(item);
  }

  private withUniqueId(
    item: GeneratedTestCase,
    ordinal: number,
    ids: ReadonlySet<string>,
    prefix: string,
  ): GeneratedTestCase {
    if (!ids.has(item.id)) {
      return item;
    }

    let index = ordinal;
    let id = `${prefix}-${index}`;

    while (ids.has(id)) {
      index += 1;
      id = `${prefix}-${index}`;
    }

    return { ...item, id };
  }

  private normalizedKey(left: string, right: string): string {
    return `${left}\n${right}`.toLowerCase().replace(/\s+/g, " ").trim();
  }
}
