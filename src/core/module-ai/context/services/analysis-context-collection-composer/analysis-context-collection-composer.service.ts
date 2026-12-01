import { Injectable } from "@nestjs/common";

import type {
  AnalysisContextCollection,
  AnalysisScopeContextSnapshot,
} from "../../types/analysis-context-collection/analysis-context-collection.types";
import type { SourceContextIndex } from "../../types/source-context/model/source-context.types";

@Injectable()
export class AnalysisContextCollectionComposerService {
  public compose(
    scopes: readonly AnalysisScopeContextSnapshot[],
  ): AnalysisContextCollection {
    return {
      scopes,
      sourceIndex: this.mergeSourceIndexes(
        scopes.map((scope) => scope.context.sourceIndex),
      ),
      warnings: scopes.flatMap((scope) => scope.context.warnings),
      assembledAt: new Date().toISOString(),
    };
  }

  private mergeSourceIndexes(
    indexes: readonly SourceContextIndex[],
  ): SourceContextIndex {
    return {
      primarySourceIds: this.unique(
        indexes.flatMap((index) => index.primarySourceIds),
      ),
      usedSourceIds: this.unique(
        indexes.flatMap((index) => index.usedSourceIds),
      ),
    };
  }

  private unique(values: readonly string[]): readonly string[] {
    return [...new Set(values)];
  }
}
