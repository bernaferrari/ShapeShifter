import { expect, test, type Page } from "@playwright/test";
import { writeFile } from "node:fs/promises";

/** Rasterize the actual canvas artwork without the editor's grid and selection handles. */
async function captureArtwork(page: Page) {
  const encoded = await page
    .locator("#editor-canvas [data-frame-background]")
    .last()
    .evaluate(async (paper) => {
      const artwork = paper
        .parentElement!.querySelector("g[clip-path]")!
        .cloneNode(true) as SVGGElement;
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.setAttribute("viewBox", "0 0 24 24");
      svg.setAttribute("width", "240");
      svg.setAttribute("height", "240");
      svg.append(paper.parentElement!.querySelector("clipPath")!.cloneNode(true), artwork);
      const image = new Image();
      image.src =
        "data:image/svg+xml;charset=utf-8," +
        encodeURIComponent(new XMLSerializer().serializeToString(svg));
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 240;
      canvas.getContext("2d")!.drawImage(image, 0, 0);
      return canvas.toDataURL().split(",")[1]!;
    });
  return Buffer.from(encoded, "base64");
}

test("animate an imported SVG, edit its timing in Design and export it for Android", async ({
  page,
}, info) => {
  await page.goto("/");
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Import SVG", exact: true }).click();
  await (
    await chooser
  ).setFiles({
    name: "signal.svg",
    mimeType: "image/svg+xml",
    buffer: Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="10 20 24 24"><path id="Signal" fill="#d83272" d="M12 26h6l2 4-2 4h-6Z"/></svg>',
    ),
  });
  const guide = page.getByRole("region", { name: "Animate your SVG" });
  await expect(guide.getByRole("status")).toContainText("Animate Position");
  await expect(page.getByRole("region", { name: "Getting started" })).toHaveCount(0);
  await page.getByRole("button", { name: "Animate layer" }).click();
  await page.getByRole("menuitem", { name: "Animate Position", exact: true }).click();
  const time = page.getByRole("textbox", { name: "Current time in milliseconds" });
  if (info.project.name === "phone") {
    const sheet = page.getByRole("region", { name: "Design", exact: true });
    await expect(sheet.getByRole("slider", { name: "Scrub animation" })).toBeVisible();
  }
  const seek = async (ms: number) => {
    await time.fill(String(ms));
    await time.press("Enter");
    await expect(time).toHaveValue(String(ms));
  };
  const x = page.getByRole("textbox", { name: "X", exact: true });
  const originalX = Number(await x.inputValue());
  await guide.getByRole("button", { name: "Go to 1000 ms" }).click();
  await expect(time).toHaveValue("1000");
  await expect(guide.getByRole("status")).toContainText("Change X or Y");
  // Set the endpoint, then add a midpoint hold long enough to absorb device refresh jitter.
  for (const [ms, dx] of [
    [1000, 10],
    [300, 5],
    [700, 5],
  ] as const) {
    await seek(ms);
    await x.click();
    await x.fill(String(originalX + dx));
    await expect(x).toHaveValue(String(originalX + dx));
    await x.press("Enter");
    await expect(x).toHaveValue(String(originalX + dx));
  }
  await guide.getByRole("button", { name: "Preview motion" }).click();
  await expect(guide.getByRole("status")).toContainText("Use Export");
  await guide.getByRole("button", { name: "Dismiss SVG guide" }).click();
  await expect(guide).toHaveCount(0);
  const frames = [];
  for (const ms of [0, 500, 1000]) {
    await seek(ms);
    const frame = await captureArtwork(page);
    frames.push(frame.toString("base64"));
    await writeFile(info.outputPath(`preview-${ms}.png`), frame);
  }
  expect(new Set(frames).size).toBe(3);
  await page.getByRole("button", { name: "Export", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("radio", { name: "Animated Vector" }).click();
  const download = page.waitForEvent("download");
  await dialog.getByRole("button", { name: "Export", exact: true }).click();
  await (await download).saveAs(info.outputPath("signal.zip"));
});
