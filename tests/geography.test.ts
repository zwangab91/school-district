import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { unpackData } from "../src/lib/data.ts";
import {
  counties,
  districts,
  districtOptions,
  districtGroup,
  allLevels,
  assignments,
  visibleAssignments,
} from "../src/lib/districts.ts";
import {
  homesById,
  districtArea,
  districtFrame,
  assignmentFrame,
  union,
} from "../src/lib/homes.ts";
import {
  drawings,
  layerGrades,
  overlappingLayers,
  styleFor,
} from "../src/map/areas.ts";
import { regionalBounds } from "../src/map/archive.ts";
import { districtLink, openingSearch } from "../src/lib/mapLink.ts";
import {
  educationMap,
  educationRecord,
  mappedAgencies,
  matchesAreaOutline,
  matchesEducationRecord,
  unpackRegions,
} from "../src/lib/geography.ts";

async function asset(key: string) {
  const buffer = await readFile("public/records/" + key + ".gz");
  return unpackData<Parameters<typeof unpackRegions>[1]>(
    Uint8Array.from(buffer).buffer,
  );
}

test("a district search highlights only its visible, directly overlapping grade layers", async () => {
  const cupertino = "4369419",
    fremont = "4369468",
    sunnyvale = "4369690";
  for (const source of ["education", "tax"] as const) {
    const key = source === "education" ? "education-43" : "boundaries-43";
    const regions = unpackRegions(key, await asset(key));
    for (let mask = 0; mask < 8; mask++) {
      const bands = allLevels.filter((_, i) => mask & (1 << i));
      const showBoth =
        bands.includes("high") && bands.some((b) => b !== "high");
      const visible = drawings(regions, bands, regionalBounds);
      const related = overlappingLayers(source, cupertino, visible);
      assert.deepEqual(related, showBoth ? [fremont] : []);
      assert.deepEqual(
        overlappingLayers(source, fremont, visible),
        showBoth ? [cupertino, sunnyvale] : [],
      );
      if (!showBoth) continue;
      const find = (id: string) => visible.find((r) => r.district.cds === id)!;
      const focus = [cupertino, ...related];
      const lower = styleFor(find(cupertino), focus, 12);
      const upper = styleFor(find(fremont), focus, 12);
      assert.equal(lower.line.opacity, 1);
      assert.equal(upper.line.opacity, 1);
      assert.equal(lower.line.dashArray, undefined);
      assert.ok(upper.line.dashArray);
      assert.equal(upper.casing?.dashArray, upper.line.dashArray);
      assert.ok(upper.casing!.weight! > upper.line.weight!);
      assert.equal(upper.casing?.fill, false);
      assert.ok(styleFor(find(sunnyvale), focus, 12).line.opacity! < 1);
      assert.deepEqual(
        overlappingLayers(source, cupertino, [find(fremont)]),
        [],
      );
    }
  }
});

test("map links round-trip grade combinations without accepting parcel assignments", () => {
  const open = (s: string) => openingSearch(new URLSearchParams(s));
  const url = "https://example.test/";
  const start = open("district=4369419&map=tax");
  assert.equal(start.area.label, "Cupertino Union");
  for (let mask = 0; mask < 8; mask++) {
    const levels = allLevels.filter((_, i) => mask & (1 << i));
    const state = openingSearch(
      districtLink(url, { ...start, levels }).searchParams,
    );
    assert.deepEqual(state.levels, levels);
    assert.equal(state.outlines, "tax");
    assert.equal(state.filters.district, start.filters.district);
  }
  for (const params of [
    "district=4369468",
    "grades=1",
    "home=west",
    "county=43&apn=30740036",
    "compare=west",
  ]) {
    assert.equal(open("district=4369419&" + params).filters.district, "");
  }
  assert.equal(open("district=__proto__").filters.district, "");
});

test("district searches frame complete direct overlaps for the enabled grades and edition", () => {
  for (const source of ["education", "tax"] as const) {
    const records = Object.values(
      source === "education" ? mappedAgencies : districts,
    );
    const frame = (...ids: string[]) => ({
      frame: true,
      bounds: union(
        records.filter((r) => ids.includes(r.cds)).map((r) => r.bounds),
      ),
    });
    const lower = "4369419",
      high = "4369468";
    assert.notDeepEqual(frame(lower), frame(lower, high));
    for (let mask = 0; mask < 8; mask++) {
      const bands = allLevels.filter((_, i) => mask & (1 << i));
      const search = districtArea(mappedAgencies[lower], source, bands);
      assert.equal(search.label, "Cupertino Union");
      assert.deepEqual(
        search.target,
        bands.includes("high") ? frame(lower, high) : frame(lower),
      );
    }
    assert.deepEqual(
      districtArea(mappedAgencies["4970854"], source, ["middle"]).target,
      frame("4970854", "4970862"),
    );
    // Only the tax records include a second high school district here.
    assert.deepEqual(
      districtArea(mappedAgencies["4169039"], source, ["primary", "high"])
        .target,
      source === "tax"
        ? frame("4169039", "4169047", "4169062")
        : frame("4169039", "4169047"),
    );
  }
});

