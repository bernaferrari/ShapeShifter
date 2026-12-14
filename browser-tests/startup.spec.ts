import { test, expect } from "@playwright/test";

for (const landscape of [false, true]) {
  test(`mobile first paint shows the canvas and panel tabs without desktop sidebars (${landscape ? "landscape" : "portrait"})`, async ({
    page,
  }, info) => {
    test.skip(info.project.name !== "phone", "Touch viewport startup.");
    await page.setViewportSize(
      landscape ? { width: 844, height: 390 } : { width: 390, height: 844 },
    );
    await page.route("**/_next/static/**/*.js", (route) => route.abort());
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await page.screenshot();
    await expect(page.getByRole("navigation", { name: "Panels" })).toBeVisible();
    await expect(page.getByRole("complementary", { name: "Properties" })).toBeHidden();
    for (const sidebar of await page.locator("aside").all()) await expect(sidebar).toBeHidden();
    const canvas = (await page.locator("#editor-canvas").boundingBox())!;
    expect(canvas.x).toBeCloseTo(0, 1);
    expect(canvas.width).toBeCloseTo(page.viewportSize()!.width, 1);
    expect(canvas.height).toBeGreaterThan(page.viewportSize()!.height * 0.65);
  });
}

for (const [preference, system, expected] of [
  [null, "light", "dark"],
  ["dark", "light", "dark"],
  ["light", "dark", "light"],
  ["system", "dark", "dark"],
  ["system", "light", "light"],
] as const) {
  test(`first paint uses ${expected} for preference ${preference} and system ${system}`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: system });
    await page.addInitScript((value) => {
      if (value === null) localStorage.removeItem("theme");
      else localStorage.setItem("theme", value);
    }, preference);
    // The theme must work before the application's JavaScript can hydrate.
    await page.route("**/_next/static/**/*.js", (route) => route.abort());
    await page.goto("/", { waitUntil: "domcontentloaded" });
    expect(await page.locator("html").evaluate((html) => html.classList.contains("dark"))).toBe(
      expected === "dark",
    );
    expect(await page.locator("html").evaluate((html) => html.style.colorScheme)).toBe(expected);
    // WebKit defers style resolution for a page whose application scripts were
    // blocked until it renders. Capture that render before sampling its colors.
    await page.screenshot();
    await expect
      .poll(() =>
        page.locator("body").evaluate((body, dark) => {
          const canvas = document.createElement("canvas");
          canvas.width = canvas.height = 1;
          const context = canvas.getContext("2d")!;
          context.fillStyle = getComputedStyle(body).backgroundColor;
          context.fillRect(0, 0, 1, 1);
          const [r, g, b, alpha] = context.getImageData(0, 0, 1, 1).data;
          return (
            alpha === 255 && [r, g, b].every((channel) => (dark ? channel < 80 : channel > 240))
          );
        }, expected === "dark"),
      )
      .toBe(true);
  });
}

test("hydration keeps the saved light theme without switching through dark", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.addInitScript(() => {
    localStorage.setItem("theme", "light");
    const frames: boolean[] = [];
    (window as typeof window & { themeFrames: boolean[] }).themeFrames = frames;
    const frame = () => {
      if (document.body) frames.push(document.documentElement.classList.contains("dark"));
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  });
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Make an icon move", exact: true })).toBeVisible();
  const frames = await page.evaluate(async () => {
    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
    );
    return (window as typeof window & { themeFrames: boolean[] }).themeFrames;
  });
  expect(frames.length).toBeGreaterThan(0);
  expect(frames.every((dark) => !dark)).toBe(true);
});

test("system theme follows appearance changes after hydration", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.addInitScript(() => localStorage.setItem("theme", "system"));
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Make an icon move", exact: true })).toBeVisible();
  await expect(page.locator("html")).not.toHaveClass(/dark/);
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.emulateMedia({ colorScheme: "light" });
  await expect(page.locator("html")).not.toHaveClass(/dark/);
});

test("the first visible artwork belongs to the restored project and has measured handles", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Dismiss onboarding" }).click();
  const title = page.getByRole("textbox", { name: "Artboard name", exact: true });
  await title.fill("Restored artwork");
  await title.press("Enter");
  await expect(
    page.getByRole("button", { name: "Saved locally", exact: true, includeHidden: true }),
  ).toBeAttached();
  await page.addInitScript(() => {
    const sample = () => {
      const handle = document.querySelector("[data-frame-resize-handle] + rect");
      if (
        handle &&
        getComputedStyle(handle).visibility === "visible" &&
        handle.getBoundingClientRect().width > 16
      )
        document.documentElement.dataset.oversizedHandle = "true";
      requestAnimationFrame(sample);
    };
    requestAnimationFrame(sample);
  });
  const scripts = "**/_next/static/**/*.js";
  await page.route(scripts, (route) => route.abort());
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.screenshot();
  await expect(page.locator("[data-frame-background]").first()).toBeHidden();
  await expect(title).toBeHidden();

  await page.unroute(scripts);
  await page.reload();
  await expect(title).toHaveValue("Restored artwork");
  await expect(page.locator("[data-frame-background]").first()).toBeVisible();
  await expect(page.locator("html")).not.toHaveAttribute("data-oversized-handle", "true");
});

test("starter handles use screen pixels before the first SVG resize notification", async ({
  page,
}) => {
  // A delayed first observer callback must not turn SVG units into CSS pixels.
  await page.addInitScript(() => {
    window.ResizeObserver = class extends ResizeObserver {
      override observe(target: Element, options?: ResizeObserverOptions) {
        if (!(target instanceof SVGSVGElement)) super.observe(target, options);
      }
    };
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Dismiss onboarding" }).click();
  const handle = page.locator("[data-frame-resize-handle='nw'] + rect");
  await expect(handle).toBeVisible();
  // Playwright's SVG boundingBox includes the 1.25px outline. Measure the rect itself.
  const width = await handle.evaluate((rect) => rect.getBoundingClientRect().width);
  expect(width).toBeCloseTo(6, 1);
});
