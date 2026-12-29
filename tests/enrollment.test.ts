import { test } from "node:test";
import assert from "node:assert/strict";
import { districts } from "../src/lib/districts.ts";
import { districtSite } from "../src/lib/sources.ts";
import { homes } from "../src/lib/homes.ts";
import {
  authorityHint,
  districtLinks,
  districtResource,
  placementNote,
  schoolTools,
} from "../src/lib/enrollment.ts";
import tools from "../src/data/locators.json" with { type: "json" };

test("school tools belong to active education agencies and expose no parcel data", () => {
  const active = new Set(Object.values(districts).map((d) => d.cds));
  assert.deepEqual(new Set(Object.keys(districtLinks)), active);
  for (const id of [...Object.keys(districtLinks), ...Object.keys(tools)])
    assert(active.has(id));
  for (const d of Object.values(districts)) {
    const entries = [districtResource(d.cds)!, ...schoolTools(d)];
    for (const field of ["label", "url"] as const)
      assert.equal(
        new Set(entries.map((t) => t[field])).size,
        entries.length,
        d.name + " " + field,
      );
    for (const link of [
      districtLinks[d.cds] ?? districtSite(d),
      ...schoolTools(d).map((l) => l.url),
    ]) {
      const url = new URL(link);
      assert.equal(url.protocol, "https:");
      assert.doesNotMatch(link, /address=|apn=|greatschools|zillow|redfin/i);
    }
  }
  for (const h of homes)
    for (const { district } of h.parcel.assignments)
      assert(districtLinks[district.cds]);
  const sj = schoolTools(districts["430165"]);
  assert.deepEqual(
    sj.map((t) => t.label),
    ["2026–27 locator", "2027–28 locator"],
  );
  assert.notEqual(sj[0].url, sj[1].url);
});

test("a district tool stays distinct from the district or county contact", () => {
  assert.equal(districtResource("__proto__"), undefined);
  for (const [id, name] of [
    ["4970722", "www.scoe.org"],
    ["4970813", "www.scoe.org"],
  ]) {
    const link = districtResource(id)!;
    assert.equal(link.label, "County directory");
    assert.equal(new URL(link.url).hostname, name);
    assert(new URL(link.url).hash);
  }
  for (const cds of ["0761739", "4369518", "4369609", "4373387", "5071217"]) {
    const d = Object.values(districts).find((d) => d.cds === cds)!;
    const [locator] = schoolTools(d);
    assert.equal(locator.label, "School locator");
    assert.notEqual(locator.url, districtLinks[cds]);
    assert.equal(
      new URL(locator.url).hostname,
      new URL(districtLinks[cds]).hostname,
    );
  }
});

test("local placement caveats stay with their district sources", () => {
  assert.equal(placementNote("__proto__"), undefined);
  assert.equal(placementNote("4369575"), undefined);
  assert.match(placementNote("4369393")!, /special enrollment/);
  assert.match(placementNote("4369401")!, /only official source/);
  assert.match(placementNote("2165482")!, /Larkspur Landing/);
  assert.match(tools["2165482"][0].url, /tamdistrict.org.*cities-in-the-tuhsd/);
  assert.match(placementNote("0161143")!, /outside the district/);
  assert.match(placementNote("0175093")!, /Dublin/);
  assert.match(placementNote("4369468")!, /Santa Clara County Office/);
  assert.equal(
    districtResource("4369468")!.url,
    "https://www.fuhsd.org/departments/enrollment#fsEl_39355",
  );
  assert.equal(
    tools["4369468"][0].url,
    "https://residency.school/v2/fuhsd/map",
  );
  assert.match(placementNote("3868478")!, /no geographic attendance areas/);
  assert.equal(
    districtResource("0161176")!.url,
    "https://fremontunified.org/enroll",
  );
  assert.equal(
    new URL(tools["0161176"][0].url).searchParams.get("appid"),
    "14e0706cb08a429180c9b35c958afb95",
  );
  assert.match(placementNote("0161176")!, /no designated school/);
});

test("street shortcuts open the reviewed page of the original district PDF", () => {
  for (const [id, apn, page] of [
    ["010042", "98-359-2-4", 21],
    ["430053", "48130025", 23],
  ] as const) {
    const p = homes.find((h) => h.apn === apn)!.parcel;
    const d = districts[id];
    assert.equal(new URL(schoolTools(d, p)[0].url).hash, "#page=" + page);
    assert.equal(new URL(schoolTools(d)[0].url).hash, "");
    assert.equal(new URL(schoolTools(d, homes[0].parcel)[0].url).hash, "");
  }
});
test("city hints route to authorities without returning districts or prefilling a remote query", () => {
  const help = authorityHint("225 Abbot Ave, Daly City, CA 94014")!;
  assert.deepEqual(Object.keys(help).sort(), ["county", "guide"]);
  assert.equal(help.county, "41");
  assert.equal(new URL(help.guide!.url).hash, "#page=4");
  assert.equal(new URL(help.guide!.url).hostname, "www.jsd.k12.ca.us");
  assert(!help.guide!.url.includes("225"));
  assert.equal(authorityHint("225 Unknown St, Daly City")?.guide, undefined);
  assert.equal(authorityHint("123 Main Street, Walnut Creek")?.county, "07");
  assert.equal(authorityHint("123 Main Street, Tiburon")?.county, "21");
  assert.equal(
    authorityHint("123 Main Street, South San Francisco")?.county,
    "41",
  );
  assert.equal(authorityHint("123 Main Street, San Francisco")?.county, "38");
  assert.equal(authorityHint("123 Main Street, Mountain View"), undefined);
  assert.equal(authorityHint("123 Main Street, American Canyon")?.county, "28");
  assert.equal(authorityHint("Daly City"), undefined);
});
