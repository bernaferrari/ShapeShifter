import { execFileSync } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
const read = (path) => readFile("../" + path, "utf8");
const pages = await Promise.all(
  ["docs/agent-cli.md", "docs/agent-editor.md", "public/skills/pathshift/SKILL.md"].map(read),
);
const guide = pages.join("\n");
await writeFile("../public/llms-full.txt", guide);
const manifest = JSON.parse(
  execFileSync(process.execPath, ["dist/main.js", "manifest"], { encoding: "utf8" }),
);
await writeFile("../public/schemas/commands.json", JSON.stringify(manifest, null, 2) + "\n");
