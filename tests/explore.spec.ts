import { test, expect, type Page } from "@playwright/test";
import samples from "./fixtures/agency.json" with { type: "json" };

function button(page: Page, name: string) {
  return page.getByRole("button", { name, exact: true });
}

async function search(page: Page, q: string) {
  const box = page.getByRole("combobox", { name: /Search address/ });
  await box.click();
  await box.fill(q);
}

test.beforeEach(async ({ page }) => {
  // Even with the property manager CDNs unavailable all records, map streets,
  // filters and saved items should work from the production build.
  await page.route(/^https:\/\//, (request) => request.abort());
  page.on("pageerror", (e) => {
    throw e;
  });
  await page.goto("/");
  await expect(page.locator(".map-label").first()).toBeVisible();
});

test("local enrollment rules are separated from a unified tax district", async ({
  page,
}) => {
  await page.goto("/?county=38&apn=0649016");
  const contact = page.locator(".detail .contact-row");
  await expect(page.locator(".detail .grade-name")).toHaveText(
    Array(3).fill("San Francisco Unified"),
  );
  await expect(contact).toHaveCount(1);
  await expect(contact).toContainText(
    "no geographic attendance areas for middle or high school",
  );
  for (const [label, path] of [
    ["Assignment policy", "/schools/enroll/student-assignment-policy"],
    ["School finder", "/schools/enroll/discover/school-finder"],
    [
      "Attendance areas",
      "/student-assignment-policy/tiebreakers/attendance-area",
    ],
  ]) {
    await expect(
      contact.getByRole("link", { name: new RegExp(label) }),
    ).toHaveAttribute("href", "https://www.sfusd.edu" + path);
  }
  await button(page, "Confirm district of residence").click();
  await expect(
    page
      .getByRole("dialog")
      .getByRole("link", { name: /SFUSD residency rules/ }),
  ).toHaveAttribute(
    "href",
    "https://www.sfusd.edu/schools/enroll/apply/requirements#32236-age-residency-and-health-requirements",
  );
  await page.goto("/?county=01&apn=52-1521-21");
  await expect(contact).toContainText("outside the district");
  await expect(
    contact.getByRole("link", { name: /School zones/ }),
  ).toHaveAttribute(
    "href",
    "https://www.berkeleyschools.net/admissions/find-your-busd-zone/",
  );
  await expect(contact).not.toContainText("San Francisco");
});

test("compare independently selectable grades on the same map", async ({
  page,
}) => {
  const level = page.locator(".level-toggle");
  await expect(level).toHaveCount(3);
  await expect(page.locator('.level-toggle[aria-pressed="true"]')).toHaveCount(
    3,
  );
  await expect(
    page.locator(".map-label").filter({ hasText: "Moreland" }),
  ).toBeVisible();
  expect(await page.locator(".map-label.upper").count()).toBeGreaterThan(0);
  const pins = await page.locator(".price-pin").count();
  await level.nth(2).click();
  await expect(page.locator(".map-label.upper")).toHaveCount(0);
  await level.nth(0).click();
  await expect(
    page.locator(".map-label").filter({ hasText: "Moreland" }),
  ).toBeVisible();
  await level.nth(1).click();
  await expect(page.locator(".map-label")).toHaveCount(0);
  await expect(page.locator(".price-pin")).toHaveCount(pins);
  await level.nth(2).click();
  await expect(
    page.locator(".map-label").filter({ hasText: "Moreland" }),
  ).toHaveCount(0);
  await expect(
    page.locator(".map-label").filter({ hasText: /Campbell.*High/ }),
  ).toBeVisible();
  await button(page, "Map key").click();
  await button(page, "Show all grade levels").click();
  await expect(page.locator('.level-toggle[aria-pressed="true"]')).toHaveCount(
    3,
  );
});

test("cards and outlines track visible grades, keyboard focus and single listing pins", async ({
  page,
}) => {
  const card = page.locator('[data-listing="west"]');
  const district = card.locator(".card-district");
  const pin = page.locator('.price-pin[data-home="west"]');
  const emphasized = page.locator(".map-label:not(.dim)");
  const toggle = page.locator(".level-toggle");
  await expect(district).toHaveText("Moreland+1");
  await card.locator(".card-open").focus();
  await expect(pin).toHaveClass(/active/);
  await expect(emphasized).toHaveCount(2);
  await expect(emphasized.filter({ hasText: "Moreland" })).toBeVisible();
  await expect(emphasized.filter({ hasText: /Campbell.*High/ })).toBeVisible();
  await toggle.nth(0).click();
  await toggle.nth(1).click();
  await expect(district).toHaveText("Campbell Union High");
  await expect(district).toHaveAccessibleName(/^Campbell Union High/);
  await expect(district).toHaveAccessibleDescription(
    /9–12.*Campbell Union High/,
  );
  await pin.hover();
  await expect(emphasized).toHaveCount(1);
  await expect(card).toHaveClass(/hovered/);
  await pin.focus();
  await expect(emphasized).toContainText("Campbell");
  await toggle.nth(2).click();
  await expect(district).toHaveText("School tax records");
  await toggle.nth(1).click();
  await expect(district).toHaveText("Moreland");
  await district.click();
  await expect(page.locator("dialog .grade-name")).toHaveText([
    "Moreland",
    "Moreland",
    "Campbell Union High",
  ]);
});

test("a price pin, property details, direct records and stable back navigation", async ({
  page,
}) => {
  const before = await page.locator(".price-pin").count();
  await page.locator(".price-pin[data-home=west]").click();
  await expect(page).toHaveURL(/home=west/);
  await expect(page.getByRole("heading", { name: /831 Gale/ })).toBeVisible();
  await expect(page.locator(".property-pin")).toHaveCount(1);
  await expect(page.locator(".price-pin")).toHaveCount(0);
  await expect(page.locator(".detail .grade-name")).toHaveText([
    "Moreland",
    "Moreland",
    "Campbell Union High",
  ]);
  await button(page, "Verify records").click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("30740036");
  await expect(dialog.locator(".boundary-check a").first()).toHaveAttribute(
    "href",
    /sccoe.org.*School-District-Locator/,
  );
  await dialog.getByText("What to ask the county").click();
  await expect(
    dialog.getByRole("link", { name: /County education records request/ }),
  ).toHaveAttribute(
    "href",
    "https://www.sccoe.org/depts/public-affairs/Pages/CPRA.aspx#headingTwo",
  );
  await expect(dialog.locator(".request")).toContainText(
    "Santa Clara County, APN 30740036",
  );
  await expect(
    dialog.getByRole("link", { name: /County board records/ }),
  ).toHaveAttribute(
    "href",
    /cob\.santaclaracounty\.gov.*public-meeting-body-records/,
  );
  await expect(
    dialog.getByRole("link", { name: /Education Code/ }),
  ).toHaveAttribute("href", /leginfo.legislature.ca.gov.*2600/);
  const county = new URL(
    (await dialog
      .getByRole("link", { name: /County parcel row/ })
      .getAttribute("href"))!,
  );
  expect(county.searchParams.get("where")).toBe("APN='30740036'");
  const state = new URL(
    (await dialog
      .getByRole("link", { name: /State district rows/ })
      .getAttribute("href"))!,
  );
  expect(state.searchParams.get("where")).toContain("TRA='010003'");
  await expect(dialog.locator(".grade-name").first()).toHaveAttribute(
    "href",
    /cde\.ca\.gov.*4369575/,
  );
  await expect(dialog.locator(".contact-row a").first()).toHaveAttribute(
    "href",
    /moreland\.org/,
  );
  await expect(
    dialog
      .locator(".contact-row")
      .first()
      .getByRole("link", { name: /School locator/ }),
  ).toHaveAttribute("href", /StudyID=162014/);
  await expect(
    dialog
      .locator(".contact-row")
      .last()
      .getByRole("link", { name: /School locator/ }),
  ).toHaveAttribute("href", /campbell-union-high\.schoolexplorerapp/);
  await page.keyboard.press("Escape");
  await button(page, "Back to results").click();
  await expect(page.locator(".price-pin")).toHaveCount(before);
  await expect(page).toHaveURL(/\/$/);
});

test("rental dates, unit evidence and mobile galleries survive unavailable photos", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 680 });
  await page.goto("/?home=83f36589-c");
  await expect(page.locator(".detail .rental-date")).toHaveText(
    "From Jan 2, 2027",
  );
  await expect(page.locator(".detail .district-summary")).toContainText(
    "doesn’t list unit 11 separately",
  );
  await expect(page.locator(".detail .trail")).toContainText("29917021");
  const cover = button(page, "Open photo gallery, 1 / 6");
  await cover.click();
  const photos = page.locator(".gallery-photos");
  const progress = photos.locator('[aria-live="polite"]');
  await expect(photos.locator(".photo-unavailable")).toBeVisible();
  await expect(progress).toHaveText("1 of 6");
  const swipe = async (x: number, y: number) => {
    await photos.dispatchEvent("touchstart", {
      touches: [{ identifier: 1, clientX: 230, clientY: 260 }],
    });
    await photos.dispatchEvent("touchend", {
      changedTouches: [{ identifier: 1, clientX: x, clientY: y }],
    });
  };
  await swipe(155, 375);
  await expect(progress).toHaveText("1 of 6");
  await swipe(85, 279);
  await expect(progress).toHaveText("2 of 6");
  await page.keyboard.press("ArrowLeft");
  await expect(progress).toHaveText("1 of 6");
  await photos.getByRole("button", { name: "Previous photo" }).click();
  await expect(progress).toHaveText("6 of 6");
  await page.keyboard.press("Escape");
  await expect(cover).toBeFocused();
});

