import { test } from "node:test";
import assert from "node:assert/strict";
import { districts } from "../src/lib/districts.ts";
import { districtSite } from "../src/lib/sources.ts";
import { homes } from "../src/lib/homes.ts";
import {
  authorityHint,
  districtLinks,
  schoolTools,
} from "../src/lib/enrollment.ts";
import tools from "../src/data/locators.json" with { type: "json" };

test("school tools belong to active education agencies and expose no parcel data", () => {
  const active = new Set(Object.values(districts).map((d) => d.cds));
  for (const id of [...Object.keys(districtLinks), ...Object.keys(tools)])
    assert(active.has(id));
  for (const d of Object.values(districts)) {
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
