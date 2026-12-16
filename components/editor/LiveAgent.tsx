"use client";
import { useEffect, useRef, useState } from "react";
import { EDITOR_AGENT_TOOLS } from "@/lib/agent/browserTools";
import { Button } from "@/components/ui/button";

export function useLiveAgent() {
  const socket = useRef<WebSocket | null>(null);
  const [status, setStatus] = useState<"offline" | "connecting" | "connected" | "closed">(
    "offline",
  );
  useEffect(
    () => () => {
      socket.current?.close();
    },
    [],
  );
  function disconnect() {
    socket.current?.close();
    socket.current = null;
    setStatus("offline");
  }
  function connect(code: string) {
    const match = /^(\d{1,5})-([a-f0-9]{48})$/.exec(code.trim());
    if (!match || Number(match[1]) > 65535 || Number(match[1]) < 1024) return setStatus("closed");
    disconnect();
    setStatus("connecting");
    try {
      const ws = new WebSocket(`ws://127.0.0.1:${match[1]}/${match[2]}`);
      socket.current = ws;
      ws.onopen = () => {
        if (socket.current === ws) setStatus("connected");
      };
      ws.onclose = () => {
        if (socket.current === ws) {
          socket.current = null;
          setStatus("closed");
        }
      };
      ws.onmessage = async (event) => {
        if (socket.current !== ws) return;
        try {
          const { id, name, args } = JSON.parse(event.data);
          const tool = EDITOR_AGENT_TOOLS.find((t) => t.name === name);
          if (!tool || typeof id !== "string") return ws.close();
          const result = await tool.execute(args as never);
          if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ id, result }));
        } catch {
          ws.close();
        }
      };
    } catch {
      setStatus("closed");
    }
  }
  return { status, connect, disconnect };
}

export function LiveAgent({ live }: { live: ReturnType<typeof useLiveAgent> }) {
  const [code, setCode] = useState("");
  const active = live.status === "connected" || live.status === "connecting";
  return (
    <section className="border-b px-5 py-3 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <a
          className="font-medium underline underline-offset-4"
          href="/docs/agents"
          target="_blank"
          rel="noreferrer"
        >
          Use with AI ↗
        </a>
        {active ? (
          <div className="flex items-center gap-2">
            <span role="status">
              {live.status === "connected" ? "Local agent connected" : "Connecting…"}
            </span>
            <Button size="xs" variant="outline" onClick={live.disconnect}>
              Disconnect
            </Button>
          </div>
        ) : (
          <form
            className="flex items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              live.connect(code);
              setCode("");
            }}
          >
            <input
              type="password"
              autoComplete="off"
              aria-label="Local MCP pairing code"
              placeholder="Local MCP pairing code"
              className="w-40 rounded-md border px-2 py-1"
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
            <Button type="submit" size="xs" variant="outline" disabled={!code.trim()}>
              Connect
            </Button>
          </form>
        )}
      </div>
      <p className="mt-2 text-muted-foreground">
        {live.status === "closed"
          ? "Connection closed. Ask your agent for a fresh pairing code."
          : "Connecting lets a local agent read, edit and export this tab’s work until you disconnect or reload."}
      </p>
    </section>
  );
}
