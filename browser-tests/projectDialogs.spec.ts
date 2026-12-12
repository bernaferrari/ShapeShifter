import { test, expect, type Page } from "@playwright/test";

async function openFileDialog(page: Page, name: string) {
  await page.getByRole("button", { name: "Main menu" }).click();
  await page.getByRole("menuitem", { name: "File", exact: true }).click();
  await page.getByRole("menuitem", { name: name + "…" }).click();
  const dialog = page.getByRole("dialog", { name });
  await expect(dialog).toBeVisible();
  return dialog;
}

test("new project preserves invalid dimensions and keeps presets accessible on short screens", async ({
  page,
}, info) => {
  await page.goto("/");
  const dialog = await openFileDialog(page, "New project");
  const create = dialog.getByRole("button", { name: "Create", exact: true });
  const width = dialog.getByRole("textbox", { name: "Width" });
  const name = dialog.getByRole("textbox", { name: "Artboard name" });
  const icon = dialog.getByRole("radio", { name: /^Icon / });
  await expect(icon).toBeChecked();
  if (info.project.name === "desktop") {
    await icon.press("ArrowRight");
    await expect(dialog.getByRole("radio", { name: /Large icon/ })).toBeChecked();
    await expect(width).toHaveValue("48");
  } else {
    await page.setViewportSize({ width: 320, height: 568 });
    await expect(icon).toBeInViewport();
    await expect(create).toBeInViewport();
    await dialog.getByRole("radio", { name: /Starter icons/ }).tap();
    await expect(dialog.getByText("Artboards", { exact: true })).toBeVisible();
    await page.setViewportSize({ width: 640, height: 320 });
    await icon.tap();
    await expect(icon).toBeInViewport();
    await expect(create).toBeInViewport();
  }
  await name.fill("  ");
  await expect(name).toHaveAccessibleDescription("Enter an artboard name.");
  await expect(create).toBeDisabled();
  await name.fill("Signal");
  await width.fill("24.5");
  await expect(width).toHaveValue("24.5");
  await expect(width).toHaveAccessibleDescription(/Use whole sizes/);
  await expect(create).toBeDisabled();
  await width.fill("36");
  await expect(dialog.getByRole("radio", { name: /Custom/ })).toBeChecked();
  const height = dialog.getByRole("textbox", { name: "Height" });
  const originalHeight = await height.inputValue();
  await dialog.getByRole("button", { name: "Swap width and height" }).click();
  await expect(width).toHaveValue(originalHeight);
  await expect(height).toHaveValue("36");
  await create.click();
  await expect(
    page.getByRole("button", { name: "Select frame Signal", exact: true }),
  ).toBeVisible();
});

test("version history keeps damaged saves downloadable without rendering untrusted metadata", async ({
  page,
}) => {
  await page.goto("/");
  await expect(
    page.getByRole("button", { name: "Saved locally", includeHidden: true }),
  ).toHaveCount(1);
  await page.evaluate(async () => {
    await new Promise<void>((resolve, reject) => {
      const request = indexedDB.open("pathshift", 1);
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result;
        const tx = db.transaction("autosave", "readwrite");
        tx.objectStore("autosave").put(
          [
            { savedAt: Date.now(), payload: { document: { name: { invalid: true } } } },
            { savedAt: Date.now() - 5000, payload: "broken JSON" },
          ],
          "recovery-history",
        );
        tx.oncomplete = () => {
          db.close();
          resolve();
        };
        tx.onabort = () => reject(tx.error);
      };
    });
  });
  const dialog = await openFileDialog(page, "Version history");
  await expect(
    dialog.getByRole("option", { name: /Pathshift project.*0 artboards/ }),
  ).toBeVisible();
  const broken = dialog.getByRole("option", { name: /Unreadable project/ });
  await broken.click();
  const result = page.waitForEvent("download");
  await dialog.getByRole("button", { name: "Download copy" }).click();
  expect((await result).suggestedFilename()).toMatch(/^recovery-\d+\.pathshift$/);
});
