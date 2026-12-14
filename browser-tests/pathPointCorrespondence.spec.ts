import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";

async function exportedDocument(page: Page) {
  await page.getByRole("button", { name: "Export", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("radio", { name: "Project", exact: false }).click();
  const download = page.waitForEvent("download");
  await dialog.getByRole("button", { name: "Export", exact: true }).click();
  const file = await download;
  await expect(dialog).not.toBeVisible();
  return JSON.parse(await readFile((await file.path())!, "utf8")).document;
}

test.beforeEach(async ({ page }, info) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Dismiss onboarding", exact: true }).click();
  if (info.project.name === "phone")
    await page.getByRole("button", { name: "Layers", exact: true }).click();
  await page.getByRole("button", { name: "Upper", exact: true }).first().click();
  if (info.project.name === "phone")
    await page.getByRole("button", { name: "Design", exact: true }).click();
  await page.getByRole("button", { name: "Focus path points" }).click();
  await page
    .getByRole("button", { name: /^Make edge .* curved$/ })
    .first()
    .click();
});

test("hover connects points, curve controls and edges in both directions without authoring", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "desktop", "Hover is a mouse interaction.");
  const original = await exportedDocument(page);
  const canvas = page.locator("#editor-canvas");
  const label = canvas.locator("[data-path-point-label]");
  const point1 = page.getByRole("button", { name: "Select point 1", exact: true });
  await point1.hover();
  await expect(label).toHaveText("Point 1");
  await expect(canvas.locator('[data-path-address="0:0:0"]')).toHaveAttribute(
    "data-highlighted",
    "true",
  );
  await expect(point1).toHaveAttribute("aria-pressed", "false");
  await point1.click();
  await page.getByRole("button", { name: "Select point 1 outgoing", exact: true }).hover();
  await expect(label).toHaveText("Point 1 · outgoing");
  await expect(canvas.locator('[data-path-address="0:1:0"]')).toHaveAttribute(
    "data-highlighted",
    "true",
  );

  await canvas.locator('[data-path-address="0:1:1"]').hover();
  await expect(label).toHaveText("Point 2 · incoming");
  const incoming = page.getByRole("button", { name: "Select point 2 incoming", exact: true });
  await expect(incoming).toBeVisible();
  await expect(incoming.locator("..")).toHaveAttribute("data-hovered", "true");
  await expect(page.locator('[data-path-point="0:2"]')).toHaveAttribute("data-hovered", "true");
  await expect(page.getByRole("button", { name: "Select point 2", exact: true })).toHaveAttribute(
    "aria-pressed",
    "false",
  );

  // A vertical SVG path has a zero-width box despite its touchable stroke.
  const edgeMidpoint = await canvas.locator('[data-path-edge="0:1"]').evaluate((element) => {
    const path = element as SVGPathElement;
    const point = path.getPointAtLength(path.getTotalLength() / 2);
    const screen = point.matrixTransform(path.getScreenCTM()!);
    return { x: screen.x, y: screen.y };
  });
  await page.mouse.move(edgeMidpoint.x, edgeMidpoint.y);
  await expect(label).toHaveText("Points 1 → 2");
  await expect(canvas.locator('[data-path-address="0:0:0"]')).toHaveAttribute(
    "data-highlighted",
    "true",
  );
  await expect(canvas.locator('[data-path-address="0:1:2"]')).toHaveAttribute(
    "data-highlighted",
    "true",
  );
  await expect(canvas.locator('[data-path-edge="0:1"]')).toHaveAttribute("stroke-width", "12");
  await page.mouse.move(edgeMidpoint.x + 4, edgeMidpoint.y);
  await expect(label).toHaveText("Points 1 → 2");
  await page.mouse.move(5, 5);
  await expect(page.locator('[data-path-point="0:2"]')).not.toHaveAttribute("data-hovered", "true");
  expect(await exportedDocument(page)).toEqual(original);
});

