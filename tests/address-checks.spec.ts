import { test, expect } from "@playwright/test";
import marin from "./fixtures/marin.json" with { type: "json" };
import contra from "./fixtures/contra-costa.json" with { type: "json" };
import { marinAddress, stateRecord, parcelRecord } from "../src/lib/sources.ts";

test.beforeEach(async ({ page }) => {
  await page.route(/^https:\/\//, (route) => route.abort());
  page.on("pageerror", (e) => {
    throw e;
  });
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
  await property.getByRole("button", { name: "Verify records" }).click();
  await expect(dialog.locator(".residence-reference")).toBeVisible();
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
