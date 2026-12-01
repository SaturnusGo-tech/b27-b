import type { ProgressEvent } from "../progress-event/progress-event.types";

export type ProgressEventRow = Readonly<{
  session_id: string;
  sequence: number;
  timestamp: string;
  event_type: ProgressEvent["eventType"];
  stage: ProgressEvent["stage"];
  status: ProgressEvent["status"];
  message: string;
  payload_json: string | null;
}>;

export type EventSequenceRow = Readonly<{
  event_sequence: number;
}>;
