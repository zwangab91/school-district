import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import marin from "./fixtures/marin.json" with { type: "json" };
import contra from "./fixtures/contra-costa.json" with { type: "json" };
import { marinAddress, stateRecord, parcelRecord } from "../src/lib/sources.ts";

test.beforeEach(async ({ page }) => {
  await page.route(/^https:\/\//, (route) => route.abort());
  page.on("pageerror", (e) => {
    throw e;
  });
});

test("a Marin street exception links to the two offices without creating a grade assignment", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 700 });
  const sent: string[] = [];
  page.on("request", (r) => {
    if (r.url().startsWith("https:")) sent.push(r.url());
  });
  await page.goto("/?county=21&apn=018-231-27");
  await expect(page.locator(".detail .residence-reference")).toContainText(
    "The county adds “N”",
  );
  await expect(page.locator(".grade-name")).toHaveCount(0);
  await page.getByRole("button", { name: "Verify records" }).click();
  const dialog = page.getByRole("dialog");
  await expect(
    dialog.getByRole("link", { name: /District exception/ }),
  ).toHaveAttribute("href", /tamdistrictorg.*CitiesintheTUHSD_1\.pdf$/);
  await expect(
    dialog.getByRole("link", { name: /San Rafael boundaries/ }),
  ).toHaveAttribute("href", "https://www.srcs.org/myschool");
  await expect(
    dialog.getByRole("link", { name: /Corte Madera street list/ }),
  ).toHaveAttribute("href", /lcmschools.org.*boundaries-and-attendance/);
  await expect(dialog.locator(".county-documents")).toHaveCount(0);
  await expect(dialog.locator(".grade-name")).toHaveCount(0);
  expect(await dialog.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(
    0,
  );
  expect(sent).toEqual([]);
  expect(
    (await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id),
  ).toEqual([]);
});

test("a Marin address check never assigns a school and hides the residence shortcut on disagreement", async ({
  page,
}) => {
  const apn = "006-121-19";
  const row = marin[apn];
  const address = marinAddress(apn);
  const parcel = parcelRecord({ county: "21", apn });
  const calls: string[] = [];
  let mode: "ok" | "change" | "offline" = "ok";
  await page.route("https://*.arcgis.com/**", (route) => {
    const url = route.request().url();
    expect([address, parcel]).toContain(url);
    expect(route.request().headers().referer).toBeUndefined();
    calls.push(url);
    if (mode === "offline") return route.abort();
    const site = mode === "ok" ? row.address : { features: [] };
    return route.fulfill({
      json: url === parcel ? row.parcel : site,
      headers: { "Access-Control-Allow-Origin": "*" },
    });
  });
  await page.goto("/?county=21&apn=" + apn);
  const property = page.locator(".detail");
  const dialog = page.getByRole("dialog");
  await property.getByText("High school boundary records").click();
  const high = property.locator(".residence-high");
  await expect(high).toContainText("May 2003");
  await expect(
    high.getByRole("link", { name: /County description/ }),
  ).toHaveAttribute("href", /marinschools\.org.*3a4b3993/);
  await expect(
    high.getByRole("link", { name: /Tamalpais registration/ }),
  ).toHaveAttribute("href", /tamdistrict\.org.*student-registration/);
  await property.getByRole("button", { name: "Verify records" }).click();
  await expect(dialog.locator(".residence-reference")).toBeVisible();
  await expect(dialog.locator(".county-documents")).toContainText(
    "Tamalpais Union High",
  );
  await expect(dialog.locator(".county-documents")).toContainText("Page 21a");
  expect(calls).toEqual([]);
  await dialog.getByRole("button", { name: "Check address records" }).click();
  await expect(dialog).toContainText("Address and parcel matched");
  expect(calls.sort()).toEqual([address, parcel].sort());
  await expect(page.locator(".grade-name")).toHaveCount(0);
  const again = dialog.getByRole("button", { name: "Check again" });
  mode = "change";
  await again.click();
  await expect(dialog).toContainText("Parcel record differs");
  await expect(page.locator(".residence-reference")).toHaveCount(0);
  await expect(property).toContainText("The county records differ");
  mode = "offline";
  await again.click();
  await expect(dialog).toContainText("Recheck unavailable");
  await expect(page.locator(".residence-reference")).toHaveCount(0);
  mode = "ok";
  await again.click();
  await expect(dialog.locator(".residence-reference")).toBeVisible();
  await expect(page.locator(".grade-name")).toHaveCount(0);
  await expect(property).toContainText("Unconfirmed");
});

