import { expect, type Locator } from "@playwright/test";

/** The opening sheet translates up inside a clipping container. A visible
 * handle is still moving until the sheet sits flush against the tab bar. */
export async function waitForOpenPanel(panel: Locator) {
  await expect(panel).toBeVisible();
  await expect
    .poll(() =>
      panel.evaluate((element) =>
        Math.abs(
          element.getBoundingClientRect().bottom -
            element.parentElement!.getBoundingClientRect().bottom,
        ),
      ),
    )
    .toBeLessThan(0.1);
}
