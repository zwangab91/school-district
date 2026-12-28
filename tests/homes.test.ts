import { test } from "node:test";
import assert from "node:assert/strict";
import {
  matches,
  initialFilters,
  sorted,
  homes,
  homeTypes,
  inside,
  initialArea,
  places,
} from "../src/lib/homes.ts";
import cameras from "../src/data/navigation.json" with { type: "json" };
import { zipArea } from "../src/lib/navigation.ts";
import { parcelRecord, stateRecord } from "../src/lib/sources.ts";
import { rolls } from "../src/lib/parcels.ts";

test("cities, towns, communities and postal navigation have distinct search labels", () => {
  assert.equal(places.length, 223);
  assert.equal(new Set(places.map((p) => p.label)).size, places.length);
  assert.equal(
    places.filter((p) => p.kind === "City" || p.kind === "Town").length,
    101,
  );
  assert.equal(places.filter((p) => p.kind === "Community").length, 121);
  assert.equal(new Set(places.map((p) => p.county).filter(Boolean)).size, 9);
  assert.equal(
    places.find((p) => p.label === "Mountain View, CA")?.county,
    "43",
  );
  assert.equal(
    places.find((p) => p.label === "Mountain View, Contra Costa County")
      ?.county,
    "07",
  );
  assert.equal(Object.keys(cameras.zips).length, 302);
  for (const zip of Object.keys(cameras.zips)) {
    const area = zipArea(zip);
    assert(area && !("county" in area));
    assert(inside(area.target.center, [-123.67, 36.83, -121.17, 38.96]));
  }
  assert.equal(zipArea("94025")?.label, "94025");
  for (const q of ["00000", "9402", "94025x", "__proto__"])
    assert.equal(zipArea(q), undefined);
});

test("every rental has an identifiable source and district records independent of listing claims", () => {
  assert.equal(homes.length, 130);
  assert.equal(new Set(homes.map((h) => h.id)).size, homes.length);
  for (const h of homes) {
    assert.equal(h.parcel.apn, h.apn);
    assert.equal(h.parcel.county, h.county);
    assert(h.parcel.assignments.length >= 1);
    assert(homeTypes.includes(h.type));
    assert.equal(new URL(h.url).protocol, "https:");
    assert(
      h.photos.length > 0 &&
        h.photos.every((url) => new URL(url).protocol === "https:"),
    );
    assert(parcelRecord(h.parcel).startsWith(rolls[h.county].url));
    assert.equal(
      new URL(stateRecord(h.county, h.parcel.area)).hostname,
      "services7.arcgis.com",
    );
    assert(h.price > 0 && h.sqft > 0 && h.baths > 0 && h.beds >= 0);
  }
});

test("multiple grade combinations and inclusive filter endpoints", () => {
  const h = homes.find((h) => h.id === "west")!;
  assert.equal(matches(h, { ...initialFilters, district: "430096" }), true);
  assert.equal(matches(h, { ...initialFilters, district: "430133" }), true);
  assert.equal(matches(h, { ...initialFilters, district: "430063" }), false);
  assert.equal(
    matches(h, {
      ...initialFilters,
      min: 3195,
      max: 3195,
      beds: 1,
      baths: 1,
      types: ["House", "Apartment"],
    }),
    true,
  );
  assert.equal(matches(h, { ...initialFilters, beds: 0 }), false);
  assert.equal(matches(h, { ...initialFilters, beds: 2 }), false);
  assert.equal(matches(h, { ...initialFilters, baths: 2 }), false);
  assert.equal(matches(h, { ...initialFilters, min: 3200 }), false);
  assert.equal(matches(h, { ...initialFilters, types: ["House"] }), false);
  const h2 = homes.find((h) => h.beds === 3)!;
  assert(matches(h2, { ...initialFilters, beds: 2 }));
  assert(!matches(h2, { ...initialFilters, beds: 2, exact: true }));
  assert(matches(h2, { ...initialFilters, beds: 3, exact: true }));
  assert.deepEqual(
    sorted(homes, "Price (low to high)").map((h) => h.price),
    homes.map((h) => h.price).sort((a, b) => a - b),
  );
  if ("bounds" in initialArea.target)
    assert(inside(h.point, initialArea.target.bounds));
});
