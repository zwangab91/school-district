import { test } from "node:test";
import assert from "node:assert/strict";
import {
  bandComparison,
  homesTarget,
  resolveSelection,
  selectionURL,
  comparisonFrame,
  type Compared,
  type Pair,
} from "../src/lib/comparison.ts";
import { detailId, rentalDetail } from "../src/lib/saved.ts";
import { assignments } from "../src/lib/districts.ts";
import { inside } from "../src/lib/homes.ts";
import { box, comparePins, touches } from "../src/map/packing.ts";
import type { ReadFile } from "../src/lib/parcels.ts";
import samples from "./fixtures/agency.json" with { type: "json" };

const west = rentalDetail("west")!;
const cielo = rentalDetail("cielo")!;
const pair: Pair = [west, cielo];
const rows = pair.map((detail, i): Compared => ({
  label: i ? "B" : "A",
  detail,
  street: detail.parcel.street,
  withheld: false,
}));

test("comparison links specify two unique records and omit search and storage state", async () => {
  const link = selectionURL("https://example.org/?home=west&tracking=1", pair);
  assert.equal(link.search, "?compare=west&compare=cielo");
  const parsed = await resolveSelection(link.searchParams);
  assert(Array.isArray(parsed));
  assert.deepEqual(parsed.map(detailId), ["west", "cielo"]);
  const read: ReadFile = async <T>(path: string) => {
    const row = samples["43"].row;
    return (path.includes("apn-") ? [[row[1], 0]] : [row]) as T;
  };
  const mixed = await resolveSelection(
    new URLSearchParams("compare=43%3A30740036&compare=cielo"),
    read,
  );
  assert(Array.isArray(mixed));
  assert.equal(mixed[0].home, undefined);
  assert.deepEqual(mixed.map(detailId), ["43:30740036", "cielo"]);
  assert.equal(
    selectionURL(link.href, mixed).search,
    "?compare=43%3A30740036&compare=cielo",
  );
  assert.equal(
    selectionURL(link.href, mixed[0]).search,
    "?county=43&apn=30740036",
  );
  assert.equal(selectionURL(link.href, null).search, "");
  for (const query of [
    "compare=cielo",
    "compare=west&compare=west",
    "compare=west&compare=gone",
    "compare=west&compare=cielo&home=west",
    "compare=west&compare=cielo&compare=43:30740036",
    "compare=west&compare=43:30740037",
    "home=cielo&apn=30740036",
    "home=west&home=cielo",
    "home=43:30740036",
    "county=43&county=49&apn=30740036",
  ]) {
    assert.equal(
      await resolveSelection(new URLSearchParams(query), read),
      undefined,
      query,
    );
  }
});

test("comparisons use the official district ID for each grade, including split middle grades", () => {
  assert.equal(bandComparison(rows, "primary").outcome, "different");
  assert.equal(bandComparison(rows, "middle").outcome, "different");
  assert.equal(bandComparison(rows, "high").outcome, "same");
  const withRows = (c: string, areas: string[]) =>
    rows.map((row, i) => ({
      ...row,
      detail: {
        parcel: { ...row.detail.parcel, assignments: assignments(c, areas[i]) },
      },
    }));
  const sonoma = withRows("49", ["138000", "136001"]);
  assert.equal(bandComparison(sonoma, "primary").outcome, "different");
  assert.equal(bandComparison(sonoma, "middle").outcome, "overlap");
  assert.equal(bandComparison(sonoma, "high").outcome, "same");
  const gaps = withRows("01", ["012145", "012145"]);
  assert.equal(bandComparison(gaps, "high").outcome, "incomplete");
  assert.equal(bandComparison(gaps, "primary").outcome, "same");
});
test("disputed records have no comparison result and cannot expand the map to a disputed district", () => {
  const removed = rows.map((r) => ({ ...r, withheld: true }));
  assert.equal(bandComparison(removed, "high").outcome, "incomplete");
  assert.deepEqual(
    bandComparison([removed[0], rows[1]], "primary").cells[0],
    [],
  );
  assert.equal(
    comparisonFrame(removed, ["primary", "middle", "high"]),
    undefined,
  );
  assert.equal(comparisonFrame(rows, []), undefined);
  const homes = homesTarget(pair),
    districts = comparisonFrame(rows, ["primary"]);
  assert(districts && "bounds" in districts && "bounds" in homes);
  for (const p of pair) {
    assert(inside(p.parcel.point, homes.bounds));
    assert(inside(p.parcel.point, districts.bounds));
  }
});

test("letter markers stay separate even for shared parcels and never cover the two points", () => {
  const controls = [box(160, 40, 260, 60), box(250, 390, 90, 70)];
  for (const [x, y] of [
    [150, 180],
    [150, 156],
    [150, 200],
    [0, 10],
    [310, 417],
    [280, 403],
  ]) {
    const sites = [
      { x: 150, y: 180, item: "A" },
      { x, y, item: "B" },
    ];
    if (x !== 150) sites[0] = { x, y, item: "A" };
    const pins = comparePins(sites, { x: 320, y: 430 }, [...controls]);
    const [a, b] = pins.map((p) => box(p.x, p.y, 36, 36));
    assert(!touches(a, b));
    assert.deepEqual(
      pins.map((p) => p.tip),
      sites.map((s) => [s.x, s.y]),
    );
    for (const p of [a, b]) {
      assert(p.left >= 0 && p.top >= 0 && p.right <= 320 && p.bottom <= 430);
      assert(!controls.some((c) => touches(p, c)));
      assert(!sites.some((s) => touches(p, box(s.x, s.y, 7, 7), 2)));
    }
  }
});