test("overlapping labels respect grade 7 splits, gaps and agencies with separate footprints", async () => {
  const key = "education-49";
  const regions = unpackRegions(key, await asset(key));
  const healdsburg = "4975390";
  const primary = drawings(regions, ["primary"], regionalBounds);
  const middle = drawings(regions, ["middle"], regionalBounds);
  assert.deepEqual(overlappingLayers("education", healdsburg, primary), []);
  assert.ok(
    overlappingLayers("education", healdsburg, middle).includes("4970599"),
  );
  assert.deepEqual(overlappingLayers("education", "4970854", middle), [
    "4970862",
  ]);
  assert.equal(layerGrades(mappedAgencies["4970854"], ["middle"]), "6");
  assert.equal(layerGrades(mappedAgencies["4970862"], ["middle"]), "7–8");
  assert.equal(layerGrades(mappedAgencies["4970862"], allLevels), "7–12");
  assert.equal(layerGrades(mappedAgencies[healdsburg], allLevels), undefined);
  assert.equal(
    layerGrades(mappedAgencies["3868478"], ["high", "primary"]),
    "K–5, 9–12",
  );
});

test("a manual tax area frames only the published rows, including a split within one district", async () => {
  const split = assignments("49", "051007");
  const full = assignments("49", "097016");
  const missing = assignments("01", "012145");
  for (const key of ["education-49", "boundaries-49"]) {
    const entries = unpackRegions(key, await asset(key));
    const outline = (rows: typeof split) =>
      entries.filter((r) =>
        matchesAreaOutline(r, visibleAssignments(rows, ["middle"])),
      );
    assert.equal(outline(split).length, 2);
    assert.deepEqual(
      outline(split).map((r) => r.lower),
      [false, false],
    );
    assert.deepEqual(
      outline(full)
        .map((r) => r.lower)
        .sort(),
      [false, true],
    );
  }
  for (const source of ["education", "tax"] as const) {
    assert.equal(assignmentFrame(missing, ["high"], source), undefined);
    assert.equal(assignmentFrame(split, [], source), undefined);
    assert.ok(assignmentFrame(missing, ["middle"], source));
    assert.deepEqual(
      assignmentFrame(split, ["middle"], source),
      assignmentFrame(split, allLevels, source),
    );
  }
});

test("joint district contacts retain each county's distinct records", () => {
  const groups = districtOptions.filter((g) => g.records.length > 1);
  assert.equal(groups.length, 6);
  for (const group of groups) {
    assert.equal(new Set(group.records.map((d) => d.county)).size, 2);
    for (const d of group.records) {
      assert.equal(districtGroup(d), group);
      assert.ok(group.countyNames.includes(counties[d.county].name));
      assert.deepEqual(d.ranges, group.district.ranges);
      assert.equal(d.name, group.district.name);
    }
  }
});

test("two separately identified maps cover the same active agencies without assigning by location", async () => {
  const agencies = new Set(districtOptions.map((d) => d.district.cds));
  for (const family of ["boundaries", "education"]) {
    const ids = new Set<string>();
    for (const county of Object.keys(counties)) {
      const key = family + "-" + county;
      const entries = unpackRegions(key, await asset(key));
      for (const { district: d, lower } of entries) {
        assert.equal(d.county, county);
        assert.equal(d.name, districts[d.code].name);
        assert.deepEqual(d.ranges, districts[d.code].ranges);
        if (lower) assert.equal(d.cds, "4975390");
        else {
          if (family === "education") assert(!ids.has(d.cds));
          ids.add(d.cds);
        }
      }
    }
    assert.deepEqual(ids, agencies);
  }
  const { parcel } = homesById.get("west")!;
  const before = structuredClone(parcel.assignments);
  const schoolFrame = districtFrame(parcel, allLevels, "education")!;
  const taxFrame = districtFrame(parcel, allLevels, "tax")!;
  assert.notDeepEqual(schoolFrame, taxFrame);
  assert.deepEqual(parcel.assignments, before);
  assert.deepEqual(mappedAgencies["0175119"].ranges, [[0, 8]]);
});

test("education map file rejects changed editions, duplicate rows and switched identifiers", async () => {
  const key = "education-49";
  const table = await asset(key);
  assert.equal(table.item, educationMap.item);
  assert.throws(() => unpackRegions(key, { ...table, item: "unknown" }));
  assert.throws(() => unpackRegions(key, { ...table, version: 0 }));
  assert.throws(() => unpackRegions("boundaries-49", table));
  assert.throws(() =>
    unpackRegions(key, { ...table, features: table.features.slice(1) }),
  );
  const dup = [...table.features];
  dup[1] = dup[0];
  assert.throws(() => unpackRegions(key, { ...table, features: dup }));
  const first = table.features[0];
  first.properties.cds = "4369575";
  assert.throws(() => unpackRegions(key, table));
  delete first.properties.cds;
  assert.throws(() => unpackRegions(key, table));
});

test("map details point to a single CDE area record with matching name, ID, district type and edition", () => {
  const cds = "4369575";
  const url = new URL(educationRecord(cds));
  assert.equal(url.searchParams.get("where"), "CDCode='4369575'");
  assert.equal(url.searchParams.get("returnGeometry"), "false");
  assert.throws(() => educationRecord("__proto__"));
  const attributes = {
    OBJECTID: 677,
    Year: "2025-26",
    CDCode: cds,
    CDSCode: cds + "0000000",
    DistrictName: "Moreland",
    DistrictType: "Elementary",
  };
  assert(matchesEducationRecord(cds, [{ attributes }]));
  assert(!matchesEducationRecord(cds, [{ attributes }, { attributes }]));
  assert(!matchesEducationRecord(cds, []));
  for (const field of Object.keys(attributes)) {
    assert(
      !matchesEducationRecord(cds, [
        { attributes: { ...attributes, [field]: "changed" } },
      ]),
    );
  }
});