test("address or APN lookup resolves a county record, never a nearby match", async ({
  page,
}) => {
  await search(page, "831 Gale Drive, Campbell CA 95008");
  await page.getByRole("option").filter({ hasText: "30740036" }).click();
  await expect(page.locator(".parcel-info")).toContainText("010-003");
  await expect(page).toHaveURL(/county=43&apn=30740036/);
  await page.reload();
  await expect(page.locator(".detail .grade-name")).toHaveText([
    "Moreland",
    "Moreland",
    "Campbell Union High",
  ]);
  await search(page, "APN 305-39-002");
  await page.getByRole("option").filter({ hasText: "200 Hollis Ave" }).click();
  await expect(page.locator(".parcel-info")).toContainText("30539002");
  await search(page, "831 Not A Known Street, San Mateo");
  await expect(page.getByText("No matching records")).toBeVisible();
  await expect(page.getByRole("option")).toHaveCount(0);
  await expect(
    page.getByRole("link", { name: /School district locator/ }),
  ).toHaveAttribute("href", /smcoe-cla\.maps\.arcgis/);
  await search(page, "499 Abbot Avenue, Daly City, CA 94014");
  await expect(
    page.getByRole("link", { name: /Jefferson Elementary street guide/ }),
  ).toHaveAttribute("href", /pdf#page=4$/);
  await page
    .locator(".manual-link")
    .getByText("Look up a tax rate area")
    .click();
  await expect(page.locator("dialog select")).toHaveValue("41");
});

test("district guide excerpts point to the original pages without proposing a property", async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 320, height: 650 });
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const address = "8 Brumiss Terrace, Daly City, CA 94014";
  await search(page, address);
  const excerpt = page.locator(".search-note .guide-reference");
  await expect(excerpt).toContainText("1 THROUGH 7 ODD (#8 IS SFUSD)");
  await expect(excerpt.getByRole("link")).toHaveAttribute(
    "href",
    /www\.jsd\.k12\.ca\.us.*\.pdf#page=5$/,
  );
  await expect(page.getByRole("option")).toHaveCount(0);
  await expect(excerpt).toBeInViewport();
  await button(page, "Copy address").click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toEqual(
    address,
  );
  await search(page, "499 Abbot Avenue, Daly City CA 94014");
  await expect(excerpt).toContainText("NOT ACCOUNTED FOR");
  await search(page, "225 Abbot Avenue, Daly City CA 94015");
  const parcel = page.getByRole("option").filter({ hasText: "003432090" });
  await expect(parcel).toContainText("ZIP unavailable in county record");
  await expect(page.locator(".search-note .guide-reference")).toHaveCount(0);
  await search(page, "225 Abbot Avenue, Daly City CA 94014");
  await expect(parcel).toContainText("ZIP unavailable in county record");
  await parcel.click();
  const guide = page.locator(".detail .guide-reference");
  await expect(guide).toContainText("1 THRU 489");
  await expect(guide.getByRole("link")).toHaveAttribute("href", /pdf#page=4$/);
  await page.goto("/?home=72846fa9-d");
  const addressRange = page.locator(".detail .guide-reference");
  await expect(addressRange).toContainText(
    "S Sunset Ave · 472–677 · side code B",
  );
  await addressRange.scrollIntoViewIfNeeded();
  await expect(addressRange.getByRole("link")).toHaveAttribute(
    "href",
    /\.pdf#page=23$/,
  );
  expect(
    await addressRange.evaluate((d) => d.scrollWidth <= d.clientWidth),
  ).toBe(true);
});

