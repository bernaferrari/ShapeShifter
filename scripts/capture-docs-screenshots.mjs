import { chromium, expect } from "@playwright/test";
import { fileURLToPath } from "node:url";

// Capture all README screenshots and the share-card editor through the app's own controls.
// Run against a production build (`pnpm build && pnpm start --port 3077`) so no dev overlay shows.
const url = process.env.PATHSHIFT_PREVIEW_URL || "http://localhost:3077";
const output = (name) => fileURLToPath(new URL(`../docs/${name}`, import.meta.url));

/** The starter play icon in brand blue, fit to its frame, with Upper selected. */
async function prepare(page) {
  await page.goto(url);
  await page.getByRole("button", { name: "Dismiss onboarding", exact: true }).click();
  for (const layer of ["Upper", "Lower"]) {
    await page.getByRole("button", { name: layer, exact: true }).first().click();
    const fill = page.getByRole("textbox", { name: "Color hex value", exact: true }).first();
    await fill.fill("1496FF");
    await fill.press("Enter");
  }
  await page.getByRole("button", { name: "Upper", exact: true }).first().click();
  await page.getByRole("button", { name: "Zoom options", exact: true }).click();
  await page.getByRole("menuitem", { name: "Fit frame", exact: false }).click();
  await page
    .getByRole("menuitem", { name: "Fit frame", exact: false })
    .waitFor({ state: "hidden" });
}

async function settle(page) {
  await expect(page.getByRole("button", { name: "Saved locally", exact: true })).toBeVisible();
  await page.evaluate(
    () => document.activeElement instanceof HTMLElement && document.activeElement.blur(),
  );
  await page.mouse.move(0, 0);
}

const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL });
try {
  const options = { deviceScaleFactor: 2, colorScheme: "dark", reducedMotion: "reduce" };

  // README: the whole workspace mid-morph, so the timeline and inspector tell the story.
  const readme = await browser.newPage({ ...options, viewport: { width: 1440, height: 940 } });
  await prepare(readme);
  const time = readme.getByRole("textbox", { name: "Current time in milliseconds" });
  await time.fill("160");
  await time.press("Enter");
  await settle(readme);
  await readme.screenshot({ path: output("pathshift-editor.jpg"), type: "jpeg", quality: 92 });

  // Share card: a wide crop with the vector points of the play icon in edit mode.
  const social = await browser.newPage({ ...options, viewport: { width: 1260, height: 522 } });
  await prepare(social);
  await social.locator("#editor-canvas").focus();
  await social.keyboard.press("a");
  await settle(social);
  await social.screenshot({
    path: output("pathshift-social-editor.jpg"),
    type: "jpeg",
    quality: 96,
  });
  // Graph editor and next pose.
  const graph = await browser.newPage({
    viewport: { width: 1190, height: 820 },
    deviceScaleFactor: 2,
    colorScheme: "dark",
    reducedMotion: "reduce",
  });
  graph.setDefaultTimeout(4000);
  await graph.goto(url);
  const click = async (name, role = "button") =>
    graph.getByRole(role, { name, exact: true }).first().click();
  const fill = async (name, v) => {
    const el = graph.getByRole("textbox", { name, exact: true }).first();
    await el.fill(v);
    await el.press("Enter");
  };
  await click("Make an icon move");
  await click("Close animation exercise");
  await click("Animate Position");
  const t = "Current time in milliseconds";
  await fill(t, "1000");
  await fill("X", "17");
  await fill(t, "150");
  const close = graph.getByRole("button", { name: "Close keyframe editor" });
  if (await close.isVisible()) await close.click();
  await click("Timeline options");
  await click("Show next keyframe", "menuitemcheckbox");
  await graph.keyboard.press("Escape");
  await click("Select X track for Moving icon");
  await click("Graph editor");
  await graph.mouse.move(0, 0);
  await graph.waitForTimeout(800);
  await graph.screenshot({ path: output("pathshift-motion.png") });
  const button = (page, name) => page.getByRole("button", { name, exact: true }).first();
  // Three successive poses on mobile.
  const phone = await browser.newPage({
    viewport: { width: 390, height: 790 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    colorScheme: "dark",
    reducedMotion: "reduce",
  });
  phone.setDefaultTimeout(3500);
  await phone.goto(url);
  await button(phone, "Dismiss onboarding").tap();
  const nav = phone.getByRole("navigation", { name: "Panels" });

  await button(nav, "Layers").tap();
  await button(phone, "Shape").tap();
  await button(nav, "Design").tap();
  await phone.waitForTimeout(450);
  const mobileColor = phone.getByLabel(/hex value/i).first();
  await mobileColor.fill("2563EB");
  await mobileColor.press("Enter");
  for (const panel of ["Layers", "Design", "Motion"]) {
    await button(nav, panel).tap();
    await phone.waitForTimeout(500);
    if (panel !== "Layers") {
      const time = phone.getByRole("textbox", { name: "Current time in milliseconds" }).first();
      if (await time.isVisible()) {
        await time.fill(panel === "Design" ? "290" : "1000");
        await time.press("Enter");
        await time.evaluate((el) => el.blur());
      }
    }
    await phone.waitForTimeout(450);
    await phone.screenshot({ path: output("pathshift-mobile-" + panel.toLowerCase() + ".png") });
  }

  // Show the live displacement guide during a numeric drag.
  const heart = await browser.newPage({ ...options, viewport: { width: 1230, height: 850 } });
  await heart.goto(url);
  await button(heart, "Dismiss onboarding").click();
  await button(heart, "Shape").click();
  const fillColor = heart.getByLabel(/hex value/i).first();
  await fillColor.fill("2563EB");
  await fillColor.press("Enter");
  await heart.locator("#editor-canvas").focus();
  await heart.keyboard.press("a");
  await button(heart, "Open SVG commands").click();
  await heart.getByRole("button", { name: /Command 1, move to/ }).click();
  await settle(heart);
  await heart.waitForTimeout(450);
  const field = heart.getByRole("textbox", { name: "Command 1 start Y", exact: true });
  const rect = await field.boundingBox();
  await heart.mouse.move(rect.x + 12, rect.y + rect.height / 2);
  await heart.mouse.down();
  await heart.mouse.move(rect.x + 52, rect.y + rect.height / 2, { steps: 16 });
  await expect(field).toHaveValue("11");
  await heart.screenshot({
    path: output("pathshift-svg.png"),
    clip: { x: 340, y: 48, width: 890, height: 510 },
  });
  await heart.mouse.up();
  await heart.locator("#editor-canvas").focus();
  await heart.keyboard.press("ControlOrMeta+z");
  await button(heart, "Exit focus (Esc)").click();
  await button(heart, "Export").click();
  const dialog = heart.getByRole("dialog");
  await dialog.getByRole("radio", { name: /Jetpack Compose/ }).click();
  await expect(dialog.getByText("HeartIcon.kt")).toBeVisible();
  await heart.mouse.move(0, 0);
  await heart.waitForTimeout(400);
  const box = await dialog.boundingBox();
  await heart.screenshot({
    path: output("pathshift-export.png"),
    clip: { x: box.x - 24, y: box.y - 24, width: box.width + 48, height: box.height + 48 },
  });
} finally {
  await browser.close();
}
