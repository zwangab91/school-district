import { test, expect } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.route(/^https:\/\//, (r) => r.abort());
  page.on("pageerror", (e) => {
    throw e;
  });
});

test("switch official map sources while preserving the selected property and grade filters", async ({
  page,
}) => {
  await page.goto("/?home=west");
  const select = page.locator(".layer-name");
  const grades = page.locator(".detail .grade-name");
  const names = ["Moreland", "Moreland", "Campbell Union High"];
  await expect(grades).toHaveText(names);
  await expect(select).toContainText("2025–26");
  await page.getByRole("button", { name: "Fit districts" }).click();
  await expect(page.locator(".map-label.overview")).toHaveCount(2);
  const originalPin = await page.locator(".property-pin").boundingBox();
  await select.focus();
  await page.keyboard.press("Enter");
  await expect(page.locator(".source-options button").first()).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(select).toBeFocused();
  await expect(grades).toHaveText(names);
  await page.locator(".level-toggle").last().click();
  await expect(page.locator(".map-label.overview")).toHaveCount(1);
  expect(await page.locator(".property-pin").boundingBox()).toEqual(
    originalPin,
  );
  await select.click();
  await page.getByRole("button", { name: /Board of Equalization/ }).click();
  await expect(page).toHaveURL(/home=west&map=tax/);
  await expect(select).toContainText("Tax roll");
  await expect(page.locator(".map-label.overview")).toHaveText("MorelandK–8");
  await expect(page.locator(".attribution")).toContainText("CA BOE");
  await expect(grades).toHaveText(names);
  await page.reload();
  await expect(select).toContainText("Tax roll");
  await page.getByRole("button", { name: "Map key" }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /Department of Education/ })
    .click();
  await expect(
    page
      .getByRole("dialog")
      .getByRole("link", { name: /Department of Education/ }),
  ).toHaveAttribute("href", /data.ca.gov.*district-areas-2025-26/);
  await page.keyboard.press("Escape");
  await expect(page).toHaveURL(/home=west$/);
  await expect(page.locator(".attribution")).toContainText(
    "Dept. of Education",
  );
  await page.getByRole("button", { name: "Fit districts" }).click();
  await page.locator('.map-label[data-district="4369575"]').click();
  const modal = page.getByRole("dialog");
  await expect(modal).toContainText("2025–26 education boundaries");
  const record = new URL(
    (await modal
      .getByRole("link", { name: /District boundary record/ })
      .getAttribute("href"))!,
  );
  expect(record.searchParams.get("where")).toBe("CDCode='4369575'");
  expect(record.pathname).toMatch(
    /DistrictAreas2526\/FeatureServer\/0\/query$/,
  );
  await expect(grades).toHaveText(names);
});

test("a missing state file cannot cause the other outlines to appear under the wrong source", async ({
  page,
}) => {
  await page.route("**/records/education-43.gz", (r) =>
    r.fulfill({ status: 503, body: "unavailable" }),
  );
  await page.goto("/");
  const error = page.locator(".map-error");
  const moreland = page.locator('.map-label[data-district="4369575"]');
  await expect(error).toBeVisible();
  await expect(moreland).toHaveCount(0);
  await page.locator(".layer-name").click();
  await page.locator(".source-options button").last().click();
  await expect(error).toHaveCount(0);
  await expect(moreland).toBeVisible();
  await page.locator(".layer-name").click();
  await page.locator(".source-options button").first().click();
  await expect(error).toBeVisible();
  await expect(moreland).toHaveCount(0);
  await page.unroute("**/records/education-43.gz");
  await error.click();
  await expect(moreland).toBeVisible();
  await expect(error).toHaveCount(0);
});

test("both choices stay on screen on a small phone", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/");
  const select = page.locator(".layer-name");
  await select.click();
  await expect(page.locator(".source-options button").last()).toBeInViewport({
    ratio: 1,
  });
  await page.locator(".source-options button").last().click();
  await expect(select).toContainText("2026");
  await expect(page.locator(".level-toggle[aria-pressed=true]")).toHaveCount(3);
  await select.click();
  await expect(page.locator(".source-options button").first()).toBeInViewport({
    ratio: 1,
  });
  await page.locator(".level-toggle").first().click();
  await expect(page.locator(".source-popover")).toHaveCount(0);
});
