import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";
const dir = process.argv[2] || "/tmp/pathfilm/shots";
mkdirSync(dir, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({
  viewport: { width: 1440, height: 900 },
  deviceScaleFactor: 1.5,
});
await page.goto(process.env.PROMO_URL || "http://127.0.0.1:4198");
await page.getByLabel("Dismiss onboarding").first().click();
await page.getByRole("button", { name: "Shape", exact: true }).first().click();
const color = page.getByLabel(/hex value/i).first();
await color.fill("2563EB");
await color.press("Enter");
await page.locator("#editor-canvas").focus();
await page.keyboard.press("a");
await page.mouse.move(0, 0);
await page.waitForTimeout(800);
const shot = (name) =>
  page.screenshot({ path: dir + "/" + name + ".png", animations: "disabled", caret: "hide" });
await page.getByRole("button", { name: "Open SVG commands" }).click();
await page.getByRole("button", { name: /Command 1, move to/ }).click();
const yField = page.getByRole("textbox", { name: "Command 1 start Y", exact: true });
const field = await yField.boundingBox();
const sx = field.x + 12,
  sy = field.y + field.height / 2;

await page.mouse.move(sx, sy);
await page.waitForTimeout(450);
await shot("panel0");
await page.mouse.down();
for (let i = 1; i <= 40; i++) {
  await page.mouse.move(sx + i, sy);
  await page.evaluate(
    () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))),
  );
  await shot("panel" + i);
}
if ((await yField.inputValue()) !== "11") throw new Error("Coordinate drag failed");
await page.mouse.up();
await page.locator("#editor-canvas").focus();
await page.keyboard.press("ControlOrMeta+z");
await page.waitForTimeout(200);
if ((await yField.inputValue()) !== "7") throw new Error("Undo failed");
await page.getByRole("button", { name: "Exit focus (Esc)" }).click();
const time = page.getByRole("textbox", { name: "Current time in milliseconds" });
for (let i = 0; i <= 120; i++) {
  await time.fill(String(Math.round((1000 * i) / 120)));
  await time.press("Enter");
  await time.evaluate((el) => el.blur());
  await page.evaluate(
    () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))),
  );
  await shot(i);
}
await page.getByRole("button", { name: "Export", exact: true }).click();
const dialog = page.getByRole("dialog");
await dialog
  .getByRole("radio", { name: /Animated Vector/i })
  .first()
  .click();
await page.mouse.move(0, 0);
await page.waitForTimeout(700);
await shot("export");
await dialog.getByRole("radio", { name: /Lottie/ }).click();
await page.mouse.move(0, 0);
await page.waitForTimeout(500);
await shot("lottie");
await browser.close();
