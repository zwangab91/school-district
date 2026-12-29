import { test } from "node:test";
import assert from "node:assert/strict";
import {
  readSavedIds,
  readSavedSearches,
  resolveDetail,
  detailId,
} from "../src/lib/saved.ts";
import { initialState, homesById } from "../src/lib/homes.ts";
import { openingSearch } from "../src/lib/mapLink.ts";
import samples from "./fixtures/agency.json" with { type: "json" };
import type { ReadFile } from "../src/lib/parcels.ts";

test("only identifiers from current listings and qualified parcel IDs survive loading", () => {
  const ids = ["west", "43:30740036", "38:0649016", "01:52-1521-21"];
  assert.deepEqual(
    readSavedIds([
      ...ids,
      null,
      undefined,
      "west",
      "gone",
      42,
      "01:",
      "43:1/23",
      "07:000123",
      "43:30740036",
      ["43:30740036"],
      { id: "west" },
    ]),
    ids,
  );
});
test("saved parcel lookup requires the exact county and raw parcel number", async () => {
  const row = samples["43"].row;
  const read: ReadFile = async <T>(path: string) =>
    (path.includes("apn-") ? [[row[1], 0]] : [row]) as T;
  const home = await resolveDetail("west", read);
  assert.equal(home?.home, homesById.get("west"));
  assert.equal(detailId(home!), "west");
  const property = await resolveDetail("43:30740036", read);
  assert(property);
  assert.equal(detailId(property), "43:30740036");
  assert.equal(property.home, undefined);
  assert.equal(property.parcel.assignments[0].district.name, "Moreland");
  assert.equal(await resolveDetail("43:307-40-036", read), undefined);
  assert.equal(await resolveDetail("01:30740036", read), undefined);
  assert.equal(await resolveDetail("unknown", read), undefined);
});
test("old district searches retain a custom camera and refresh their recenter bounds", () => {
  const expected = openingSearch(
    new URLSearchParams("district=4369419&grades=K-5,9-12"),
  );
  const old = openingSearch(new URLSearchParams("district=4369419&grades=K-5"));
  const camera = {
    center: [-122, 37.3],
    bounds: [-122.1, 37.2, -121.9, 37.4],
    zoom: 12,
  };
  const [restored] = readSavedSearches([
    { ...expected, id: "a", name: "My district", camera, area: old.area },
  ]);
  assert.notDeepEqual(old.area.target, expected.area.target);
  assert.deepEqual(restored.area.target, expected.area.target);
  assert.deepEqual(restored.camera, camera);
});

test("bad storage data cannot restore invalid map coordinates or district filters", () => {
  const saved = { ...initialState, id: "a", name: "My area" };
  const invalid = [
    { ...saved, outlines: "bogus" },
    { ...saved, area: { ...saved.area, county: "45" } },
    {
      ...saved,
      area: { ...saved.area, target: { bounds: [-121, 36, -125, 40] } },
    },
    { ...saved, levels: { primary: true } },
    { ...saved, levels: ["not-a-level"] },
    { ...saved, camera: { bounds: [1, 2, 3, 4], zoom: 9 } },
    { ...saved, filters: { ...saved.filters, district: "unlisted" } },
    { ...saved, filters: { ...saved.filters, types: [null] } },
    { ...saved, filters: {} },
    undefined,
    null,
    1,
    "area",
  ];
  assert.deepEqual(readSavedSearches([saved, ...invalid]), [saved]);
  const prior: Partial<typeof saved> = { ...saved };
  delete prior.outlines;
  assert.deepEqual(readSavedSearches([prior]), [{ ...saved, outlines: "tax" }]);
});
