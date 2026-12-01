export type AnalysisScopeFingerprint = Readonly<{
  scopeId: string;
  trackerKey: string;
  trackerReference: string;
  includeChildTasks: boolean;
  fingerprint: string;
}>;
