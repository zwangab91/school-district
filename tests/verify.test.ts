import test from "node:test";
import assert from "node:assert/strict";
import samples from "./fixtures/agency.json" with { type: "json" };
import { asParcel, rolls, type ParcelRow } from "../src/lib/parcels.ts";
import { compareRecords } from "../src/lib/verify.ts";
import {
  boardRecords,
  boundaryContacts,
  boundaryDocuments,
  boundaryRequest,
  currentSchoolYearStart,
  education,
  officials,
  schoolYearLabel,
} from "../src/lib/sources.ts";
import {
  counties,
  districts as catalog,
  gradeSources,
} from "../src/lib/districts.ts";

// Selected fields retrieved from the linked public services on 2026-12-28.
const scc = samples["43"];
const parcel = asParcel(scc.row as ParcelRow);
const read =
  (county: unknown, state: unknown, layer = rolls["43"].name) =>
  async (url: string) => {
    if (url.includes("services7.arcgis.com")) return state;
    if (url.endsWith("?f=json")) return { name: layer };
    return county;
  };
const county = scc.county.features[0].attributes;
const districts = scc.state.features;
test("each county links to its education authority and the statutory record", () => {
  assert.deepEqual(Object.keys(education).sort(), Object.keys(counties).sort());
  assert.deepEqual(
    Object.keys(boardRecords).sort(),
    Object.keys(counties).sort(),
  );
  for (const url of Object.values(boardRecords)) {
    const board = new URL(url);
    assert.equal(board.protocol, "https:");
    assert.match(board.hostname, /(\.gov$|^www\.(smcgov|acgov)\.org$)/);
  }
  assert.equal(
    new URL(officials.educationCode).searchParams.get("sectionNum"),
    "2600.",
  );
  const order = new URL(officials.boundaryOrders);
  assert.equal(order.hostname, "leginfo.legislature.ca.gov");
  assert.equal(order.searchParams.get("lawCode"), "EDC");
  assert.equal(order.searchParams.get("sectionNum"), "35765.");
  for (const [href, section] of [
    [officials.completion, "35530."],
    [officials.effectiveDate, "35534."],
    [officials.orderEvidence, "35766."],
    [officials.schoolYear, "37200."],
    [officials.residency, "48200."],
    [officials.residencyExceptions, "48204."],
    [officials.residencyEvidence, "48204.1."],
  ]) {
    const statute = new URL(href);
    assert.equal(statute.origin, "https://leginfo.legislature.ca.gov");
    assert.equal(statute.searchParams.get("lawCode"), "EDC");
    assert.equal(statute.searchParams.get("sectionNum"), section);
  }
  assert.equal(new URL(officials.taxAreas).hostname, "www.boe.ca.gov");
  for (const [url, section] of [
    [officials.filingContents, "54901."],
    [officials.filingOffices, "54902."],
  ]) {
    const law = new URL(url);
    assert.equal(law.origin, "https://leginfo.legislature.ca.gov");
    assert.equal(law.searchParams.get("lawCode"), "GOV");
    assert.equal(law.searchParams.get("sectionNum"), section);
  }
  assert.equal(
    officials.boeRecords,
    "https://www.boe.ca.gov/info/publicrecords.htm",
  );
  for (const office of Object.values(education))
    assert.equal(new URL(office.url).protocol, "https:");
  assert.equal(education["01"].url, "https://acoe.org/34593_3");
  assert.equal(
    education["07"].url,
    "https://www.cccoe.k12.ca.us/For-Districts/County-School-Districts/index.html",
  );
});

