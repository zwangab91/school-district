import { test, expect, type Page } from "@playwright/test";
import { homesById } from "../src/lib/homes.ts";

const key = "nestline.homes";
const property = "/?county=43&apn=30740036";
const parcelShard = "**/records/addresses/apn-30.gz";
const saved = (page: Page) =>
  page.getByRole("button", { name: /^Saved (?:\d+ )?homes? and searches$/ });

test.beforeEach(async ({ context, page }) => {
  await context.route(/^https:\/\//, (r) => r.abort());
  page.on("pageerror", (e) => {
    throw e;
  });
});

test("a direct link requests photos only for its selected rentals until search results open", async ({
  page,
}) => {
  const sent: string[] = [];
  page.on("request", (r) => {
    if (r.url().startsWith("https://")) sent.push(r.url());
  });
  await page.goto(property);
  await expect(page.locator(".detail h1")).toContainText("831 Gale Dr");
  await expect(page.locator(".home-card img")).toHaveCount(0);
  expect(sent).toEqual([]);
  await page.goto("/?compare=43:30539002&compare=43:30740036");
  await expect(page.locator(".pair-open")).toHaveCount(2);
  expect(sent).toEqual([]);
  await page.goto("/?home=west");
  await expect(page.locator(".detail .photo-unavailable")).toBeVisible();
  expect(sent).toEqual([homesById.get("west")!.photos[0]]);
  await page.getByRole("button", { name: "Back to results" }).click();
  await expect(
    page.locator(".home-card .photo-unavailable").first(),
  ).toBeVisible();
  await expect.poll(() => sent.length).toBeGreaterThan(1);
});

test("save an exact parcel and a listing, reload and remove from a different tab", async ({
  page,
  context,
}) => {
  await page.goto(property);
  await page.locator(".detail .save-heart").click();
  await page.getByRole("button", { name: "Back to results" }).click();
  await page.locator(".home-card[data-listing=cielo] .save-heart").click();
  expect(await page.evaluate((k) => localStorage.getItem(k), key)).toBe(
    '["cielo","43:30740036"]',
  );
  await page.reload();
  await saved(page).click();
  const rows = page.locator(".saved-home");
  await expect(rows).toHaveCount(2);
  await expect(rows.first()).toContainText("200 Hollis");
  await expect(rows.last()).toContainText("831 Gale Dr");
  await rows.last().getByText("831 Gale Dr").click();
  await expect(page.locator(".parcel-info")).toContainText("30740036");
  await expect(page.locator(".detail .save-heart")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  const other = await context.newPage();
  await other.goto(property);
  await other.locator(".detail .save-heart").click();
  await expect(page.locator(".detail .save-heart")).toHaveAttribute(
    "aria-pressed",
    "false",
  );
  await other.close();
  await saved(page).click();
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText("200 Hollis");
});

test("a failed parcel read can be retried without trusting old district data", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 670 });
  await page.addInitScript((k) => {
    localStorage.setItem(
      k,
      '["43:30740036","43:30740036","43:99999999","missing"]',
    );
    localStorage.setItem("nestline.searches", '[null, {"area":5}]');
  }, key);
  await page.route(parcelShard, (route) => route.abort());
  await page.goto("/");
  await saved(page).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.locator(".saved-home")).toHaveCount(2);
  await expect(dialog).toContainText("Couldn’t load this parcel");
  await expect(dialog).toContainText("Outside this snapshot");
  await page.unroute(parcelShard);
  await dialog.getByRole("button", { name: "Retry" }).click();
  await expect(dialog).toContainText("831 Gale Dr");
  expect(await dialog.evaluate((d) => d.scrollWidth - d.clientWidth)).toBe(0);
  await dialog.locator(".saved-home.unavailable .save-heart").click();
  await expect(dialog.locator(".saved-home")).toHaveCount(1);
});

test("a late deep link never replaces a newer choice", async ({ page }) => {
  let resume!: () => void;
  const ready = new Promise<void>((r) => {
    resume = r;
  });
  await page.route(parcelShard, async (route) => {
    await ready;
    await route.continue();
  });
  const delayed = page.waitForRequest(parcelShard);
  await page.goto(property);
  await delayed;
  await page.locator(".home-card[data-listing=cielo] .card-open").click();
  const received = page.waitForResponse(parcelShard);
  resume();
  await received;
  await expect(page).toHaveURL(/home=cielo/);
  await page.getByRole("button", { name: "Verify records" }).click();
  await expect(page.getByRole("dialog")).toContainText("30539002");
  await page.keyboard.press("Escape");
  await expect(page.locator(".detail h1")).toContainText("200 Hollis");
});