test("unknown districts stay out of the count and can be reviewed without losing the map or price range", async ({
  page,
}) => {
  let sent = false;
  page.on("request", (r) => {
    if (r.url().includes("/api/contra-costa/")) sent = true;
  });
  await page.goto("/?map=tax");
  await page.locator(".level-toggle").last().click();
  await page.getByRole("button", { name: "Price", exact: true }).click();
  await page.getByPlaceholder("No max").fill("3500");
  await page.getByRole("button", { name: "Apply" }).click();
  await page
    .getByRole("button", { name: "School district", exact: true })
    .click();
  await expect(page.locator(".filter-coverage")).toContainText(
    "county and state tax records",
  );
  await page.getByLabel("Find a district or county").fill("Brentwood Union");
  const row = page.locator(".district-menu button");
  await expect(row.locator(".district-count")).toHaveCount(0);
  await row.click();
  const results = page.locator(".results");
  await expect(results).toContainText("0 matches");
  await expect(results.locator("h2")).toContainText("to check");
  await expect(page.locator(".home-card,.price-pin")).toHaveCount(0);
  const n = parseInt(await results.locator("h2").innerText());
  expect(n).toBeGreaterThan(0);
  const dialog = page.getByRole("dialog");
  await page.getByRole("button", { name: "View district sources" }).click();
  await expect(
    dialog.getByRole("link", { name: /Contra Costa County Office/ }),
  ).toHaveAttribute("href", /cccoe\.k12\.ca\.us/);
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Look up a tax rate area" }).click();
  await expect(dialog.locator("select")).toHaveValue("07");
  await page.keyboard.press("Escape");
  await results.getByRole("button", { name: "Remove district filter" }).click();
  await expect(results.locator("h1")).toBeFocused();
  await expect(page.locator(".home-card")).toHaveCount(n);
  await expect(page.locator(".card-district").first()).toHaveText(
    "Check county bill",
  );
  await expect(page.locator('[data-listing="e7f04fbb-e"]')).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Up to $3,500" }),
  ).toBeVisible();
  await expect(page.locator(".level-toggle").last()).toHaveAttribute(
    "aria-pressed",
    "false",
  );
  await expect(page.locator(".layer-name")).toContainText("Tax roll");
  await page.locator('[data-filter="district"]').click();
  await page.getByLabel("Find a district or county").fill("Brentwood Union");
  await page.locator(".district-menu button").click();
  await expect(page.locator(".home-card")).toHaveCount(0);
  await page.locator('[data-filter="district"]').click();
  await page.getByRole("button", { name: "All districts" }).click();
  await expect(page.locator(".home-card")).toHaveCount(n);
  await expect(results.locator("h1")).toHaveText("Rentals in map area");
  expect(sent).toBe(false);
});

test("a narrow Marin district search separates unknown addresses from matches", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 675 });
  await page.goto("/");
  await page
    .getByRole("button", { name: "School district", exact: true })
    .click();
  await page.getByLabel("Find a district or county").fill("Novato Unified");
  await page.locator(".district-menu button").click();
  const preview = page.locator(".mobile-preview");
  await expect(preview).toContainText("No district matches");
  await expect(preview).toContainText("3 homes to check");
  await preview.getByRole("button", { name: "Review" }).click();
  await expect(page.locator(".results h2")).toHaveText("3 homes to check");
  await expect(page.locator(".home-card,.price-pin")).toHaveCount(0);
  expect(
    (await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id),
  ).toEqual([]);
  await page.getByRole("button", { name: "Remove district filter" }).click();
  await expect(page.locator(".card-district")).toHaveText([
    "County records",
    "County records",
    "County records",
  ]);
  await page.getByRole("button", { name: "Map", exact: true }).click();
  // A district-wide frame can group close homes. Each listing must still
  // be represented, and a group must zoom to the individual prices.
  await expect
    .poll(() =>
      page
        .locator(".price-pin")
        .evaluateAll((pins) =>
          pins.reduce((n, p) => n + Number(p.getAttribute("data-count")), 0),
        ),
    )
    .toBe(3);
  const group = page.getByRole("button", { name: "Explore 2 homes" });
  if (await group.count()) {
    await group.click();
    await expect(page.locator(".price-pin:not(.many)")).toHaveCount(2);
  }
  await expect(
    page.getByRole("button", { name: "School district", exact: true }),
  ).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
});

