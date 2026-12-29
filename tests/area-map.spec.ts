import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test.beforeEach(async ({ page }) => {
  await page.route(/^https:\/\//, (r) => r.abort());
  page.on("pageerror", (e) => {
    throw e;
  });
});

async function lookup(
  page: Page,
  county: string,
  code: string,
  property = false,
) {
  const dialog = page.getByRole("dialog");
  if (property) {
    await page
      .locator(".detail")
      .getByRole("button", { name: "Verify records" })
      .click();
    await dialog
      .getByRole("button", { name: "Look up a tax rate area" })
      .click();
    await expect(dialog.locator("select")).toHaveValue(county);
  } else {
    await page.goto("/");
    await page.getByRole("button", { name: "Data sources" }).click();
    await dialog
      .getByRole("combobox", { name: "County", exact: true })
      .selectOption(county);
    await dialog
      .getByRole("button", { name: "Look up a tax rate area" })
      .click();
  }
  await dialog.getByLabel("Tax rate area", { exact: true }).fill(code);
  await dialog.getByRole("button", { name: "Find districts" }).click();
  await dialog
    .getByRole("button", { name: "View district boundaries" })
    .click();
  await expect(
    dialog.getByRole("button", { name: "Back to tax records" }),
  ).toBeFocused();
  await expect(dialog.locator(".property-pin, .price-pin")).toHaveCount(0);
  return dialog;
}

test("map both halves of a split middle band and open the official sources on a small screen", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 580 });
  const dialog = await lookup(page, "49", "138-000");
  const labels = dialog.locator(".map-label.overview");
  const bands = dialog.locator(".level-toggle");
  await expect(
    dialog.locator('.level-toggle[aria-pressed="true"]'),
  ).toHaveCount(3);
  await expect(labels).toHaveCount(2);
  await bands.first().click();
  await bands.last().click();
  await expect(labels).toHaveText([
    "Petaluma CityElementaryK–6",
    "Petaluma JointUnion High7–12",
  ]);
  await expect(labels.first()).toBeInViewport({ ratio: 1 });
  await expect(labels.last()).toBeInViewport({ ratio: 1 });
  expect(await dialog.evaluate((e) => e.scrollWidth - e.clientWidth)).toBe(0);
  await page.mouse.move(1, 1);
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(
    violations.map(({ id, nodes }) => [
      id,
      nodes.map((n) => [n.target, n.failureSummary]),
    ]),
  ).toEqual([]);
  await labels.first().click();
  await expect(
    dialog.getByRole("link", { name: /District boundary record/ }),
  ).toHaveAttribute("href", /DistrictAreas2526/);
  await page.keyboard.press("Escape");
  await expect(dialog.locator('.level-toggle[aria-pressed="true"]')).toHaveText(
    "6–8",
  );
  await dialog.locator(".layer-name").click();
  await page.keyboard.press("Escape");
  await expect(dialog.locator(".layer-name")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog.locator(".tax-result h3").first()).toBeFocused();
  await expect(dialog.getByLabel("Tax rate area", { exact: true })).toHaveValue(
    "138-000",
  );
  await dialog.getByText("District enrollment and contacts").click();
  await expect(dialog.locator(".contact-row")).toHaveCount(2);
  await expect(dialog.locator(".contact-row .phone")).toHaveCount(2);
  const rows = dialog.locator(".contact-row");
  await expect(rows.first()).toContainText("Sonoma County’s lookup");
  await expect(rows.last()).toContainText("street list is for guidance");
  await expect(
    rows.first().getByRole("link", { name: "Elementary school map" }),
  ).toHaveAttribute("href", /viewer\?mid=1bFcKV1rqhlnbbLH2_dHybg8URwdGeNo$/);
  await expect(
    rows.last().getByRole("link", { name: "Grades 7–12 street lookup" }),
  ).toHaveAttribute("href", /^https:\/\/docs.google.com\/spreadsheets\//);
  for (const row of await rows.all())
    await expect(
      row.getByRole("link", { name: "District enrollment FAQ" }),
    ).toHaveAttribute(
      "href",
      /petalumacityschools.org.*faqs#acc-block-357575$/,
    );
  await expect(
    dialog
      .locator(".contact-row")
      .first()
      .getByRole("link", { name: /Find your school/ }),
  ).toHaveAttribute("href", /^https:/);
  await expect(dialog.locator(".guide-reference")).toHaveCount(0);
  expect(await dialog.evaluate((e) => e.scrollWidth - e.clientWidth)).toBe(0);
});

test("a manually entered tax area never supplies a parcel match or changes the property map", async ({
  page,
}) => {
  await page.goto("/?county=21&apn=006-121-19");
  await expect(page.locator(".detail")).toContainText("25 Buena Vista");
  const original = page.url();
  const dialog = await lookup(page, "21", "008-004", true);
  await expect(dialog.locator(".map-label")).toHaveCount(2);
  await dialog.locator(".layer-name").click();
  await dialog.getByRole("button", { name: /Board of Equalization/ }).click();
  await expect(dialog.locator(".attribution")).toContainText("CA BOE");
  await dialog.locator(".level-toggle").last().click();
  await expect(dialog.locator(".map-label")).toHaveText(/Miller Creek/);
  await dialog.getByRole("button", { name: "Back to tax records" }).click();
  await expect(dialog.locator(".tax-result")).toContainText("Miller Creek");
  await expect(dialog.locator(".county-documents")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(page.locator(".detail")).toContainText("Unconfirmed");
  await expect(page.locator(".detail .grade-name")).toHaveCount(0);
  await expect(page.locator('.level-toggle[aria-pressed="true"]')).toHaveCount(
    3,
  );
  await expect(page.locator(".layer-name")).toContainText("2025–26");
  await expect(page).toHaveURL(original);
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toMatch(
    /008-?004/,
  );
});

test("unreported high grades and hidden grades have distinct empty states", async ({
  page,
}) => {
  const dialog = await lookup(page, "01", "012145");
  const labels = dialog.locator(".map-label");
  const bands = dialog.locator(".level-toggle");
  await expect(labels).toHaveText(/Sunol/);
  await bands.first().click();
  await bands.nth(1).click();
  await expect(dialog.getByRole("status")).toContainText(
    "No district listed for these grades",
  );
  await expect(labels).toHaveCount(0);
  await bands.last().click();
  await expect(dialog.getByRole("status")).toContainText("All grades hidden");
  await dialog.getByRole("button", { name: "Show all grades" }).click();
  await expect(labels).toHaveText(/Sunol/);
  await expect(
    dialog.locator('.level-toggle[aria-pressed="true"]'),
  ).toHaveCount(3);
  await dialog.getByRole("button", { name: "Back to tax records" }).click();
  await expect(dialog.locator(".grade-row").last()).toContainText(
    "No confirmed entry",
  );
});