test("county forms are unfilled and users can copy exact APNs even without clipboard permission", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const dialog = page.getByRole("dialog");
  for (const [county, apn, url] of [
    ["38", "0649016", "https://sfplanninggis.org/pim/?pub=true"],
    ["01", "52-1521-21", "https://propinfo.acgov.org/"],
  ]) {
    await page.goto("/?county=" + county + "&apn=" + apn);
    await button(page, "Verify records").click();
    await expect(
      dialog.getByRole("link", { name: /County lookup/ }),
    ).toHaveAttribute("href", url);
    await dialog.getByRole("button", { name: "Copy APN" }).click();
    await expect(dialog.locator(".copy-apn")).toHaveText("APN copied");
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(apn);
  }
  await page.setViewportSize({ width: 320, height: 710 });
  await page.goto("/?county=43&apn=30740036");
  await page.evaluate(() =>
    Object.defineProperty(navigator, "clipboard", { value: undefined }),
  );
  await button(page, "Verify records").click();
  await expect(dialog).toContainText("directs families to the Assessor");
  await dialog.getByRole("button", { name: "Copy APN" }).click();
  await expect(dialog.locator(".manual-apn strong")).toHaveText("30740036");
  expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true,
  );
});

test("San Mateo unit records link to the county download and exact state rows", async ({
  page,
}) => {
  await search(page, "902 Peninsula Ave #201, San Mateo");
  await page.getByRole("option").filter({ hasText: "140300010" }).click();
  await expect(page.locator(".detail .grade-name")).toHaveText([
    "San Mateo-Foster City",
    "San Mateo-Foster City",
    "San Mateo Union High",
  ]);
  await button(page, "Verify records").click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("012-001");
  await expect(
    dialog.getByRole("link", { name: /Active Parcels ZIP/ }),
  ).toHaveAttribute("href", /SAN_MATEO_COUNTY_ACTIVE_PARCELS\.zip$/);
  await expect(
    dialog.getByRole("link", { name: /County download page/ }),
  ).toHaveAttribute("href", /www\.smcgov\.org\/tsd\/gis-data-download/);
  const state = new URL(
    (await dialog
      .getByRole("link", { name: /State district rows/ })
      .getAttribute("href"))!,
  );
  expect(state.searchParams.get("where")).toContain("TRA='012001'");
  await button(page, "Check tax records").click();
  await expect(dialog).toContainText("Couldn’t reach all records");
  await expect(dialog.locator(".grade-name")).toHaveCount(3);
});

