import { randomBytes, randomUUID } from "node:crypto";
import { WebSocketServer, type WebSocket } from "ws";
import { once } from "node:events";

export class LiveEditor {
  private server?: WebSocketServer;
  private socket?: WebSocket;
  private pending = new Map<string, (value: unknown) => void>();
  close() {
    this.socket?.terminate();
    this.server?.close();
    this.server = undefined;
    this.socket = undefined;
    for (const done of this.pending.values())
      done({ ok: false, error: "Editor disconnected. Inspect before retrying." });
  }
  async pair() {
    if (this.server) throw Error("Already connected or pairing. Disconnect before pairing again.");
    const token = randomBytes(24).toString("hex");
    const server = (this.server = new WebSocketServer({
      host: "127.0.0.1",
      port: 0,
      maxPayload: 32 * 1024 * 1024,
      verifyClient: ({
        origin,
        req,
      }: {
        origin: string;
        req: import("node:http").IncomingMessage;
      }) =>
        !!origin &&
        /^(https:\/\/path-shift\.vercel\.app|http:\/\/(localhost|127\.0\.0\.1):\d+)$/.test(
          origin,
        ) &&
        req.url === "/" + token &&
        !this.socket,
    }));
    await once(server, "listening");
    const address = server.address();
    if (!address || typeof address === "string") throw Error("Cannot bind local port");
    const expiry = setTimeout(() => {
      if (this.server === server) this.close();
    }, 120000).unref();
    server.on("connection", (socket) => {
      if (this.socket || server !== this.server) return socket.terminate();
      clearTimeout(expiry);
      this.socket = socket;
      socket.on("message", (data) => {
        try {
          const { id, result } = JSON.parse(data.toString());
          this.pending.get(id)?.(result);
        } catch {
          socket.terminate();
        }
      });
      socket.on("error", () => socket.terminate());
      socket.on("close", () => {
        if (this.socket === socket) this.close();
      });
    });
    return {
      code: address.port + "-" + token,
      instructions:
        "Paste this one-use code into Agent tools in the editor within two minutes. This grants read and edit access until disconnected.",
    };
  }
  call(name: string, args: unknown) {
    const socket = this.socket;
    if (!socket) throw Error("Call pathshift_pair and connect in Agent tools first.");
    const id = randomUUID();
    return new Promise<unknown>((resolve, reject) => {
      const timeout = setTimeout(() => {
        this.pending.delete(id);
        reject(Error("Editor timed out. Inspect before retrying."));
      }, 15000);
      this.pending.set(id, (result) => {
        clearTimeout(timeout);
        this.pending.delete(id);
        resolve(result);
      });
      socket.send(JSON.stringify({ id, name, args }));
    });
  }
}
