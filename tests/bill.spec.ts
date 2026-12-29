import { test, expect } from "@playwright/test";
import state from "./fixtures/contra-costa.json" with { type: "json" };
import { stateRecord } from "../src/lib/sources.ts";

const bill = {
  apn: "017-150-066-3",
  address: "717 DAINTY AVE, BRENTWOOD CA",
  year: 2026,
  area: "010011",
};
const districts = ["Brentwood Union", "Brentwood Union", "Liberty Union High"];
test.beforeEach(async ({ page }) => {
  page.on("pageerror", (error) => {
    throw error;
  });
  await page.route(/^https:\/\//, (route) => route.abort());
});

test("an address-only result stays unassigned until a user requests the county and state checks", async ({
  page,
}) => {
  let count = 0,
    states = 0;
  let mode: "ok" | "wrong" | "unavailable" | "partial" = "ok";
  await page.route("**/api/contra-costa/bill", async (route) => {
    count++;
    const req = route.request();
    expect(req.method()).toBe("POST");
    expect(req.headers()["x-parcel-number"]).toBe(bill.apn);
    expect(req.headers().referer).toBeUndefined();
    expect(req.postData()).toBeNull();
    if (mode === "unavailable") return route.fulfill({ status: 502 });
    return route.fulfill({
      json:
        mode === "wrong"
          ? { ...bill, address: "717 DAINTY AVE B, BRENTWOOD CA" }
          : bill,
    });
  });
  await page.route("https://*.arcgis.com/**", async (route) => {
    states++;
    expect(route.request().url()).toBe(stateRecord("07", "010011"));
    expect(route.request().headers().referer).toBeUndefined();
    await route.fulfill({
      json: mode === "partial" ? { features: [] } : state["010011"],
      headers: { "Access-Control-Allow-Origin": "*" },
    });
  });
  await page.goto("/");
  const box = page.getByRole("combobox", { name: /Search address/ });
  await box.fill("717 Dainty Avenue, Brentwood CA");
  await page.getByRole("option").filter({ hasText: bill.apn }).click();
  const property = page.locator(".detail");
  const grades = property.locator(".grade-name");
  await expect(property).toContainText("Unconfirmed");
  await expect(grades).toHaveCount(0);
  await expect(page.locator(".property-pin")).toHaveCount(1);
  expect([count, states]).toEqual([0, 0]);
  await property.getByRole("button", { name: "Check county bill" }).click();
  await expect(grades).toHaveText(districts);
  expect([count, states]).toEqual([1, 1]);
  await property.getByRole("button", { name: "Verify records" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Tax records matched");
  await expect(
    dialog.getByRole("link", { name: /Open county bill/ }),
  ).toHaveAttribute(
    "href",
    "https://taxcolp.contracosta.ca.gov/PTS_TaxbillsHtmlCY?APN=017-150-066",
  );
  await expect(
    dialog.getByRole("link", { name: /State district rows/ }),
  ).toHaveAttribute("href", stateRecord("07", "010011"));
  const again = dialog.getByRole("button", { name: "Check again" });
  mode = "wrong";
  await again.click();
  await expect(dialog).toContainText("Couldn’t match the county bill");
  await expect(grades).toHaveCount(0);
  expect([count, states]).toEqual([2, 1]);
  mode = "partial";
  await again.click();
  await expect(dialog).toContainText("State district records differ");
  await expect(dialog.locator(".grade-name")).toHaveCount(0);
  mode = "ok";
  await again.click();
  await expect(grades).toHaveText(districts);
  mode = "unavailable";
  await again.click();
  await expect(dialog).toContainText("No district result");
  await expect(grades).toHaveCount(0);
  await page.keyboard.press("Escape");
  await property.getByRole("button", { name: "Check again" }).click();
  await expect(property).toContainText("Couldn’t reach all records");
  await page.reload();
  await expect(property).toContainText("Unconfirmed");
  await expect(grades).toHaveCount(0);
  expect([count, states]).toEqual([6, 3]);
});

test("comparison updates only the requested side, without saving the bill result", async ({
  page,
}) => {
  let count = 0;
  await page.setViewportSize({ width: 350, height: 750 });
  await page.route("**/api/contra-costa/bill", (route) => {
    count++;
    return route.fulfill({ json: bill });
  });
  await page.route("https://*.arcgis.com/**", (route) =>
    route.fulfill({
      json: state["010011"],
      headers: { "Access-Control-Allow-Origin": "*" },
    }),
  );
  await page.goto("/?compare=07%3A017-150-066-3&compare=west");
  const comparison = page.locator(".comparison");
  await expect(comparison).toContainText("Check the county bill");
  await expect(comparison.locator(".pair-district")).toHaveCount(3);
  await comparison.getByRole("button", { name: /Verify A/ }).click();
  expect(count).toBe(0);
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Check county bill" }).click();
  await expect(dialog.locator(".grade-name")).toHaveText(districts);
  await page.keyboard.press("Escape");
  await expect(comparison.locator(".pair-district")).toHaveCount(6);
  await expect(comparison).toContainText("010-011");
  expect(await comparison.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(
    true,
  );
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain(
    bill.area,
  );
  await page.reload();
  await expect(comparison).toContainText("Check the county bill");
  expect(count).toBe(1);
});
