/* --------------------------------------------------------------------------
   file: src/sub-modules/sources/references/services/tracker-reference-normalizer/tracker-reference-normalizer.service.ts
   -------------------------------------------------------------------------- */

import { Injectable } from "@nestjs/common";

import {
  TRACKER_PROJECT_ID_PATTERN,
  TRACKER_REFERENCE_KEY_PATTERN,
} from "../../constants/tracker-reference/tracker-reference.constants";
import { DomainValidationError } from "../../../../../shared/errors/exceptions/validation/validation.error";
import type {
  NormalizedTrackerReference,
  TrackerReferenceCandidate,
} from "../../types/tracker-reference/tracker-reference.types";


@Injectable()
export class TrackerReferenceNormalizerService {
  normalizeAll(
    references: readonly TrackerReferenceCandidate[],
  ): readonly NormalizedTrackerReference[] {
    const normalized = references.map((reference) => this.normalize(reference));
    const deduped = new Map<string, NormalizedTrackerReference>();

    for (const item of normalized) {
      const existing = deduped.get(item.canonicalId);

      if (!existing) {
        deduped.set(item.canonicalId, item);
        continue;
      }

      deduped.set(item.canonicalId, {
        ...existing,
        includeChildTasks:
          existing.includeChildTasks || item.includeChildTasks,
      });
    }

    return [...deduped.values()];
  }

  normalize(
    reference: TrackerReferenceCandidate,
  ): NormalizedTrackerReference {
    const input = reference.reference.trim();

    if (!input) {
      throw new DomainValidationError(
        "TRACKER_REFERENCE_EMPTY",
        "Tracker reference cannot be empty",
      );
    }

    const parsed = this.parseReference(input);

    if (!parsed) {
      throw new DomainValidationError(
        "TRACKER_REFERENCE_INVALID",
        "Enter a workspace issue key, project:id or workspace API path",
      );
    }

    if (parsed.kind === "issue") {
      const canonicalKey = parsed.key.toUpperCase();

      return {
        input,
        kind: "issue",
        key: canonicalKey,
        id: canonicalKey,
        canonicalId: `tracker:${canonicalKey}`,
        includeChildTasks: reference.includeChildTasks,
        browserUrlBase: parsed.browserUrlBase,
        browserUrl: `${parsed.browserUrlBase.replace(/\/+$/, "")}/${encodeURIComponent(canonicalKey)}`,
      };
    }

    const id = parsed.id;
    const key = `${parsed.kind.toUpperCase()}:${id}`;
    const browserUrl = parsed.browserUrl;

    return {
      input,
      kind: parsed.kind,
      key,
      id,
      canonicalId: `tracker:${parsed.kind}:${id.toLowerCase()}`,
      includeChildTasks: reference.includeChildTasks,
      browserUrlBase: parsed.browserUrlBase,
      browserUrl,
    };
  }

  private parseReference(input: string): { kind: "issue"; key: string; browserUrlBase: string } |
      { kind: "project"; id: string; browserUrl: string; browserUrlBase: string } | null {
    const path = input.startsWith("/api/workspace/") ? input : null;
    const key = path ? /^\/api\/workspace\/issues\/([\w-]+)\/?$/.exec(path)?.[1] : input;
    if (key && TRACKER_REFERENCE_KEY_PATTERN.test(key)) {
      return { kind: "issue", key, browserUrlBase: "/api/workspace/issues" };
    }

    const project = path ? /^\/api\/workspace\/projects\/([\w-]+)\/?$/.exec(path)?.[1]
      : /^project[:#]([A-Za-z0-9][A-Za-z0-9_-]{0,127})$/i.exec(input)?.[1];
    if (!project || !TRACKER_PROJECT_ID_PATTERN.test(project)) return null;
    return {
      kind: "project", id: project, browserUrlBase: "/api/workspace/projects",
      browserUrl: `/api/workspace/projects/${encodeURIComponent(project)}`,
    };
  }
}
