import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

async function scan(page: Page) {
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(
    violations.map(({ id, nodes }) => [
      id,
      nodes.map((n) => [n.target, n.failureSummary]),
    ]),
  ).toEqual([]);
}

test.beforeEach(async ({ page }) => {
  await page.route(/^https:\/\//, (route) => route.abort());
  await page.goto("/");
  await expect(page.locator(".map-label").first()).toBeVisible();
});

test("keyboard users can skip the map, edit a filter and return to the same listing", async ({
  page,
}) => {
  await page.keyboard.press("Tab");
  const skip = page.getByRole("button", { name: "Skip to results" });
  await expect(skip).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("heading", { name: "Rentals near Campbell" }),
  ).toBeFocused();
  const price = page.getByRole("button", { name: "Price", exact: true });
  await price.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByPlaceholder("No min")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(price).toBeFocused();

  const card = page.locator(".card-open").nth(4);
  await card.focus();
  const address = (await card.getAttribute("aria-label"))!
    .split(",")[0]
    .slice(5);
  await page.keyboard.press("Enter");
  await expect(page.locator(".detail h1")).toBeFocused();
  await expect(page.locator(".detail h1")).toContainText(address);
  const verify = page.getByRole("button", { name: "Verify records" });
  await verify.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(verify).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(card).toBeFocused();
  await expect(card).toBeInViewport();
});

test("rental labels explain tax records and the property leads directly to the legal record", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const note = page.getByRole("button", { name: "Districts from tax records" });
  await note.click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText(
    "can differ from legal district boundaries",
  );
  await expect(
    dialog.getByRole("link", { name: /State guidance on tax areas/ }),
  ).toHaveAttribute("href", /boe\.ca\.gov\/proptaxes\/sprdcont/);
  await page.keyboard.press("Escape");
  await expect(note).toBeFocused();
  await page.goto("/?county=43&apn=30740036");
  const confirm = page.getByRole("button", {
    name: "Confirm district of residence",
  });
  await confirm.focus();
  await page.keyboard.press("Enter");
  await expect(dialog).toHaveAccessibleName("Confirm district of residence");
  await expect(dialog).toContainText("831 Gale Dr, Campbell");
  await expect(dialog).toContainText(
    "Tax records and maps can differ from legal boundaries",
  );
  await expect(
    dialog.getByRole("link", {
      name: /Santa Clara County Office of Education/,
    }),
  ).toHaveAttribute("href", /www\.sccoe\.org\/.*School-District-Locator/);
  await expect(
    dialog.getByRole("link", { name: /Education Code § 2600/ }),
  ).toHaveAttribute("href", /leginfo\.legislature\.ca\.gov.*2600/);
  await expect(
    dialog.getByRole("link", { name: /County committee meetings/ }),
  ).toHaveAttribute(
    "href",
    /www\.sccoe\.org\/executive-services\/countycommittee\/Pages\/Agenda-and-Minutes\.aspx$/,
  );
  await expect(dialog).toContainText("Check the final boundary order");
  await expect(dialog.getByRole("link", { name: /Evidence · §/ })).toHaveCount(
    0,
  );
  await dialog.getByText("Residency and enrollment rules").click();
  for (const [label, section] of [
    ["Residence", "48200"],
    ["Exceptions", "48204"],
    ["Evidence", "48204.1"],
  ]) {
    await expect(
      dialog.getByRole("link", { name: new RegExp(label + " · §") }),
    ).toHaveAttribute(
      "href",
      "https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?sectionNum=" +
        section +
        ".&lawCode=EDC",
    );
  }
  await dialog.getByText("Preview and copy a request").click();
  const year = dialog.getByRole("combobox", {
    name: "School year for this request",
  });
  const current = Number(await year.inputValue());
  await expect(dialog.locator(".request")).toContainText("July 1, " + current);
  await expect(
    dialog.getByRole("link", { name: /School year dates/ }),
  ).toHaveAttribute(
    "href",
    /leginfo\.legislature\.ca\.gov.*37200\.&lawCode=EDC$/,
  );
  await dialog.getByRole("button", { name: "Copy request" }).click();
  const request = await page.evaluate(() => navigator.clipboard.readText());
  expect(request).toContain("Santa Clara County, APN 30740036");
  expect(request).not.toContain("Moreland");
  await expect(
    dialog.getByRole("button", { name: "Copied", exact: true }),
  ).toBeVisible();
  const address = page.url();
  await year.selectOption(String(current + 1));
  await expect(dialog.locator(".request")).toContainText(
    "July 1, " + (current + 1) + " through June 30, " + (current + 2),
  );
  await dialog.getByRole("button", { name: "Copy request" }).click();
  const future = await page.evaluate(() => navigator.clipboard.readText());
  expect(future).toBe(await dialog.locator(".request").innerText());
  expect(future).not.toBe(request);
  expect(page.url()).toBe(address);
  await dialog.getByText("When does a boundary change take effect?").click();
  await expect(
    dialog.getByRole("link", { name: /Effective date · §/ }),
  ).toHaveAttribute("href", /35534\.&lawCode=EDC$/);
  await expect(
    dialog.getByRole("link", { name: /Where filed · §/ }),
  ).toHaveAttribute("href", /54902\.&lawCode=GOV$/);
  await expect(
    dialog.getByRole("link", { name: /State records request/ }),
  ).toHaveAttribute("href", "https://www.boe.ca.gov/info/publicrecords.htm");
  await scan(page);
  await page.keyboard.press("Escape");
  await expect(confirm).toBeFocused();
  await expect(page.locator(".detail .grade-name")).toHaveText([
    "Moreland",
    "Moreland",
    "Campbell Union High",
  ]);
  await confirm.click();
  await dialog.getByText("Preview and copy a request").click();
  await expect(year).toHaveValue(String(current));
});

