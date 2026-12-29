import test from "node:test";
import assert from "node:assert/strict";
import { authorityHint, schoolTools } from "../src/lib/enrollment.ts";
import { alumReference, jeffersonReference } from "../src/lib/streetGuides.ts";
import { homes } from "../src/lib/homes.ts";
import { districts } from "../src/lib/districts.ts";

test("a San Mateo street guide quote stays separate from parcel results", () => {
  const q = (street: string, city = "Daly City") =>
    authorityHint(street + ", " + city)?.guide;
  const exception = q("8 Brumiss Terrace", "Daly City, CA 94014")!;
  assert.deepEqual(exception.excerpt, {
    zip: "94014",
    text: "1 THROUGH 7 ODD (#8 IS SFUSD)",
    caution: true,
  });
  assert.equal(new URL(exception.url).hash, "#page=5");
  assert(!exception.url.toLowerCase().includes("brumiss"));
  assert.equal(q("8 Brumiss Ter", "Daly City CA 95008"), undefined);
  assert.equal(q("8 Brumiss Ter", "San Francisco"), undefined);
  assert.equal(q("8 Brumiss Ct"), undefined);
  assert.equal(q("8 Brumiss Ter #14")?.excerpt, undefined);
  assert.equal(q("400 A Street")?.excerpt, undefined);
  assert.equal(q("225 Abbot Ave")?.excerpt?.text, "1 THRU 489");
  assert.equal(
    q("499 Abbot Avenue")?.excerpt?.text,
    "490 THROUGH 549 · NOT ACCOUNTED FOR",
  );
  assert.equal(q("824 Brunswick St")?.excerpt?.caution, true);
  assert.equal(q("825 Brunswick St")?.excerpt?.caution, false);
  assert.equal(q("21 Penhurst Ave")?.excerpt?.caution, true);
  assert.equal(q("22 Penhurst Avenue")?.excerpt?.caution, false);
  assert.equal(q("158 Tree View Dr")?.excerpt?.caution, true);
  assert.equal(q("159 Tree View Dr")?.excerpt, undefined);
  assert.equal(q("703 East Market Street")?.excerpt?.caution, true);
  assert.equal(q("703 West Market Street")?.excerpt, undefined);
  assert.equal(jeffersonReference("abbot ave", NaN)?.excerpt, undefined);
});
test("Alum Rock references preserve side, type and prefix and reject ZIP gaps and overlaps", () => {
  const p = homes.find((h) => h.apn === "48130025")!.parcel;
  const ref = alumReference(p)!;
  assert.deepEqual(ref, {
    page: 23,
    excerpt: {
      zip: "95116",
      caution: false,
      text: "S Sunset Ave · 472–677 · side code B",
    },
  });
  const read = (street: string, zip = "95116") =>
    alumReference({ ...p, situs: { ...p.situs, street }, zip });
  assert.equal(read("600 S SUNSET AVE #12")?.page, 23);
  for (const street of [
    "600 N SUNSET AV",
    "600 SUNSET AV",
    "600 S SUNSET CT",
    "854 S SUNSET AV",
    "600-630 S SUNSET AV",
    "600A S SUNSET AV",
    "318 S 34TH ST",
  ])
    assert.equal(read(street), undefined, street);
  assert.equal(read("15952 ALUM ROCK AV", "95127"), undefined);
  assert.equal(read("600 S SUNSET AV", "95122"), undefined);
  assert.equal(read("600 S SUNSET AV", ""), undefined);
  assert.equal(
    read("655 S 34TH ST")?.excerpt?.text,
    "S 34th St · 653–679 · side code O",
  );
  assert.equal(
    read("654 S 34TH ST")?.excerpt?.text,
    "S 34th St · 640–680 · side code E",
  );
  assert.equal(alumReference({ ...p, assignments: [] }), undefined);
  assert.equal(
    alumReference({ ...p, situs: { ...p.situs, city: "CAMPBELL" } }),
    undefined,
  );
  const tool = schoolTools(districts["430053"], p)[0];
  assert.deepEqual(tool.excerpt, ref.excerpt);
  assert.equal(new URL(tool.url).hash, "#page=23");
  assert(!tool.url.includes("600") && !tool.url.includes("95116"));
});
