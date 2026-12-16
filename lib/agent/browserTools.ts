import { AgentCommandError } from "./commands";
import { createEditorAgent } from "./editorAgent";
import { LIVE_TOOLS } from "./liveTools";

export const editorAgent = createEditorAgent();
export { AGENT_BATCH_SCHEMA } from "./schemas";
type Tool = {
  name: string;
  description: string;
  inputSchema: object;
  execute: (input: never) => Promise<unknown>;
};
const safe = (run: (input: never) => unknown) => async (input: never) => {
  try {
    return { ok: true, result: run(input) };
  } catch (error) {
    return {
      ok: false,
      error: {
        code: error instanceof AgentCommandError ? error.code : "INVALID_REQUEST",
        message: error instanceof Error ? error.message : "Invalid request.",
      },
      revision: editorAgent.inspect().revision,
    };
  }
};
export const EDITOR_AGENT_TOOLS: Tool[] = LIVE_TOOLS.map(({ method, ...definition }) => ({
  ...definition,
  execute: safe(editorAgent[method]),
}));

interface ModelContext {
  registerTool: (tool: Tool, options?: { signal: AbortSignal }) => void | Promise<unknown>;
  unregisterTool?: (name: string) => void;
}
/** Current Document API plus compatibility with browser builds using Navigator. */
export function registerEditorAgentTools(document: Document, navigator: Navigator) {
  const context =
    (document as Document & { modelContext?: ModelContext }).modelContext ??
    (navigator as Navigator & { modelContext?: ModelContext }).modelContext;
  if (!context?.registerTool) return () => {};
  const abort = new AbortController();
  for (const tool of EDITOR_AGENT_TOOLS) {
    try {
      Promise.resolve(context.registerTool(tool, { signal: abort.signal })).catch(() => {});
    } catch {
      /* The accessible command form remains available on unsupported browsers. */
    }
  }
  return () => {
    abort.abort();
    for (const tool of EDITOR_AGENT_TOOLS) context.unregisterTool?.(tool.name);
  };
}