test("an unchecked property has the same direct residence path on a narrow phone", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  let outgoing = 0;
  page.on("request", (req) => {
    if (/cccoe|contra-?costa|legislature\.ca\.gov/.test(req.url())) outgoing++;
  });
  await page.goto("/?home=e7f04fbb-e");
  await page
    .getByRole("button", { name: "Confirm district of residence" })
    .click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("APN 019-600-073-1");
  await expect(
    dialog.getByRole("link", { name: /Contra Costa County Office/ }),
  ).toHaveAttribute("href", /County-School-Districts\/index.html/);
  await dialog.getByText("Preview and copy a request").click();
  await expect(dialog.locator(".request")).toContainText("366 Roundhill Dr");
  await dialog
    .getByRole("combobox", { name: "School year for this request" })
    .selectOption({ index: 3 });
  await dialog.getByText("When does a boundary change take effect?").click();
  await dialog.getByText("Residency and enrollment rules").click();
  await expect(
    dialog.getByRole("link", { name: /Evidence · §/ }),
  ).toBeVisible();
  expect(await dialog.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(
    0,
  );
  expect(outgoing).toBe(0);
  await scan(page);
});

test("map, search results and parcel evidence pass automated accessibility checks", async ({
  page,
}) => {
  test.setTimeout(60000);
  await scan(page);
  await page.locator(".layer-name").click();
  await scan(page);
  await page.keyboard.press("Escape");
  await expect(page.locator(".layer-name")).toBeFocused();
  await page.locator(".home-card .save-heart").first().click();
  await page
    .getByRole("button", { name: "School district", exact: true })
    .click();
  await expect(page.locator(".district-menu button")).toHaveCount(166);
  await expect(
    page
      .locator(".district-menu button")
      .filter({ hasText: "Livermore Valley" }),
  ).toContainText("Alameda & Contra Costa");
  await scan(page);
  await page.keyboard.press("Escape");
  await page.locator(".card-open").first().click();
  await scan(page);
  await page.getByRole("button", { name: "Verify records" }).click();
  await scan(page);
});