test("a San Mateo rental separates manager details from the county parcel", async ({
  page,
}) => {
  await page.goto("/?home=55c4b93f-a");
  const property = page.locator(".detail");
  await expect(property).toContainText("3200 Countryside Dr #1");
  await expect(property).toContainText("doesn’t list unit 1 separately");
  await expect(property).toContainText("ZIP code comes from the listing");
  await expect(property.locator(".grade-name")).toHaveText([
    "San Mateo-Foster City",
    "San Mateo-Foster City",
    "San Mateo Union High",
  ]);
  await expect(property.locator(".trail")).toContainText("041263060");
  await expect(property.locator(".trail")).toContainText("012-009");
  await expect(
    property.getByRole("link", { name: /Check availability/ }),
  ).toHaveAttribute("href", /capitalrg\.appfolio\.com/);
});

test("a pasted query waits for its own result and discloses an unavailable ZIP", async ({
  page,
}) => {
  await search(page, "31 Gale Dr, Campbell");
  await expect(page.getByText("No matching records")).toBeVisible();
  await expect(page.getByRole("option")).toHaveCount(0);
  await search(page, "APN 30539002");
  await expect(
    page.getByRole("option").filter({ hasText: "200 Hollis Ave" }),
  ).toBeVisible();
  await search(page, "1969 California Street, San Francisco, CA 94109");
  await page.keyboard.press("Enter");
  const candidate = page.getByRole("option").filter({ hasText: "0649016" });
  await expect(candidate).toHaveAttribute("aria-selected", "true");
  await expect(candidate).toContainText("ZIP unavailable in county record");
  await expect(page).toHaveURL(/\/$/);
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/county=38&apn=0649016/);
  await search(page, "APN 30539002");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/county=43&apn=30539002/);
  await search(page, "0649 016");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/county=38&apn=0649016/);
});

