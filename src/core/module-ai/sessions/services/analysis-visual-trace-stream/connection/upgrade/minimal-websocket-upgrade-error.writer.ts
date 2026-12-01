import type { Socket } from "node:net";

export function writeHttpUpgradeError(
  socket: Socket,
  statusCode: number,
  message: string,
): void {
  const reason = statusCode === 401
    ? "Unauthorized"
    : statusCode === 404
      ? "Not Found"
      : "Bad Request";
  const body = `${message}\n`;
  socket.write([
    `HTTP/1.1 ${statusCode} ${reason}`,
    "Connection: close",
    "Content-Type: text/plain; charset=utf-8",
    "Cache-Control: no-store",
    `Content-Length: ${Buffer.byteLength(body, "utf8")}`,
    "",
    body,
  ].join("\r\n"));
  socket.destroy();
}
