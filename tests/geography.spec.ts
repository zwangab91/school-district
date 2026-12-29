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
  await page.getByRole("button", { name: "Verify records" }).click();
  await expect(
    page.getByRole("link", { name: /boundary record for Moreland/ }),
  ).toHaveAttribute("href", /DistrictAreas2526.*4369575/);
  await page.keyboard.press("Escape");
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

test("a joint education district opens each county’s own record links", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "For rent", exact: true }).click();
  await page.getByRole("button", { name: /Districts only/ }).click();
  const search = page.getByRole("combobox", { name: /Search address/ });
  await search.fill("Shoreline Unified");
  await page
    .getByRole("option")
    .filter({ hasText: "Shoreline Unified" })
    .click();
  const row = page.locator('.district-option[data-district="2173361"]');
  await expect(row).toContainText("Marin & Sonoma counties");
  await row.click();
  const dialog = page.getByRole("dialog");
  const choose = dialog.getByRole("combobox", {
    name: "County of the property",
  });
  await expect(choose).toHaveValue("210047");
  const form = dialog.getByRole("link", {
    name: /County education records form/,
  });
  await expect(form).toHaveAttribute(
    "href",
    /marinschools\.org\/public-records-request2\/public-records-request-form$/,
  );
  await expect(
    dialog.getByRole("link", { name: /Boundary description/ }),
  ).toHaveAttribute("href", /marinschools.org.*e711ff36/);
  await expect(
    dialog.getByRole("link", { name: /County committee meetings/ }),
  ).toHaveAttribute(
    "href",
    /marinschools\.org.*county-committee-on-school-district-organization$/,
  );
  const title = dialog.getByRole("heading", { name: "Shoreline Unified" });
  const map = dialog.getByRole("link", { name: "State tax area data" });
  const oldUrl = await map.getAttribute("href");
  await choose.selectOption("490118");
  await expect(form).toHaveCount(0);
  await expect(
    dialog.getByRole("link", { name: /Superintendent’s office/ }),
  ).toHaveAttribute(
    "href",
    /scoe\.org\/about-scoe\/county-superintendent#fsEl_6457$/,
  );
  await expect(
    dialog.getByRole("link", { name: /County committee meetings/ }),
  ).toHaveAttribute(
    "href",
    /scoe\.org\/about-scoe\/school-district-organization$/,
  );
  await expect(
    dialog.getByRole("link", { name: /Sonoma County Office of Education/ }),
  ).toBeVisible();
  await expect(
    dialog.getByRole("link", { name: /Boundary description/ }),
  ).toHaveCount(0);
  await expect(dialog).toContainText("BOE district 0118");
  await expect(map).not.toHaveAttribute("href", oldUrl!);
  await expect(title).toBeVisible();
  await choose.selectOption("210047");
  await expect(form).toBeVisible();
  await expect(map).toHaveAttribute("href", oldUrl!);
  await expect(dialog).toContainText("BOE district 0047");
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

test("joint districts beyond the original street map fit on a narrow phone", async ({
  page,
}) => {
  const extra: number[] = [];
  page.on("response", (r) => {
    if (r.url().endsWith("/maps/context.pmtiles")) extra.push(r.status());
  });
  await page.setViewportSize({ width: 320, height: 675 });
  await page.goto("/");
  await expect(page.locator(".map-label").first()).toBeVisible();
  await page.locator("[data-filter=mode]").click();
  await page.getByRole("button", { name: /Districts only/ }).click();
  await expect(page.locator(".price-pin")).toHaveCount(0);
  expect(extra).toEqual([]);
  for (const [id, name] of [
    ["2365599", "Point Arena Joint Union High"],
    ["5071217", "Patterson Joint Unified"],
    ["3567538", "San Benito High"],
  ]) {
    const selector = '[data-district="' + id + '"]';
    await page.locator("[data-filter=district]").click();
    await page.getByLabel("Find a district or county").fill(name);
    const result = page.locator(".district-menu button" + selector);
    await expect(result).toContainText("County portion");
    await result.click();
    const label = page.locator(".map-label" + selector);
    await expect(label).toBeInViewport({ ratio: 1 });
    await expect(label).toHaveAttribute("title", new RegExp("^" + name));
    await label.click();
    await expect(page.getByRole("dialog")).toContainText("County portion");
    await page.keyboard.press("Escape");
  }
  await expect.poll(() => extra.length).toBeGreaterThan(0);
  expect(extra.every((code) => code === 206)).toBe(true);
  for (const edition of ["2026", "2025–26"]) {
    await page.locator(".layer-name").click();
    await page
      .locator(".source-options button")
      .filter({ hasText: edition })
      .click();
    await page.getByRole("button", { name: "Recenter map" }).click();
    await expect(
      page.locator('.map-label[data-district="3567538"]'),
    ).toBeInViewport({ ratio: 1 });
  }
});
