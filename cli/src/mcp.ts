import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { CallToolRequestSchema, ListToolsRequestSchema } from "@modelcontextprotocol/sdk/types.js";
import { realpath } from "node:fs/promises";
import { LIVE_TOOLS } from "../../lib/agent/liveTools";
import { LiveEditor } from "./live";
import { manifest, run, type Command } from "./commands";

export async function serve(directory: string) {
  const root = await realpath(directory);
  const server = new Server(
    { name: "pathshift", version: "0.1.0" },
    { capabilities: { tools: {} } },
  );
  const live = new LiveEditor();
  const files = manifest.map((tool) => ({ ...tool, name: "pathshift_" + tool.name }));
  const editor = LIVE_TOOLS.map(({ method: _method, ...tool }) => ({
    ...tool,
    name: tool.name.replace("pathshift_", "pathshift_live_"),
  }));
  const tools = [
    ...files,
    ...editor,
    ...["pair", "disconnect"].map((action) => ({
      name: "pathshift_" + action,
      description:
        action === "pair"
          ? "Start optional local editor pairing. Show the code to the user to enter in Agent tools."
          : "Stop pairing or disconnect the open editor",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
    })),
  ];
  server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools }));
  server.setRequestHandler(
    CallToolRequestSchema,
    async ({ params: { name, arguments: args = {} } }) => {
      try {
        let value: unknown;
        if (name === "pathshift_pair") value = await live.pair();
        else if (name === "pathshift_disconnect") {
          live.close();
          value = { disconnected: true };
        } else if (editor.some((tool) => tool.name === name))
          value = await live.call(name.replace("pathshift_live_", "pathshift_"), args);
        else if (files.some((tool) => tool.name === name))
          value = await run(name.slice(10) as Command, args, root);
        else throw Error("Unknown tool");
        const content: Array<
          { type: "text"; text: string } | { type: "image"; mimeType: string; data: string }
        > = [];
        if (
          value &&
          typeof value === "object" &&
          "data" in value &&
          Buffer.isBuffer(value.data) &&
          "mimeType" in value
        ) {
          content.push({
            type: "image",
            mimeType: String(value.mimeType),
            data: value.data.toString("base64"),
          });
          value = { ...value, data: undefined };
        }
        content.unshift({ type: "text", text: JSON.stringify(value) });
        return {
          content,
          isError: !!value && typeof value === "object" && "ok" in value && value.ok === false,
        };
      } catch (e) {
        return {
          isError: true,
          content: [{ type: "text" as const, text: e instanceof Error ? e.message : String(e) }],
        };
      }
    },
  );
  server.onclose = () => live.close();
  await server.connect(new StdioServerTransport());
}
