import { parseArgs } from "node:util";
import { readFile } from "node:fs/promises";
import { commands, manifest, run, type Command } from "./commands";

async function main() {
  const [name, ...args] = process.argv.slice(2);
  if (!name || name === "--help" || name === "help") {
    console.log(
      [
        "pathshift <command> [input] [target] [options]",
        "Use <command> --help for JSON options. Outputs must be new files.",
        "apply reads --batch file.json. All commands return JSON.",
        ...manifest.map((m) => m.name + "  " + m.description),
        "mcp --root DIRECTORY  Start a local stdio server",
      ].join("\n"),
    );
    return;
  }
  if (name === "mcp") {
    const { values } = parseArgs({
      args,
      options: { root: { type: "string" }, help: { type: "boolean" } },
    });
    if (values.help) return console.log("pathshift mcp --root DIRECTORY");
    if (!values.root) throw Error("Specify --root for MCP file access");
    const { serve } = await import("./mcp");
    return serve(values.root);
  }
  if (!Object.hasOwn(commands, name)) throw Error("Unknown command. Run pathshift --help");
  const key = name as Command;
  const entry = manifest.find((m) => m.name === name)!;
  if (args.includes("--help")) return console.log(JSON.stringify(entry, null, 2));
  const flags: Record<string, { type: "string" | "boolean" }> = { json: { type: "boolean" } };
  for (const option of Object.keys(commands[key].shape)) flags[option] = { type: "string" };
  const { values, positionals } = parseArgs({ args, options: flags, allowPositionals: true });
  const input: Record<string, unknown> = { ...values };
  delete input.json;
  for (const k of ["input", "target"])
    if (k in flags && positionals.length && !input[k]) input[k] = positionals.shift();
  if (positionals.length) throw Error("Unexpected argument");
  for (const k of ["time", "size", "duration", "frames"])
    if (k in input) input[k] = Number(input[k]);
  if (typeof input.batch === "string")
    input.batch = JSON.parse(await readFile(input.batch, "utf8"));
  console.log(JSON.stringify(await run(key, input)));
}
main().catch((error) => {
  console.error(
    JSON.stringify({ ok: false, code: error.code ?? "INVALID_REQUEST", message: error.message }),
  );
  process.exitCode = 1;
});
