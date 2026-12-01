export function encodeServerFrame(opcode: number, payload: Buffer): Buffer {
  const firstByte = 0x80 | (opcode & 0x0f);

  if (payload.length < 126) {
    const frame = Buffer.allocUnsafe(2 + payload.length);
    frame[0] = firstByte;
    frame[1] = payload.length;
    payload.copy(frame, 2);
    return frame;
  }

  if (payload.length <= 0xffff) {
    const frame = Buffer.allocUnsafe(4 + payload.length);
    frame[0] = firstByte;
    frame[1] = 126;
    frame.writeUInt16BE(payload.length, 2);
    payload.copy(frame, 4);
    return frame;
  }

  const frame = Buffer.allocUnsafe(10 + payload.length);
  frame[0] = firstByte;
  frame[1] = 127;
  frame.writeBigUInt64BE(BigInt(payload.length), 2);
  payload.copy(frame, 10);
  return frame;
}