test("district residence and county document links are accessible on a small phone", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  let officeRequests = 0;
  page.on("request", (r) => {
    if (r.url().includes("marinschools.org")) officeRequests++;
  });
  await page.setViewportSize({ width: 320, height: 735 });
  await page.goto("/?county=21&apn=006-121-19");
  await expect(page.locator(".residence-reference")).toBeVisible();
  await scan(page);
  const residence = page.getByRole("button", {
    name: "Confirm district of residence",
  });
  await residence.click();
  await expect(page.locator("dialog .county-documents")).toContainText(
    "Marin County boundary records",
  );
  await expect(page.locator("dialog .residence-reference")).toContainText(
    "Ross Valley School District",
  );
  await expect(page.locator("dialog .grade-name")).toHaveCount(0);
  await scan(page);
  await page.keyboard.press("Escape");
  await expect(residence).toBeFocused();
  await page.getByRole("button", { name: "Verify records" }).click();
  await expect(page.locator(".county-documents")).toBeVisible();
  const dialog = page.getByRole("dialog");
  await dialog.getByText("What to ask the county").click();
  const request = await dialog.locator(".request").innerText();
  expect(request).toContain("Marin County, APN 006-121-19");
  await dialog.getByRole("button", { name: "Copy request" }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    request,
  );
  await expect(
    dialog.getByRole("link", { name: /County education records form/ }),
  ).toHaveAttribute(
    "href",
    "https://www.marinschools.org/public-records-request2/public-records-request-form",
  );
  await expect(
    dialog.getByRole("link", { name: /Board orders/ }),
  ).toHaveAttribute("href", /leginfo\.legislature\.ca\.gov.*35765/);
  expect(await dialog.evaluate((e) => e.scrollWidth - e.clientWidth)).toBe(0);
  expect(officeRequests).toBe(0);
  await scan(page);
});

test("narrow phones keep grade controls, filters and the results list accessible", async ({
  page,
}) => {
  test.setTimeout(60000);
  await page.setViewportSize({ width: 320, height: 568 });
  await page.reload();
  await expect(page.locator(".map-label").first()).toBeVisible();
  const fits = async () => {
    const clipped = await page
      .locator(
        ".filter-trigger, .filter-trigger span, .steps button, .level-toggle, .filters",
      )
      .evaluateAll((items) =>
        items
          .filter((item) => item.scrollWidth > item.clientWidth + 1)
          .map((item) => item.textContent),
      );
    expect(clipped).toEqual([]);
  };
  await fits();
  await scan(page);
  await page.locator(".layer-name").click();
  await scan(page);
  await page.locator(".source-options button").last().click();
  await fits();
  await scan(page);
  const filters = page.getByRole("button", { name: "Filters", exact: true });
  await filters.click();
  const sheet = page.getByRole("dialog");
  await expect(sheet).toBeFocused();
  await fits();
  await scan(page);
  await page.keyboard.press("Shift+Tab");
  await expect(sheet.getByRole("button", { name: "Apply" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(
    sheet.getByRole("button", { name: "Close filter" }),
  ).toBeFocused();
  await sheet.getByPlaceholder("No min").fill("3600");
  await sheet.getByPlaceholder("No max").fill("3500");
  await expect(sheet.getByRole("button", { name: "Apply" })).toBeDisabled();
  await sheet.getByPlaceholder("No min").fill("2000");
  await sheet.getByRole("button", { name: "Apply" }).click();
  await fits();
  await page.getByRole("button", { name: /List \(/ }).click();
  await expect(page.locator(".card-open").first()).toBeVisible();
  await fits();
  await scan(page);
  await page.getByRole("button", { name: "For rent", exact: true }).click();
  await sheet.getByRole("button", { name: /Districts only/ }).click();
  await fits();
  await page.getByRole("button", { name: "Filter by school district" }).click();
  await expect(
    sheet.getByRole("heading", { name: "School tax district" }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Map", exact: true }).click();
  await fits();
});
