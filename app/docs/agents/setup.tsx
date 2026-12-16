"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";

export function Copy({ value, label }: { value: string; label: string }) {
  const [state, set] = useState("");
  return (
    <Button
      size="sm"
      variant="outline"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          set("Copied");
        } catch {
          set("Copy manually below");
        }
        setTimeout(() => set(""), 2200);
      }}
    >
      {state || label}
    </Button>
  );
}
export function Setup() {
  const [repo, setRepo] = useState("");
  const [root, setRoot] = useState("");
  const config = {
    command: "node",
    args: [repo.trim().replace(/\/$/, "") + "/cli/dist/main.js", "mcp", "--root", root.trim()],
  };
  const ready = [repo, root].every((p) => /^(\/|[A-Za-z]:[\\/])/.test(p.trim()));
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        {["Pathshift checkout", "Artwork directory"].map((label, i) => (
          <label key={label} className="text-sm font-medium">
            {label}
            <input
              className="mt-1 block w-full rounded-lg border bg-background px-3 py-2 font-mono text-sm"
              placeholder={i ? "/path/to/icons" : "/path/to/ShapeShifter"}
              value={i ? root : repo}
              onChange={(e) => (i ? setRoot : setRepo)(e.target.value)}
            />
          </label>
        ))}
      </div>
      {ready && (
        <>
          <div className="flex flex-wrap gap-2">
            <a
              className="rounded-lg bg-primary px-3 py-2 text-sm font-medium text-primary-foreground"
              href={
                "vscode:mcp/install?" +
                encodeURIComponent(JSON.stringify({ name: "pathshift", ...config }))
              }
            >
              Install in VS Code
            </a>
            <Copy
              label="Copy MCP config"
              value={JSON.stringify({ mcpServers: { pathshift: config } }, null, 2)}
            />
          </div>
          <pre className="overflow-auto rounded-xl bg-muted p-4 text-xs">
            {JSON.stringify({ mcpServers: { pathshift: config } }, null, 2)}
          </pre>
        </>
      )}
    </div>
  );
}
