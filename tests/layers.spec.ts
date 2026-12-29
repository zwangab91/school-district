import { test, expect, type Page } from "@playwright/test";
import { mappedAgencies } from "../src/lib/geography.ts";
import { districtColor } from "../src/map/areas.ts";

const cupertino = "4369419",
  fremont = "4369468",
  sunnyvale = "4369690";
const label = (page: Page, cds: string) =>
  page.locator('.map-label[data-district="' + cds + '"]');

test.beforeEach(async ({ page }) => {
  await page.route(/^https:\/\//, (r) => r.abort());
  page.on("pageerror", (e) => {
    throw e;
  });
  await page.goto("/");
});

async function search(page: Page, name: string) {
  await page.getByRole("combobox", { name: /Search address/ }).fill(name);
  await page.getByRole("option").filter({ hasText: name }).click();
}

// Sample Leaflet's boundary canvas, independent of the street tiles, DOM
// labels and price markers. Both saturated colors should occur in many
// 24px squares along a shared edge, not just at a single intersection.
function sharedEdge(page: Page) {
  const colors = [
    districtColor(mappedAgencies[cupertino]).line,
    districtColor(mappedAgencies[fremont]).text,
  ].map((hex) =>
    hex
      .slice(1)
      .match(/../g)!
      .map((s) => parseInt(s, 16)),
  );
  return page.locator(".leaflet-overlay-pane canvas").evaluate((el, rgb) => {
    const c = el as HTMLCanvasElement;
    const { data } = c.getContext("2d")!.getImageData(0, 0, c.width, c.height);
    const tiles = new Map<number, number>();
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 230) continue;
      const color = rgb.findIndex((v) =>
        v.every((n, channel) => Math.abs(data[i + channel] - n) < 14),
      );
      if (color < 0) continue;
      const x = (i / 4) % c.width;
      const y = Math.floor(i / 4 / c.width);
      const id = Math.floor(x / 24) + Math.floor(y / 24) * c.width;
      tiles.set(id, (tiles.get(id) ?? 0) | (1 << color));
    }
    return [...tiles.values()].filter((v) => v === 3).length;
  }, colors);
}

test("Cupertino Union and Fremont Union High keep a visible shared border when K–5 is added", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1384, height: 923 });
  await search(page, "Cupertino Union");
  const lower = label(page, cupertino),
    high = label(page, fremont);
  const grades = page.locator(".level-toggle");
  const prices = page.locator(".price-pin");
  await expect(prices).toHaveCount(2);
  const before = await prices.allTextContents();
  await grades.nth(0).click();
  await grades.nth(1).click();
  await expect(high).toHaveCSS("opacity", "1");
  await expect(lower).toHaveCount(0);
  await grades.nth(0).click();
  await expect(lower.locator("small")).toHaveText("K–5");
  await expect(high.locator("small")).toHaveText("9–12");
  await expect(label(page, sunnyvale)).toHaveClass(/dim/);
  await expect.poll(() => sharedEdge(page)).toBeGreaterThan(25);
  await high.hover();
  await expect(lower).toHaveCSS("opacity", "1");
  await lower.focus();
  await expect(high).toHaveCSS("opacity", "1");
  await expect(prices).toHaveText(before);
  await expect(page.locator(".home-card")).toHaveCount(2);
  await grades.nth(1).click();
  await expect(lower.locator("small")).toHaveText("K–8");
  await grades.nth(0).click();
  await expect(lower.locator("small")).toHaveText("6–8");
  await grades.nth(2).click();
  await expect(high).toHaveCount(0);
  await expect.poll(() => sharedEdge(page)).toBe(0);
  await grades.nth(2).click();
  await expect.poll(() => sharedEdge(page)).toBeGreaterThan(25);
  await page.locator(".layer-name").click();
  await page.locator(".source-options button").last().click();
  await expect(page.locator(".attribution")).toContainText("CA BOE");
  await expect(high.locator("small")).toHaveText("9–12");
  await expect.poll(() => sharedEdge(page)).toBeGreaterThan(25);
});

test("searching for the upper district highlights both of its lower districts", async ({
  page,
}) => {
  await search(page, "Fremont Union High");
  for (const id of [fremont, cupertino, sunnyvale]) {
    await expect(label(page, id)).toHaveCSS("opacity", "1");
    await expect(label(page, id).locator("small")).toHaveText(
      id === fremont ? "9–12" : "K–8",
    );
  }
  await label(page, cupertino).hover();
  await expect(label(page, fremont)).toHaveCSS("opacity", "1");
  await label(page, fremont).click();
  const record = page
    .getByRole("dialog")
    .getByRole("link", { name: /District boundary record/ });
  await expect(record).toHaveAttribute("href", /DistrictAreas2526.*4369468/);
});

test("phone labels remain readable and tappable around rental pins and district-only controls", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await search(page, "Cupertino Union");
  await page.locator(".level-toggle").nth(1).click();
  for (const rentals of [true, false]) {
    if (!rentals) {
      await page.locator("[data-filter=mode]").click();
      await page.getByRole("button", { name: /Districts only/ }).click();
      await expect(page.locator(".price-pin")).toHaveCount(0);
    }
    for (const id of [cupertino, fremont]) {
      const name = label(page, id);
      await expect(name).toHaveCSS("opacity", "1");
      await expect(name.locator("small")).toHaveText(
        id === cupertino ? "K–5" : "9–12",
      );
      await expect(name).toBeInViewport({ ratio: 0.99 });
      await name.click({ trial: true });
    }
  }
});

test("a 320px rental map has room for both lower names under Fremont Union High", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await search(page, "Fremont Union High");
  await page.locator(".level-toggle").nth(1).click();
  for (const id of [cupertino, sunnyvale, fremont]) {
    const name = label(page, id);
    await expect(name.locator("small")).toHaveText(
      id === fremont ? "9–12" : "K–5",
    );
    await expect(name).toHaveCSS("opacity", "1");
    await name.click({ trial: true });
  }
});

test("long names can use separate interior anchors on a narrow map", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.locator("[data-filter=mode]").click();
  await page.getByRole("button", { name: /Districts only/ }).click();
  await search(page, "Lakeside Joint");
  const lower = label(page, "4369492");
  const upper = label(page, "4369534");
  await expect(lower.locator("small")).toHaveText("K–8");
  await expect(upper.locator("small")).toHaveText("9–12");
  await expect(upper).toHaveAccessibleName(/Los Gatos-Saratoga Union High/);
  await expect(upper).toHaveAccessibleDescription(/Dashed boundary/);
  for (const name of [lower, upper]) {
    await expect(name).toBeInViewport({ ratio: 0.99 });
    await name.click({ trial: true });
  }
});