test("point selection reveals curve controls on touch and keyboard", async ({ page }, info) => {
  const point1 = page.getByRole("button", { name: "Select point 1", exact: true });
  const point2 = page.getByRole("button", { name: "Select point 2", exact: true });
  if (info.project.name === "phone") await point1.tap();
  else {
    await point1.focus();
    await expect(page.locator("[data-path-point-label]")).toHaveText("Point 1");
    await expect(point1).toHaveAttribute("aria-pressed", "false");
    await point1.press("Enter");
  }
  await expect(point1).toHaveAttribute("aria-pressed", "true");
  await expect(
    page.getByRole("textbox", { name: "Point 1 outgoing X", exact: true }),
  ).toBeVisible();
  if (info.project.name === "phone") await point2.tap();
  else await point2.press("Enter");
  await expect(point2).toHaveAttribute("aria-pressed", "true");
  await expect(
    page.getByRole("textbox", { name: "Point 2 incoming X", exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Point 1 outgoing X", exact: true })).toHaveCount(
    0,
  );
  await page.screenshot({ path: `/tmp/pathshift-point-ui-${info.project.name}.png` });
});

test("dragging a coordinate previews the axis and undoes as one edit", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "Mouse drag");
  const x = page.getByRole("textbox", { name: "Point 1 X", exact: true });
  const start = Number(await x.inputValue());
  const box = (await x.boundingBox())!;
  const cx = box.x + box.width / 2,
    cy = box.y + box.height / 2;
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.mouse.move(cx - 42, cy, { steps: 10 });
  await expect(x).toHaveValue(String(start - 4.2));
  await expect(page.locator("[data-scrub-guide]")).toBeVisible();
  await expect(page.locator("[data-path-point-label]")).toContainText("Point 1 · X");
  await page.mouse.up();
  await expect(page.locator("[data-scrub-guide]")).toHaveCount(0);
  await page.locator("#editor-canvas").focus();
  await page.keyboard.press("ControlOrMeta+z");
  await expect(x).toHaveValue(String(start));
});

test("a tap or click still edits the exact coordinate", async ({ page }, info) => {
  const y = page.getByRole("textbox", { name: "Point 1 Y", exact: true });
  if (info.project.name === "phone") await y.tap();
  else await y.click();
  await expect(y).toBeFocused();
  await y.fill("6.25");
  await y.press("Enter");
  await expect(y).toHaveValue("6.25");
  await y.focus();
  await y.fill("9");
  await y.press("Escape");
  await expect(y).toHaveValue("6.25");
  await expect(y).not.toBeFocused();
  await y.fill("7,5");
  await y.press("ArrowUp");
  await expect(y).toHaveValue("8.5");
});

test("SVG commands link the illustrated segment to its editable handles", async ({
  page,
}, info) => {
  await page.getByRole("tab", { name: "SVG commands" }).click();
  const curve = page.locator('[data-svg-command="0:1"]');
  const command = curve.getByRole("button", { name: /Command 2, cubic curve to/ });
  if (info.project.name === "desktop") {
    await command.hover();
    await expect(page.locator("[data-path-point-label]")).toHaveText("Points 1 → 2");
    await expect(page.locator("[data-curve-guide]")).toHaveCount(2);
  }
  await command.click();
  const before = await curve.locator("code").innerText();
  const thumbnail = curve.locator("svg path");
  const previous = await thumbnail.getAttribute("d");
  const field = curve.getByRole("textbox", { name: "Command 2 outgoing X" });
  await field.fill("11.5");
  await field.press("Enter");
  await expect(curve.locator("code")).toContainText("11.5");
  await expect(thumbnail).not.toHaveAttribute("d", previous!);
  if (info.project.name === "desktop") {
    await page.locator('#editor-canvas [data-path-address="0:1:1"]').hover();
    await expect(curve).toHaveAttribute("data-hovered", "true");
  }
  await page.getByRole("tab", { name: "Points", exact: true }).click();
  await page.getByRole("button", { name: "Select point 1", exact: true }).click();
  await expect(page.getByRole("textbox", { name: "Point 1 outgoing X" })).toHaveValue("11.5");
  if (info.project.name === "desktop") {
    await page.locator("#editor-canvas").focus();
    await page.keyboard.press("ControlOrMeta+z");
    await page.getByRole("tab", { name: "SVG commands" }).click();
    await expect(curve.locator("code")).toHaveText(before);
  }
});
