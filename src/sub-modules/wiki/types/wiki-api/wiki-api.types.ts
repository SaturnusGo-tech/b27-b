export type WikiPageSummary = Readonly<{
  id: string;
  slug: string;
  title: string | null;
  url: string | null;
  isDraft: boolean | null;
}>;

export type WikiPageWriteInput = Readonly<{
  title: string;
  slug: string;
  body: string;
  design?: WikiPageDesignSummary;
}>;

export type WikiPageDesignSummary = Readonly<{
  profileId: string;
  profileLabel: string;
  selectedReason: string;
  templateId: number | null;
  templateKey: string | null;
  templateMode: "markdown";
  templateSource: "env" | "wiki_api" | "none";
  openApiOperations: readonly string[];
}>;
