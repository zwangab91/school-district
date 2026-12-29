import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const saved = (page: Page) =>
  page.getByRole("button", { name: /^Saved (?:\d+ )?homes? and searches$/ });
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const link = "/?compare=west&compare=cielo";

test.beforeEach(async ({ page }) => {
  await page.route(/^https:\/\//, (r) => r.abort());
  page.on("pageerror", (e) => {
    throw e;
  });
});

test("compare two saved homes, change grade layers and verify both original records", async ({
  page,
}) => {
  await page.goto("/");
  for (const id of ["cielo", "west"])
    await page
      .locator(".home-card[data-listing=" + id + "] .save-heart")
      .click();
  await saved(page).click();
  await button(page, "Compare districts").click();
  await expect(page).toHaveURL(link);
  await expect(page.locator(".comparison h1")).toBeFocused();
  await expect(page.locator(".result-type")).toHaveText([
    "Different",
    "Different",
    "Same",
  ]);
  await expect(page.locator(".pair-district").first()).toHaveAttribute(
    "href",
    /cde\.ca\.gov.*4369575/,
  );
  const pins = page.locator(".compare-marker");
  const names = page.locator(".map-label.overview");
  await expect(pins).toHaveText(["A", "B"]);
  await expect(page.locator(".price-pin")).toHaveCount(0);
  await expect(names).toHaveCount(3);
  await button(page, "Show on map, 831 Gale Dr").click();
  await expect
    .poll(() =>
      pins.first().evaluate((el) => {
        const a = el.getBoundingClientRect();
        const map = el.closest(".map")!.getBoundingClientRect();
        return Math.hypot(
          a.x + a.width / 2 - (map.x + map.width / 2),
          a.y + a.height / 2 - (map.y + map.height / 2),
        );
      }),
    )
    .toBeLessThan(26);
  await button(page, "Fit districts").click();
  await expect(pins).toHaveCount(2);
  await expect(names).toHaveCount(3);
  await button(page, "High school districts, grades 9–12").click();
  await expect(names).toHaveCount(2);
  await expect(names.locator("small")).toHaveText(["K–8", "K–8"]);
  await button(page, "High school districts, grades 9–12").click();
  await button(page, "Both homes").click();
  await expect(pins).toHaveCount(2);
  await expect(names).toHaveCount(3);
  for (const [label, apn, tra] of [
    ["A", "30740036", "010003"],
    ["B", "30539002", "010005"],
  ]) {
    const verify = page.getByRole("button", {
      name: new RegExp("^Verify " + label + ","),
    });
    await verify.click();
    const dialog = page.getByRole("dialog");
    const where = async (name: RegExp) =>
      new URL(
        (await dialog.getByRole("link", { name }).getAttribute("href"))!,
      ).searchParams.get("where");
    expect(await where(/County parcel row/)).toBe("APN='" + apn + "'");
    expect(await where(/State district rows/)).toContain("TRA='" + tra + "'");
    await page.keyboard.press("Escape");
    await expect(verify).toBeFocused();
  }
  await page.locator(".pair-open").filter({ hasText: "831 Gale Dr" }).click();
  await expect(page).toHaveURL("/?home=west");
  await button(page, "Back to comparison").click();
  await expect(page).toHaveURL(link);
  await button(page, "Back to results").click();
  await expect(page.locator(".home-card").first()).toBeVisible();
  await expect(page).toHaveURL("/");
});

test("pick a county parcel and a listing on a narrow phone, share the pair and switch views", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 670 });
  await page.addInitScript(() =>
    localStorage.setItem(
      "nestline.homes",
      JSON.stringify(["cielo", "43:30740036", "west"]),
    ),
  );
  await page.goto("/");
  await saved(page).click();
  await button(page, "Compare districts").click();
  const rows = page.locator(".saved-home.choosing");
  await expect(rows).toHaveCount(3);
  await rows.getByText("APN 30740036").click();
  await rows.getByText(/200 Hollis/).click();
  await expect(rows.last().locator("button")).toBeDisabled();
  await button(page, "Compare (2/2)").click();
  await expect(page).toHaveURL("/?compare=43%3A30740036&compare=cielo");
  await page.reload();
  await expect(page.locator(".comparison")).toContainText("County parcel");
  await expect(page.locator(".result-type")).toHaveText([
    "Different",
    "Different",
    "Same",
  ]);
  expect(
    await page
      .locator(".comparison")
      .evaluate((d) => d.scrollWidth <= d.clientWidth),
  ).toBe(true);
  await page.locator(".pair-toggle").click();
  await expect(page.locator(".pair-caption button")).toHaveCount(2);
  await button(page, "Fit districts").click();
  await expect(page.locator(".map-label.overview")).toHaveCount(3);
  await expect(page.locator(".compare-marker")).toHaveCount(2);
  await page.locator(".mobile-preview .solid").click();
  await expect(button(page, "Verify A, 831 Gale Dr")).toBeVisible();
  await button(page, "Change homes").click();
  await expect(
    page.getByRole("heading", { name: "Choose two homes" }),
  ).toBeVisible();
});

test("shared parcels have distinct markers and an accessible comparison, missing links fail closed", async ({
  page,
}) => {
  await page.goto("/?compare=dfde1891-6&compare=c34b517f-5");
  await expect(page.locator(".pair-subtitle")).toContainText(
    "share one county parcel",
  );
  await expect(page.locator(".result-type")).toHaveText([
    "Same",
    "Same",
    "Same",
  ]);
  const pins = page.locator(".compare-marker");
  await expect(pins).toHaveCount(2);
  const [a, b] = await pins.evaluateAll((rows) =>
    rows.map((d) => {
      const r = d.getBoundingClientRect();
      return [r.x, r.y];
    }),
  );
  expect(Math.hypot(b[0] - a[0], b[1] - a[1])).toBeGreaterThanOrEqual(36);
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(
    violations.map((v) => [
      v.id,
      v.nodes.map((n) => [n.target, n.failureSummary]),
    ]),
  ).toEqual([]);
  await page.goto("/?compare=west&compare=gone");
  await expect(
    page.getByText("Both homes must be in this snapshot."),
  ).toBeVisible();
  await expect(page.locator(".comparison,.detail")).toHaveCount(0);
});
