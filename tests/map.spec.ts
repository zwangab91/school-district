import { test, expect } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.route(/^https:\/\//, (r) => r.abort());
});

test("the first map skips off-screen rentals and a hidden phone grid defers its photos", async ({
  page,
}) => {
  // The first layout can be reconciled before paint. Checking only the
  // final number of cards would miss hundreds of short-lived elements.
  await page.addInitScript(() => {
    new MutationObserver((changes) => {
      for (const { removedNodes } of changes)
        for (const node of removedNodes) {
          if (node instanceof Element && node.matches(".home-card"))
            performance.mark("discarded-rental");
        }
    }).observe(document, { childList: true, subtree: true });
  });
  const photos = new Set<string>();
  page.on("request", (r) => {
    if (r.resourceType() === "image" && r.url().startsWith("https://"))
      photos.add(r.url());
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.locator(".map-label").first()).toBeVisible();
  await expect(
    page.locator(".mobile-preview .photo-unavailable"),
  ).toBeVisible();
  expect(photos.size).toBe(1);
  expect(
    await page.evaluate(
      () => performance.getEntriesByName("discarded-rental").length,
    ),
  ).toBe(0);
  await page.getByRole("button", { name: /List \(/ }).click();
  await expect(page.locator(".grid")).toBeVisible();
  await expect.poll(() => photos.size).toBeGreaterThan(1);
});

test("in-view home counts match pins without covering map or list controls", async ({
  page,
}) => {
  test.setTimeout(60000);
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error" && message.text().includes("TypeError"))
      errors.push(message.text());
  });
  for (const [width, height] of [
    [1440, 900],
    [1280, 740],
    [390, 844],
    [320, 568],
    [844, 390],
  ]) {
    await page.setViewportSize({ width, height });
    await page.goto("/");
    await expect(page.locator(".map-label").first()).toBeVisible();
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    const count = await page.locator(".home-card").count();
    expect(count).toBeGreaterThan(0);
    await expect
      .poll(() =>
        page
          .locator(".price-pin")
          .evaluateAll((pins) =>
            pins.reduce((n, p) => n + Number(p.getAttribute("data-count")), 0),
          ),
      )
      .toBe(count);
    await expect
      .poll(() =>
        page.locator(".price-pin").evaluateAll((pins) =>
          pins
            .filter((p) => {
              const r = p.getBoundingClientRect();
              return !p.contains(
                document.elementFromPoint(
                  r.left + r.width / 2,
                  r.top + r.height / 2,
                ),
              );
            })
            .map((p) => p.textContent),
        ),
      )
      .toEqual([]);
  }
  expect(errors).toEqual([]);
});

test("fitted outlines stay linked to the grade layers on the property map", async ({
  page,
}) => {
  await page.goto("/?home=west");
  await page.getByRole("button", { name: "Fit districts" }).click();
  const labels = page.locator(".map-label.overview");
  await expect(labels).toHaveCount(2);
  await expect(
    labels.filter({ hasText: "Moreland" }).locator("small"),
  ).toHaveText("K–8");
  await expect(
    labels.filter({ hasText: /Campbell.*High/ }).locator("small"),
  ).toHaveText("9–12");
  const toggles = page.locator(".level-toggle");
  await toggles.nth(2).click();
  await expect(labels).toHaveCount(1);
  await expect(labels).toContainText("Moreland");
  await toggles.nth(0).click();
  await expect(labels).toHaveCount(1);
  await expect(page.locator(".property-pin")).toBeInViewport();
  await page.getByRole("button", { name: "Home", exact: true }).click();
  await expect(labels).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Fit districts" }),
  ).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await page
    .getByRole("button", { name: "Show district boundaries on map" })
    .click();
  await expect(labels).toHaveCount(1);
  await toggles.nth(2).click();
  await expect(labels).toHaveCount(2);
  await expect(page.locator(".property-pin")).toBeInViewport();
});

test("district results follow shape intersections, grade changes and keyboard highlights", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "For rent", exact: true }).click();
  await page.getByRole("button", { name: /Districts only/ }).click();
  const rows = page.locator(".district-option");
  await expect(rows.filter({ hasText: "Moreland" })).toBeVisible();
  await expect(rows.filter({ hasText: "East Side Union High" })).toHaveCount(0);
  const high = page.locator('.map-label[data-district="4369401"]');
  await high.focus();
  await expect(
    page.locator('.district-option[data-district="4369401"]'),
  ).toHaveClass(/hovered/);
  await rows.filter({ hasText: "Moreland" }).focus();
  await expect(high).toHaveClass(/dim/);
  await page.locator(".level-toggle").nth(2).click();
  await expect(rows.filter({ hasText: "Campbell Union High" })).toHaveCount(0);
  await expect(rows.filter({ hasText: "Moreland" })).toBeVisible();
});
