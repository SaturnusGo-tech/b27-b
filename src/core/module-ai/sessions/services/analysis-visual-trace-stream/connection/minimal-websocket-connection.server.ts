import { EventEmitter } from "node:events";
import { createHash } from "node:crypto";
import type { IncomingMessage } from "node:http";
import type { Socket } from "node:net";
import { encodeServerFrame } from "./frames/minimal-websocket-frame.encoder";
import { writeHttpUpgradeError } from "./upgrade/minimal-websocket-upgrade-error.writer";

const WEBSOCKET_GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";
const MAX_CONTROL_PAYLOAD_BYTES = 125;
const CLOSE_NORMAL = 1000;
const CLOSE_PROTOCOL_ERROR = 1002;

type MinimalWebSocketEvents = {
  close: [];
  error: [Error];
};

export class MinimalWebSocketConnection extends EventEmitter {
  private isClosed = false;

  private constructor(private readonly socket: Socket) {
    super();
    this.socket.on("data", (chunk) => this.handleClientFrames(chunk));
    this.socket.once("close", () => this.markClosed());
    this.socket.once("end", () => this.markClosed());
    this.socket.once("error", (error) => {
      this.emit("error", error instanceof Error ? error : new Error(String(error)));
      this.markClosed();
    });
  }

  static accept(
    request: IncomingMessage,
    socket: Socket,
    head: Buffer,
  ): MinimalWebSocketConnection | null {
    const key = request.headers["sec-websocket-key"];

    if (typeof key !== "string" || !key.trim()) {
      writeHttpUpgradeError(socket, 400, "Missing Sec-WebSocket-Key");
      return null;
    }

    const accept = createHash("sha1")
      .update(`${key}${WEBSOCKET_GUID}`)
      .digest("base64");

    socket.write([
      "HTTP/1.1 101 Switching Protocols",
      "Upgrade: websocket",
      "Connection: Upgrade",
      `Sec-WebSocket-Accept: ${accept}`,
      "Cache-Control: no-store",
      "",
      "",
    ].join("\r\n"));

    const connection = new MinimalWebSocketConnection(socket);
    if (head.length > 0) {
      connection.handleClientFrames(head);
    }

    return connection;
  }

  override on<EventName extends keyof MinimalWebSocketEvents>(
    eventName: EventName,
    listener: (...args: MinimalWebSocketEvents[EventName]) => void,
  ): this {
    return super.on(eventName, listener);
  }

  override once<EventName extends keyof MinimalWebSocketEvents>(
    eventName: EventName,
    listener: (...args: MinimalWebSocketEvents[EventName]) => void,
  ): this {
    return super.once(eventName, listener);
  }

  get closed(): boolean {
    return this.isClosed || this.socket.destroyed;
  }

  get bufferedAmount(): number {
    return this.socket.writableLength;
  }

  sendBinary(payload: Buffer): boolean {
    if (this.closed) return false;
    return this.socket.write(encodeServerFrame(0x2, payload));
  }

  close(code = CLOSE_NORMAL, reason = ""): void {
    if (this.closed) return;

    const reasonBytes = Buffer.from(reason, "utf8").subarray(
      0,
      Math.max(0, MAX_CONTROL_PAYLOAD_BYTES - 2),
    );
    const payload = Buffer.allocUnsafe(2 + reasonBytes.length);
    payload.writeUInt16BE(code, 0);
    reasonBytes.copy(payload, 2);

    this.socket.write(encodeServerFrame(0x8, payload), () => {
      this.socket.end();
      this.markClosed();
    });
  }

  terminate(): void {
    if (this.closed) return;
    this.socket.destroy();
    this.markClosed();
  }

  private markClosed(): void {
    if (this.isClosed) return;
    this.isClosed = true;
    this.emit("close");
  }

  private handleClientFrames(buffer: Buffer): void {
    let offset = 0;

    while (offset + 2 <= buffer.length) {
      const first = buffer[offset];
      const second = buffer[offset + 1];
      if (first === undefined || second === undefined) return;

      const opcode = first & 0x0f;
      const masked = (second & 0x80) === 0x80;
      let length = second & 0x7f;
      offset += 2;

      if (length === 126) {
        if (offset + 2 > buffer.length) return;
        length = buffer.readUInt16BE(offset);
        offset += 2;
      } else if (length === 127) {
        if (offset + 8 > buffer.length) return;
        const longLength = buffer.readBigUInt64BE(offset);
        if (longLength > BigInt(Number.MAX_SAFE_INTEGER)) {
          this.close(CLOSE_PROTOCOL_ERROR, "Frame too large");
          return;
        }
        length = Number(longLength);
        offset += 8;
      }

      let mask: Buffer | null = null;
      if (masked) {
        if (offset + 4 > buffer.length) return;
        mask = buffer.subarray(offset, offset + 4);
        offset += 4;
      }

      if (offset + length > buffer.length) return;
      const payload = Buffer.from(buffer.subarray(offset, offset + length));
      offset += length;

      if (mask) {
        for (let index = 0; index < payload.length; index += 1) {
          const maskByte = mask[index % 4];
          const payloadByte = payload[index];
          if (maskByte !== undefined && payloadByte !== undefined) {
            payload[index] = payloadByte ^ maskByte;
          }
        }
      }

      if (opcode === 0x8) {
        this.close(CLOSE_NORMAL, "Client closed visual trace stream");
        return;
      }

      if (opcode === 0x9) {
        this.socket.write(encodeServerFrame(0xA, payload.subarray(0, MAX_CONTROL_PAYLOAD_BYTES)));
        continue;
      }

      if (opcode === 0xA) continue;
    }
  }
}
export { writeHttpUpgradeError } from "./upgrade/minimal-websocket-upgrade-error.writer";
