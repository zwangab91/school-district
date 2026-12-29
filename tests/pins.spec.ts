import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test.beforeEach(async ({ page }) => {
  await page.route(/^https:\/\//, (r) => r.abort());
  page.on("pageerror", (error) => {
    throw error;
  });
});

test("an approximate pin outside both state maps flags the tax evidence without reassigning", async ({
  page,
}) => {
  await page.goto("/?county=28&apn=017130065000");
  const notice = page.locator(".detail .pin-notice");
  const grades = page.locator(".detail .grade-name");
  await expect(notice).toContainText("Napa Valley Unified on both state maps");
  await expect(page.locator(".property-pin")).toHaveAttribute(
    "aria-description",
    /both state maps/,
  );
  await expect(page.locator(".property-pin i")).toHaveText("!");
  await expect(grades).toHaveText(Array(3).fill("Napa Valley Unified"));
  await page.getByRole("button", { name: "Verify records" }).click();
  const dialog = page.getByRole("dialog");
  const note = dialog.locator(".pin-notice");
  await expect(
    note.getByRole("link", { name: /Education map/ }),
  ).toHaveAttribute("href", /data.ca.gov.*district-areas-2025-26/);
  await expect(note.getByRole("link", { name: /Tax map/ })).toHaveAttribute(
    "href",
    /www.arcgis.com.*item/,
  );
  await expect(dialog.locator(".grade-name")).toHaveText(
    Array(3).fill("Napa Valley Unified"),
  );
  expect(
    (await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id),
  ).toEqual([]);
  await page.keyboard.press("Escape");
  await page
    .getByRole("button", { name: "Confirm district of residence" })
    .click();
  await expect(note).toContainText("Confirm the district with the county");
  await expect(
    dialog.getByRole("link", { name: /Education board meetings/ }),
  ).toHaveAttribute("href", "https://napacoe.org/board-of-education/");
  await expect(
    dialog.getByRole("link", { name: /Board’s boundary role/ }),
  ).toHaveAttribute("href", /napacoe\.org.*handbook.*pdf#page=7$/);
  await dialog.getByText("Preview and copy a request").click();
  await expect(dialog.locator(".request")).not.toContainText(
    "Napa Valley Unified",
  );
  await page.keyboard.press("Escape");
  await page.locator(".layer-name").click();
  await page.locator(".source-options button").last().click();
  await page.getByRole("button", { name: "Fit districts" }).click();
  await expect(
    page.getByRole("button", { name: "Napa Valley Unified K–12", exact: true }),
  ).toBeVisible();
  await expect(page.locator(".property-pin")).toBeInViewport();
  await expect(notice).toContainText("on both state maps");
  await expect(grades).toHaveText(Array(3).fill("Napa Valley Unified"));
  await page.getByRole("button", { name: "Back to results" }).click();
  await expect(page.locator(".pin-notice")).toHaveCount(0);
});

test("a one-sided comparison identifies the home in both phone views", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 730 });
  await page.goto("/?compare=43:89846003&compare=west");
  const notice = page.locator(".comparison .pin-notice");
  await expect(notice).toHaveCount(1);
  await expect(notice).toContainText("Home A");
  await expect(notice).toContainText("San Benito High on the education map");
  await expect(notice).not.toContainText("tax map");
  expect(await notice.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(
    0,
  );
  await page.getByRole("button", { name: "Map", exact: true }).click();
  const flagged = page.locator(".compare-marker[data-review]");
  await expect(flagged).toHaveCount(1);
  await expect(flagged).toHaveText("A");
  await expect(flagged).toHaveAttribute("aria-description", /education map/);
});

test("retrying a missing outline can add a warning but cannot change the tax names", async ({
  page,
}) => {
  let available = false;
  await page.route("**/records/boundaries-48.gz", (r) =>
    available ? r.continue() : r.abort(),
  );
  await page.goto("/?county=48&apn=0170332200");
  const grades = page.locator(".detail .grade-name");
  const notice = page.locator(".detail .pin-notice");
  await expect(notice).toContainText("Map check unavailable");
  await expect(grades).toHaveText(Array(3).fill("Fairfield-Suisun Unified"));
  available = true;
  await notice.getByRole("button", { name: "Retry map check" }).click();
  await expect(notice).toContainText("Fairfield-Suisun Unified on the tax map");
  await expect(notice).not.toContainText("education map");
  await expect(grades).toHaveText(Array(3).fill("Fairfield-Suisun Unified"));
});