test("an explicit bill check updates only its rental, filter and comparison and never persists", async ({
  page,
}) => {
  // Only the identification fields from the county's public 2026 bill.
  const bill = {
    address: "366 ROUNDHILL DR, BRENTWOOD CA",
    apn: "019-600-073-1",
    year: 2026,
    area: "010046",
  };
  let requests = 0;
  let offline = false;
  await page.route("**/api/contra-costa/bill", (route) => {
    requests++;
    expect(route.request().headers()["x-parcel-number"]).toBe(bill.apn);
    return offline
      ? route.fulfill({ status: 502 })
      : route.fulfill({ json: bill });
  });
  await page.route("https://*.arcgis.com/**", (route) => {
    expect(route.request().url()).toBe(stateRecord("07", bill.area));
    return route.fulfill({
      json: contra["010046"],
      headers: { "Access-Control-Allow-Origin": "*" },
    });
  });
  await page.goto("/");
  await page
    .getByRole("combobox", { name: /Search address/ })
    .fill("Brentwood");
  await page
    .getByRole("option")
    .filter({ hasText: "Brentwood, CA" })
    .first()
    .click();
  const card = page.locator('[data-listing="e7f04fbb-e"]');
  const trigger = card.locator(".card-district");
  const dialog = page.getByRole("dialog");
  await expect(trigger).toHaveText("Check county bill");
  await trigger.click();
  await expect(dialog.locator(".grade-name")).toHaveCount(0);
  expect(requests).toBe(0);
  await dialog.getByRole("button", { name: "Check county bill" }).click();
  await expect(dialog.locator(".grade-name")).toHaveText([
    "Brentwood Union",
    "Brentwood Union",
    "Liberty Union High",
  ]);
  await page.keyboard.press("Escape");
  await expect(trigger).toContainText("Brentwood Union");
  await expect(
    page.locator(".card-district").filter({ hasText: "Brentwood Union" }),
  ).toHaveCount(1);
  await page
    .getByRole("button", { name: "School district", exact: true })
    .click();
  const agency = page
    .locator(".district-menu button")
    .filter({ hasText: "Brentwood Union" });
  await expect(agency.locator(".district-count")).toHaveText("1");
  await agency.click();
  await expect(page.locator(".home-card")).toHaveCount(1);
  await expect(page.locator(".results-info b")).toHaveText("1 match");
  await expect(page.locator(".rental-coverage")).toContainText(
    /other homes in this view/,
  );
  await expect(trigger).toBeVisible();
  await card.locator(".card-open").click();
  const property = page.locator(".detail");
  await expect(property.locator(".grade-name")).toHaveCount(3);
  await expect(property).toContainText("tax bill matched");
  expect(requests).toBe(1);
  await property.getByRole("button", { name: "Verify records" }).click();
  offline = true;
  await dialog.getByRole("button", { name: "Check again" }).click();
  await expect(dialog).toContainText("No district result");
  await expect(property.locator(".grade-name")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Back to results" }).click();
  await expect(page.locator(".home-card")).toHaveCount(0);
  await expect(page.locator(".results-info b")).toHaveText("0 matches");
  await expect(page.locator(".results h2")).toContainText("to check");
  expect(requests).toBe(2);
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain(
    bill.area,
  );
  await page.goto("/?compare=e7f04fbb-e&compare=09ba8f58-f");
  await expect(page.locator(".pair-district")).toHaveCount(0);
  await expect(page.locator(".pair-homes")).toContainText("366 Roundhill Dr");
  offline = false;
  await page.getByRole("button", { name: /Verify A,/ }).click();
  await dialog.getByRole("button", { name: "Check county bill" }).click();
  await expect(page.locator(".pair-district")).toHaveCount(3);
  await page.reload();
  await expect(page.locator(".comparison")).toBeVisible();
  await expect(page.locator(".pair-district")).toHaveCount(0);
  expect(requests).toBe(3);
});
