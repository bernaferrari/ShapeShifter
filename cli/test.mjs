import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import sharp from "sharp";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import {
  createProject,
  apply,
  inspect,
  preview,
  evaluate,
  AGENT_EXPORT_FORMATS,
  exportAgentSnapshot,
} from "./dist/sdk.js";
const cli = join(import.meta.dirname, "dist/main.js");
const examples = join(import.meta.dirname, "../public/examples");
const [heart, star] = await Promise.all(
  ["heart", "star"].map((n) => readFile(join(examples, n + ".svg"), "utf8")),
);
const project = createProject(heart, star, 400, "Heart");
test("import, morph, evaluate, render and export", async () => {
  const p = JSON.parse(JSON.stringify(project));
  const poses = [0, 200, 400].map((t) => evaluate(p, t).nodes[0].d);
  assert.equal(new Set(poses).size, 3);
  assert.throws(() => createProject(heart, "<svg/>"));
  assert.throws(() => createProject(heart, star.replace("24 24", "48 48")));
  assert.throws(() => evaluate(p, 401));
  const sheet = await preview(p, { size: 64 });
  assert.equal((await sharp(sheet.data).metadata()).width, 320);
  const gif = await preview(p, { gif: true, frames: 8 });
  assert.equal((await sharp(gif.data).metadata()).pages, 8);
  for (const format of AGENT_EXPORT_FORMATS) {
    const result = exportAgentSnapshot(p.document, 0, { ownerId: "icon", format });
    assert.ok(result.ready && result.byteLength > 0, format + JSON.stringify(result.diagnostics));
    if (format === "compose") assert.match(result.content, /@Composable/);
    if (format === "flutter") assert.match(result.content, /CustomPainter/);
  }
});
test("file edits reject stale revisions and failed batches leave the input intact", () => {
  const { revision, owners } = inspect(project);
  const edit = {
    type: "renameLayer",
    ownerId: "icon",
    layerId: owners[1].layers[0].id,
    name: "Accent",
  };
  const batch = { expectedRevision: revision, commands: [edit] };
  const updated = apply(project, batch).project;
  assert.equal(inspect(updated).owners[1].layers[0].name, "Accent");
  assert.throws(() => apply(updated, batch), /conflict/);
  assert.throws(() =>
    apply(project, { ...batch, commands: [edit, { ...edit, layerId: "missing" }] }),
  );
  assert.equal(inspect(project).revision, revision);
});
test("CLI and MCP client share files and respect workspace bounds", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "pathshift-"));
  const run = (...args) =>
    JSON.parse(execFileSync(process.execPath, [cli, ...args], { cwd: root, stdio: "pipe" }));
  const client = new Client({ name: "test", version: "1" });
  t.after(async () => {
    await client.close();
    await rm(root, { recursive: true, force: true });
  });
  const input = "test.pathshift";
  run("import", join(examples, "heart.svg"), "--output", input);
  assert.equal(run("validate", input).valid, true);
  const { revision, owners } = run("inspect", input);
  await writeFile(
    join(root, "batch.json"),
    JSON.stringify({
      expectedRevision: revision,
      commands: [
        { type: "renameLayer", ownerId: "icon", layerId: owners[1].layers[0].id, name: "New" },
      ],
    }),
  );
  run("apply", input, "--batch", "batch.json", "--output", "new.pathshift");
  await client.connect(
    new StdioClientTransport({ command: process.execPath, args: [cli, "mcp", "--root", root] }),
  );
  const tools = (await client.listTools()).tools;
  assert.ok(tools.some((t) => t.name === "pathshift_live_apply"));
  const call = (name, args) => client.callTool({ name: "pathshift_" + name, arguments: args });
  assert.equal((await call("inspect", { input: "new.pathshift" })).isError, false);
  const result = await call("preview", { input, output: "sheet.png" });
  assert.equal(result.content[1]?.type, "image", JSON.stringify(result.content[0]));
  assert.equal((await call("preview", { input, output: "sheet.png" })).isError, true);
  await symlink(examples, join(root, "other"));
  assert.equal((await call("inspect", { input: "other/heart.pathshift" })).isError, true);
  assert.equal(
    (await call("export", { input, output: "../out.kt", format: "compose" })).isError,
    true,
  );
  assert.equal(
    (await call("export", { input, output: "out.kt", format: "compose" })).isError,
    false,
  );
});
