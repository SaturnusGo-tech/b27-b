export type RequestContext = Readonly<{
  requestId: string;
  correlationId: string;
  sessionId?: string;
  jobId?: string;
  userId?: string;
}>;
