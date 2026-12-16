import { chromium, expect } from "@playwright/test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { join } from "node:path";
const browser = await chromium.launch();
const client = new Client({ name: "live-test", version: "1" });
try {
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: [
        join(import.meta.dirname, "dist/main.js"),
        "mcp",
        "--root",
        join(import.meta.dirname, "../public/examples"),
      ],
    }),
  );
  async function call(name, args = {}) {
    const result = await client.callTool({ name: "pathshift_" + name, arguments: args });
    return JSON.parse(result.content[0].text);
  }
  const page = await browser.newPage({
    baseURL: process.env.PATHSHIFT_PREVIEW_URL ?? "http://127.0.0.1:3077",
  });
  page.setDefaultTimeout(6000);
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Dismiss onboarding" }).click();
  await page
    .locator('input[type="file"]')
    .setInputFiles(join(import.meta.dirname, "../public/examples/heart.pathshift"));
  await expect(page.getByText(/^Opened /).first()).toBeVisible();
  await page.getByRole("button", { name: "Main menu" }).click();
  await page.getByRole("menuitem", { name: "Agent tools" }).click();
  const { code } = await call("pair");
  await page.getByLabel("Local MCP pairing code").fill(code);
  await page.getByRole("button", { name: "Connect", exact: true }).click();
  await expect(page.getByText("Local agent connected")).toBeVisible();
  await page.keyboard.press("Escape");
  const initial = (await call("live_inspect")).result;
  const owner = initial.owners.find((o) => o.layers.length);
  expect(owner.animation.duration).toBe(400);
  expect(owner.animation.blocks[0].propertyName).toBe("pathData");
  const edit = {
    expectedRevision: initial.revision,
    commands: [
      { type: "renameLayer", ownerId: owner.id, layerId: owner.layers[0].id, name: "Live test" },
    ],
  };
  const changed = await call("live_apply", edit);
  expect(changed.result.changed).toBe(true);
  expect((await call("live_apply", edit)).error.code).toBe("REVISION_CONFLICT");
  expect((await call("live_undo", { expectedRevision: changed.result.revision })).ok).toBe(true);
  expect((await call("live_inspect")).result.document).toEqual(initial.document);
  await page.getByRole("button", { name: /Agent connected/ }).click();
  await page.getByRole("button", { name: "Disconnect", exact: true }).click();
  await expect(page.getByLabel("Local MCP pairing code")).toBeVisible();
  await page.goto("/docs/agents");
  await page.getByLabel("Pathshift checkout").fill("/tmp/checkout");
  await page.getByLabel("Artwork directory").fill("/tmp/icons");
  await expect(page.getByText("Install in VS Code")).toBeVisible();
  console.log("Browser pairing, revision conflict, undo, disconnect and MCP setup passed");
} finally {
  await client.close();
  await browser.close();
}
