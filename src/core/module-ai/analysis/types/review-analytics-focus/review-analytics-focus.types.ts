export type ReviewAnalyticsFocusPriority = "critical" | "high" | "medium" | "low";

export type ReviewAnalyticsFocusEvidence = Readonly<{
  sourceId: string;
  label: string;
  quote?: string;
  url?: string;
}>;

export type ReviewAnalyticsFocusFieldLabels = Readonly<{
  summary: string;
  nextAction: string;
  owner: string;
  decisionQuestion: string;
  qaFocus: string;
  pmAnalystFocus: string;
  businessImpact: string;
  unlocks: string;
  sourceIssues: string;
  preventedFailure: string;
  evidence: string;
}>;

export type ReviewAnalyticsFocusItem = Readonly<{
  id: string;
  title: string;
  priority: ReviewAnalyticsFocusPriority;
  priorityLabel: string;
  riskZones: readonly string[];
  summary: string;
  nextAction: string;
  owner: string;
  decisionQuestion?: string;
  qaFocus: string;
  pmAnalystFocus: string;
  businessImpact: string;
  preventedFailure: string;
  unlocks: readonly string[];
  sourceIssueIds: readonly string[];
  sourceIssueTitles: readonly string[];
  evidence: readonly ReviewAnalyticsFocusEvidence[];
}>;

export type ReviewAnalyticsFocusGroup = Readonly<{
  id: string;
  title: string;
  subtitle: string;
  items: readonly ReviewAnalyticsFocusItem[];
}>;

export type ReviewAnalyticsFocus = Readonly<{
  title: string;
  subtitle: string;
  fieldLabels: ReviewAnalyticsFocusFieldLabels;
  groups: readonly ReviewAnalyticsFocusGroup[];
}>;