test("records requests point to county education offices and use parcel identifiers without assuming any district", () => {
  const offices: Record<string, string> = {
    "01": "acoe.org",
    "07": "www.cccoe.k12.ca.us",
    "21": "www.marinschools.org",
    "28": "napacoe.org",
    "38": "www.sfusd.edu",
    "41": "www.smcoe.org",
    "43": "www.sccoe.org",
    "48": "www.solanocoe.net",
    "49": "www.scoe.org",
  };
  assert.deepEqual(
    Object.keys(boundaryContacts).sort(),
    Object.keys(counties).sort(),
  );
  assert.deepEqual(
    Object.keys(boundaryContacts)
      .filter((c) => boundaryContacts[c].changes)
      .sort(),
    ["21", "28", "41", "43", "48", "49"],
  );
  for (const [code, contact] of Object.entries(boundaryContacts)) {
    assert.ok(contact.label && contact.hint);
    for (const link of [contact, contact.changes]) {
      if (!link) continue;
      const u = new URL(link.url);
      assert.equal(u.protocol, "https:");
      assert.equal(u.hostname, offices[code]);
      assert.equal(u.search, "");
    }
  }
  const request = boundaryRequest(parcel);
  assert.ok(request.includes(parcel.street));
  assert.ok(request.includes(parcel.city));
  assert.ok(request.includes("Santa Clara County, APN " + parcel.apn));
  assert.match(request, /K–5, 6–8 and 9–12/);
  assert.match(request, /board orders.*effective dates.*2600 and 35765/);
  assert.ok(!request.includes(parcel.area));
  for (const { district } of parcel.assignments)
    assert.ok(!request.includes(district.name));
  const marin = boundaryRequest({
    county: "21",
    apn: "006-121-19",
    zip: "",
    street: "25 Buena Vista",
    city: "San Anselmo",
  });
  assert.ok(
    marin.includes(
      "25 Buena Vista, San Anselmo, CA (Marin County, APN 006-121-19)",
    ),
  );
});
test("a boundary request follows the California school year across time zones, including the exact July rollover", () => {
  for (const [date, start] of [
    ["2026-07-01T06:59:59.999Z", 2025],
    ["2026-07-01T07:00:00Z", 2026],
    ["2027-01-01T12:00:00-06:00", 2026],
    ["2028-02-29T12:00:00+12:00", 2027],
    ["2028-07-01T14:30:00+08:00", 2027],
  ] as const)
    assert.equal(currentSchoolYearStart(new Date(date)), start);
  assert.equal(schoolYearLabel(2099), "2099–00");
  const request = boundaryRequest(parcel, 2027);
  assert.match(
    request,
    /2027–28 school year \(July 1, 2027 through June 30, 2028\)/,
  );
  assert.match(request, /approved changes and effective dates/);
  assert.doesNotMatch(request, /2026|Moreland|Campbell Union High/);
});
test("MCOE descriptions are county-specific and include their publishing page", () => {
  const urls = new Set<string>();
  const panels = new Set<string>();
  for (const district of Object.values(catalog)) {
    const files = boundaryDocuments(district);
    if (district.county !== "21" || district.cds === "4970862") {
      assert.equal(files, undefined);
      continue;
    }
    assert(files);
    for (const u of [files.description, files.map]) {
      assert.match(
        u,
        /^https:\/\/www\.marinschools\.org\/fs\/resource-manager\/view\/[0-9a-f-]+$/,
      );
      urls.add(u);
    }
    assert.match(files.office, /marin-county-school-districts#fs-panel-\d+$/);
    panels.add(files.office);
  }
  assert.equal(urls.size, 34);
  assert.equal(panels.size, 17);
  assert.match(boundaryDocuments(catalog["210185"])!.office, /33536$/);
  assert.match(gradeSources["4970862"], /petalumacityschools.org/);
  assert.match(gradeSources["4970920"], /srcschools.org/);
  assert.match(gradeSources["0175119"], /sunol.k12.ca.us/);
});
test("a parcel check requires the same identifier, site, tax area and roll", async () => {
  assert.equal(
    await compareRecords(parcel, read(scc.county, scc.state)),
    "match",
  );
  for (const changed of [
    { APN: "30740037" },
    { TRA: 10004 },
    { HOUSE_NUM: 833 },
    { UNIT_NUM: "3" },
    { CITY: "SAN JOSE" },
    { FEATURE: "X" },
    { SITUS_ZIP: "94040" },
  ]) {
    const change = { features: [{ attributes: { ...county, ...changed } }] };
    assert.equal(
      await compareRecords(parcel, read(change, scc.state)),
      "county",
    );
  }
  assert.equal(
    await compareRecords(
      parcel,
      read(scc.county, scc.state, "AIMS_PCLSRY2027"),
    ),
    "county",
  );
  assert.equal(
    await compareRecords(parcel, read({ features: [] }, scc.state)),
    "county",
  );
  assert.equal(
    await compareRecords(
      parcel,
      read(
        { features: [...scc.county.features, ...scc.county.features] },
        scc.state,
      ),
    ),
    "county",
  );
});
test("missing, extra, duplicate, reclassified and conflicting parent rows never match", async () => {
  for (const change of [
    [],
    [districts[0]],
    [districts[0], districts[0]],
    [...districts, districts[0]],
    ...[
      { PARENT: "False" },
      { TRA: "010004" },
      { D_CODE: "0063" },
      { DIST_TYPE: "04" },
      { CO: "38" },
      { DISTRICT: "MORELAND OLD" },
    ].map((x) => [
      { attributes: { ...districts[0].attributes, ...x } },
      districts[1],
    ]),
  ]) {
    assert.equal(
      await compareRecords(parcel, read(scc.county, { features: change })),
      "state",
    );
  }
});
test("failed and partial responses are unavailable", async () => {
  for (const data of [
    null,
    {},
    { error: { code: 500 } },
    { ...scc.state, exceededTransferLimit: true },
    { features: [{}] },
  ]) {
    assert.equal(
      await compareRecords(parcel, read(scc.county, data)),
      "unavailable",
    );
  }
  assert.equal(
    await compareRecords(parcel, async () => {
      throw new Error("offline");
    }),
    "unavailable",
  );
});
test("a closed San Francisco roll must match both years", async () => {
  const sf = samples["38"];
  const p = asParcel(sf.row as ParcelRow);
  const calls: string[] = [];
  assert.equal(
    await compareRecords(p, async (url) => {
      calls.push(url);
      return read(sf.county, sf.state)(url);
    }),
    "match",
  );
  assert.match(calls[1], /2025_Roll_Year/);
  assert.match(calls[2], /2026_Roll_Year/);
  assert.equal(
    await compareRecords(p, async (url) =>
      url === calls[2] ? { features: [] } : read(sf.county, sf.state)(url),
    ),
    "state",
  );
});
test("Solano checks the county school code and active status as well", async () => {
  const s = samples["48"];
  const p = asParcel(s.row as ParcelRow);
  assert.equal(await compareRecords(p, read(s.county, s.state)), "match");
  for (const change of [
    { d_school: "WNTRS" },
    { rollyear: 2025 },
    { status: "IN" },
    { situs: "NO" },
  ]) {
    const changed = {
      features: [
        { attributes: { ...s.county.features[0].attributes, ...change } },
      ],
    };
    assert.equal(await compareRecords(p, read(changed, s.state)), "county");
  }
});
