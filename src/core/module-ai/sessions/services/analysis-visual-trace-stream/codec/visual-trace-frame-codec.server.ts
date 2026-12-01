import type { AnalysisVisualTraceFrameMetadata } from "../contracts/analysis-visual-trace-stream.types";

const HEADER_LENGTH_BYTES = 4;
const MAX_HEADER_BYTES = 64 * 1024;

export function encodeAnalysisVisualTraceFrame(
  metadata: AnalysisVisualTraceFrameMetadata,
  imageBody: Buffer,
): Buffer {
  if (imageBody.length === 0) {
    throw new Error("Visual trace frame image is empty");
  }

  const header = Buffer.from(JSON.stringify(metadata), "utf8");

  if (header.length > MAX_HEADER_BYTES) {
    throw new Error(`Visual trace frame metadata is too large: ${header.length}`);
  }

  const packet = Buffer.allocUnsafe(
    HEADER_LENGTH_BYTES + header.length + imageBody.length,
  );

  packet.writeUInt32BE(header.length, 0);
  header.copy(packet, HEADER_LENGTH_BYTES);
  imageBody.copy(packet, HEADER_LENGTH_BYTES + header.length);

  return packet;
}