test("a community with no rental samples leads to the local authority and a postal search only moves the map", async ({
  page,
}) => {
  await search(page, "Pescadero");
  await page
    .getByRole("option")
    .filter({ hasText: "Pescadero, CA" })
    .first()
    .click();
  await expect(
    page.getByRole("link", { name: /School district locator/ }),
  ).toHaveAttribute("href", /smcoe-cla\.maps\.arcgis/);
  await button(page, "Explore school districts").click();
  await expect(page.locator(".district-list")).toContainText(
    "La Honda-Pescadero Unified",
  );
  await button(page, "Look up a tax rate area").click();
  await expect(page.locator("dialog select")).toHaveValue("41");
  await page.keyboard.press("Escape");
  await search(page, "94025");
  await page.getByRole("option").filter({ hasText: "ZIP area" }).click();
  await expect(
    page.getByRole("combobox", { name: /Search address/ }),
  ).toHaveValue("94025");
  await expect(page.locator(".property-pin")).toHaveCount(0);
  await expect(page.locator(".parcel-info")).toHaveCount(0);
});

test("a Marin address points to both primary sources and a separate manual tax area search", async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 320, height: 735 });
  await context.grantPermissions(["clipboard-write", "clipboard-read"]);
  let sent = false;
  page.on("request", (req) => {
    if (
      req.url().includes("marincounty.gov") ||
      req.url().includes("/api/contra-costa")
    )
      sent = true;
  });
  await page.goto("/?county=21&apn=006-121-19");
  const property = page.locator(".detail");
  await expect(property).toContainText("25 Buena Vista");
  await expect(property).toContainText("October 2026 residence list");
  await expect(
    property.getByRole("link", { name: "District boundary guidance" }),
  ).toHaveAttribute(
    "href",
    "https://www.rossvalleyschools.org/about-rvsd/school-boundaries",
  );
  await expect(
    property.getByRole("link", { name: /Residence list · p. 30/ }),
  ).toHaveAttribute("href", /Revised1026\.pdf#page=30$/);
  await expect(
    property.getByRole("link", { name: /Registration guidance/ }),
  ).toHaveAttribute("href", /rossvalleyschools.org\/student-registration/);
  await expect(property.locator(".grade-name")).toHaveCount(0);
  await property.getByRole("button", { name: "Copy APN 006-121-19" }).click();
  await expect(property).toContainText("APN copied");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    "00612119",
  );
  await property.getByRole("button", { name: "Verify records" }).click();
  const dialog = page.getByRole("dialog");
  await expect(
    dialog.getByRole("link", { name: /Residence list · p. 30/ }),
  ).toHaveAttribute("href", /Revised1026\.pdf#page=30$/);
  await expect(
    dialog.getByRole("link", {
      name: /Boundary description.*Ross Valley Elementary/,
    }),
  ).toHaveAttribute(
    "href",
    /marinschools.org\/fs\/resource-manager\/view\/5d51ea86/,
  );
  await expect(
    dialog.getByRole("link", {
      name: /Boundary description.*Tamalpais Union High/,
    }),
  ).toHaveAttribute(
    "href",
    /marinschools.org\/fs\/resource-manager\/view\/3a4b3993/,
  );
  await expect(
    dialog.getByRole("link", { name: /Address row/ }),
  ).toHaveAttribute("href", /Situs_Address_Points.*00612119/);
  await expect(
    dialog.getByRole("link", { name: /Parcel row/ }),
  ).toHaveAttribute("href", /Parcels.*00612119/);
  await expect(
    dialog.getByRole("link", { name: /Open county bill lookup/ }),
  ).toHaveAttribute("href", "https://apps.marincounty.gov/TaxBillOnline");
  expect(await dialog.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(
    true,
  );
  await dialog.getByRole("button", { name: "Look up a tax rate area" }).click();
  await expect(dialog.locator("select")).toHaveValue("21");
  await dialog.getByLabel("Tax rate area", { exact: true }).fill("008-004");
  await button(page, "Find districts").click();
  await expect(dialog.locator(".tax-result")).toContainText(
    "doesn’t verify a particular property",
  );
  await expect(dialog.locator(".tax-result")).toContainText("Miller Creek");
  await page.keyboard.press("Escape");
  await expect(property.locator(".grade-name")).toHaveCount(0);
  await expect(property).toContainText("Unconfirmed");
  expect(await property.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(
    true,
  );
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain(
    "008004",
  );
  await page.goto("/?compare=21%3A006-121-19&compare=west");
  await expect(page.locator(".comparison")).toContainText(
    "Check the county bill",
  );
  await expect(page.locator(".pair-district")).toHaveCount(3);
  await expect(page.locator(".comparison")).not.toContainText("Miller Creek");
  expect(sent).toBe(false);
});

test("county coverage, manual TRA and split middle grades", async ({
  page,
}) => {
  await button(page, "Data sources").click();
  const dialog = page.getByRole("dialog");
  await dialog
    .getByRole("combobox", { name: "County", exact: true })
    .selectOption("07");
  await expect(dialog).toContainText("362,466 addresses");
  await expect(dialog).toContainText("check its current county bill");
  await expect(
    dialog.getByRole("link", { name: "Assessor parcel files" }),
  ).toHaveAttribute("href", /gis\.cccounty\.us\/Downloads\/Assessor\//);
  await dialog
    .getByRole("combobox", { name: "County", exact: true })
    .selectOption("41");
  await expect(dialog).toContainText("202,101 parcels");
  await expect(
    dialog.getByRole("link", { name: /School district locator/ }),
  ).toHaveAttribute("href", /smcoe-cla.maps.arcgis.com/);
  await dialog.getByRole("button", { name: "Look up a tax rate area" }).click();
  await dialog.getByLabel("Tax rate area", { exact: true }).fill("001-001");
  await button(page, "Find districts").click();
  await expect(dialog).toContainText("Menlo Park City Elementary");
  await expect(dialog).toContainText("Sequoia Union High");
  await dialog
    .getByRole("combobox", { name: "County", exact: true })
    .selectOption("49");
  await dialog.getByLabel("Tax rate area", { exact: true }).fill("138000");
  await button(page, "Find districts").click();
  await expect(dialog.locator(".grade-row").nth(1).locator("a")).toHaveText([
    "6 · Petaluma City Elementary",
    "7–8 · Petaluma Joint Union High",
  ]);
  await dialog.getByLabel("Tax rate area", { exact: true }).fill("999999");
  await button(page, "Find districts").click();
  await expect(dialog.getByRole("alert")).toBeVisible();
  await expect(dialog.locator(".grade-rows")).toHaveCount(0);
});

test("county descriptions, grade evidence and missing grades remain clear on phones", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await button(page, "Data sources").click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Look up a tax rate area" }).click();
  async function lookup(county: string, code: string) {
    await dialog
      .getByRole("combobox", { name: "County", exact: true })
      .selectOption(county);
    await dialog.getByLabel("Tax rate area", { exact: true }).fill(code);
    await button(page, "Find districts").click();
    await expect(dialog.locator(".tax-result h3").first()).toBeFocused();
    await expect(dialog.locator(".grade-rows")).toBeInViewport();
    expect(await dialog.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(
      0,
    );
  }
  await lookup("21", "008004");
  const docs = dialog.locator(".county-documents");
  await expect(docs).toContainText("Miller Creek Elementary");
  await expect(docs).toContainText("Dixie School District");
  const descriptions = docs.getByRole("link", { name: /Boundary description/ });
  await expect(descriptions).toHaveCount(2);
  await expect(descriptions.first()).toHaveAttribute(
    "href",
    /marinschools\.org.*34dd7bc6/,
  );
  await expect(descriptions.last()).toHaveAttribute(
    "href",
    /marinschools\.org.*6568ac01/,
  );
  await lookup("01", "012145");
  await expect(docs).toHaveCount(0);
  await expect(dialog.locator(".grade-row").last()).toContainText(
    "No confirmed entry",
  );
  await expect(dialog.locator(".grade-row").last().locator("a")).toHaveCount(0);
  await dialog.getByText("Check local grade coverage").click();
  await expect(
    dialog.getByRole("link", { name: /Local grade information/ }),
  ).toHaveAttribute("href", /sunol.k12.ca.us/);
});

test("filters, saved searches, saved homes and sorting persist as intended", async ({
  page,
}) => {
  await page.locator(".home-card .save-heart").first().click();
  await button(page, "Price").click();
  await page.getByPlaceholder("No max").fill("3500");
  await button(page, "Apply").click();
  const prices = () =>
    page
      .locator(".card-open")
      .evaluateAll((es) =>
        es.map((e) => Number(e.textContent?.replace(/\D/g, ""))),
      );
  expect((await prices()).every((n) => n <= 3500)).toBeTruthy();
  await button(page, "Sort by Top picks").click();
  await button(page, "Price (high to low)").click();
  const numbers = await prices();
  expect(numbers.length).toBeGreaterThan(2);
  expect(numbers).toEqual([...numbers].sort((a, b) => b - a));
  await button(page, "Save search").click();
  await page.getByLabel("Search name").fill("Campbell shortlist");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Save search" })
    .click();
  await page.reload();
  await button(page, "Saved 1 home and searches").click();
  await expect(page.locator(".saved-home")).toHaveCount(1);
  await button(page, "Searches (1)").click();
  await page
    .getByRole("button", { name: /Campbell shortlist/ })
    .first()
    .click();
  await expect(button(page, "Up to $3,500")).toBeVisible();
  await expect.poll(prices).toEqual(numbers);
  await button(page, "Beds & baths").click();
  await button(page, "5+").click();
  await button(page, "Apply").click();
  await expect(page.getByText("No matching rentals")).toBeVisible();
  await button(page, "Clear filters").click();
  await button(page, "Home type").click();
  await page.getByLabel("House", { exact: true }).check();
  await button(page, "Apply").click();
  await expect(page.locator(".card-open").first()).toContainText("$11,000");
});

test("location change, district-only mode and map controls", async ({
  page,
}) => {
  await search(page, "San Francisco");
  await page
    .getByRole("option")
    .filter({ hasText: "San Francisco, CA" })
    .first()
    .click();
  await expect(
    page.getByRole("heading", { name: "Rentals near San Francisco" }),
  ).toBeVisible();
  await expect(page.locator(".card-district").first()).toContainText(
    "San Francisco Unified",
  );
  await button(page, "For rent").click();
  await page.getByRole("button", { name: /Districts only/ }).click();
  await expect(page.locator(".price-pin")).toHaveCount(0);
  await page
    .locator(".district-option")
    .filter({ hasText: "San Francisco Unified" })
    .click();
  await expect(page.getByRole("dialog")).toContainText("San Francisco Unified");
  await button(page, "Show district on map").click();
  await button(page, "Expand map").click();
  await expect(page.locator(".side")).toBeHidden();
  await button(page, "Zoom in").click();
  await button(page, "Zoom out").click();
  await button(page, "Recenter map").click();
  await button(page, "Exit expanded map").click();
  await expect(page.locator(".side")).toBeVisible();
});

test("phone map, list, selected property and gallery", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await expect(page.locator(".layer-control")).toBeVisible();
  await page.getByRole("button", { name: /List \(/ }).click();
  await page.locator(".card-open").first().click();
  await expect(page.locator(".grade-rows")).toBeVisible();
  await page.getByRole("button", { name: /Open photo gallery/ }).click();
  await expect(page.locator("dialog")).toContainText("1 of 8");
  await page.keyboard.press("ArrowRight");
  await expect(page.locator("dialog")).toContainText("2 of 8");
  await button(page, "Close dialog").click();
  await button(page, "Map").click();
  await expect(page.locator(".property-pin")).toBeVisible();
  await button(page, "Details").click();
  await button(page, "Back to results").click();
  await expect(page.locator(".grid")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
});

test("on-demand checks hide disputed associations across views and tolerate offline agencies", async ({
  page,
}) => {
  const sample = samples["43"];
  let usage = 0;
  let outcome: "offline" | "disagree" | "match" = "offline";
  await page.route("https://*.arcgis.com/**", async (route) => {
    usage++;
    const url = new URL(route.request().url());
    expect(route.request().headers().referer).toBeUndefined();
    if (outcome === "offline") return route.abort();
    const data = url.host.startsWith("services7")
      ? outcome === "match"
        ? sample.state
        : { features: [sample.state.features[0]] }
      : url.pathname.endsWith("/query")
        ? sample.county
        : { name: "AIMS_PCLSRY2026" };
    await route.fulfill({
      json: data,
      headers: { "Access-Control-Allow-Origin": "*" },
    });
  });
  await page.locator(".price-pin[data-home=west]").click();
  await button(page, "Verify records").click();
  const dialog = page.getByRole("dialog");
  expect(usage).toBe(0);
  await button(page, "Check tax records").click();
  await expect(dialog.getByRole("status")).toContainText("Couldn’t reach");
  await expect(dialog.locator(".grade-name")).toHaveCount(3);
  outcome = "disagree";
  await button(page, "Check again").click();
  await expect(dialog.getByRole("status")).toContainText(
    "State district records differ",
  );
  await expect(dialog.locator(".grade-name")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page.locator(".detail .grade-name")).toHaveCount(0);
  await button(page, "Confirm district of residence").click();
  await expect(dialog.locator(".conflict-note")).toContainText(
    "records differ",
  );
  await expect(dialog).toContainText("APN 30740036");
  await expect(dialog).not.toContainText("Moreland");
  await page.keyboard.press("Escape");
  await button(page, "Back to results").click();
  const card = page.locator('[data-listing="west"] .card-district');
  await expect(card).toHaveText("Check records");
  await card.click();
  outcome = "offline";
  await button(page, "Check again").click();
  await expect(dialog.getByRole("status")).toContainText("Recheck unavailable");
  await expect(dialog.locator(".grade-name")).toHaveCount(0);
  outcome = "match";
  await button(page, "Check again").click();
  await expect(dialog.getByRole("status")).toContainText("Tax records matched");
  await expect(dialog.locator(".grade-name")).toHaveCount(3);
  await page.keyboard.press("Escape");
  await expect(card).toContainText("Moreland");
});
