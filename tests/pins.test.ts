import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { unpackData } from "../src/lib/data.ts";
import { assignments, districts, type Point } from "../src/lib/districts.ts";
import { homes } from "../src/lib/homes.ts";
import { unpackRegions, type Region } from "../src/lib/geography.ts";
import { checkPin, coversPin, pinWarning } from "../src/map/pinCheck.ts";

const cache = new Map<string, Region[]>();
async function load(file: string) {
  if (!cache.has(file)) {
    const data = await readFile("public/records/" + file + ".gz");
    cache.set(
      file,
      unpackRegions(file, await unpackData(Uint8Array.from(data).buffer)),
    );
  }
  return cache.get(file)!;
}
test("a display check respects islands, holes, disconnected parts, boundaries and shared vertices", () => {
  const shell = [
    [0, 0],
    [8, 0],
    [9, 4],
    [8, 8],
    [0, 8],
    [0, 0],
  ];
  const hole = [
    [1, 1],
    [2, 1],
    [2, 2],
    [1, 2],
    [1, 1],
  ];
  const other = [
    [12, 7],
    [13, 7],
    [13, 8],
    [12, 8],
    [12, 7],
  ];
  const covers = (p: Point) =>
    coversPin(p, {
      type: "MultiPolygon",
      coordinates: [[shell, hole], [other]],
    });
  for (const p of [
    [0, 0],
    [2, 2],
    [1, 1.5],
    [7, 4],
    [4, 0],
    [12.5, 7.5],
    [9, 4],
  ] as Point[])
    assert.equal(covers(p), true, p.toString());
  for (const p of [
    [-1, 2],
    [1.5, 1.5],
    [0, 10],
    [10, 4],
    [10, 0],
    [11, 7],
  ] as Point[])
    assert.equal(covers(p), false, p.toString());
  assert.throws(() =>
    coversPin([1, 1], { type: "Polygon", coordinates: [shell.slice(1)] }),
  );
  assert.throws(() =>
    coversPin([1, 1], { type: "MultiPolygon", coordinates: [] }),
  );
});
test("each published rental with a TRA can be compared to both maps without using a pin as an assignment", async () => {
  const empty = { outside: [], unavailable: false };
  for (const { parcel: p } of homes) {
    const before = JSON.stringify(p);
    const report = await checkPin(
      p,
      p.area
        ? load
        : async () => {
            throw new Error("No outline expected");
          },
    );
    assert.deepEqual(report, { education: empty, tax: empty }, p.id);
    assert.equal(pinWarning(report), undefined);
    assert.equal(JSON.stringify(p), before);
  }
});

test("even a large visual discrepancy only reports the names already in the tax table", async () => {
  for (const [county, area, point, cde, boe] of [
    ["28", "005032", [-122.602117, 38.596917], true, true],
    ["43", "056002", [-121.215957, 37.064181], true, false],
    ["48", "003154", [-122.002342, 38.283515], false, true],
  ] as const) {
    const p = {
      assignments: assignments(county, area),
      point: [...point] as Point,
    };
    const before = JSON.stringify(p);
    const names = p.assignments.map((r) => r.district.name);
    const report = await checkPin(p, load);
    assert.deepEqual(report.education.outside, cde ? names : []);
    assert.deepEqual(report.tax.outside, boe ? names : []);
    assert.equal(JSON.stringify(p), before);
    assert.ok(
      pinWarning(report)?.includes(
        cde && boe ? "both state maps" : cde ? "education map" : "tax map",
      ),
    );
    assert.doesNotMatch(pinWarning(report)!, /Calistoga/);
  }
});

test("a missing display file cannot hide a discrepancy in the remaining map", async () => {
  const report = await checkPin(
    {
      assignments: assignments("28", "005032"),
      point: [-122.602117, 38.596917],
    },
    async (file) => (file.startsWith("education-") ? [] : load(file)),
  );
  assert.deepEqual(report.education, { outside: [], unavailable: true });
  assert.deepEqual(report.tax, {
    outside: ["Napa Valley Unified"],
    unavailable: false,
  });
});

test("only check the lower Healdsburg outline when the area names it for lower grades", async () => {
  const point = districts["490309"].center;
  const split = await checkPin(
    { point, assignments: assignments("49", "051007") },
    load,
  );
  const unified = await checkPin(
    { point, assignments: assignments("49", "097016") },
    load,
  );
  for (const key of ["education", "tax"] as const) {
    assert.deepEqual(split[key], { outside: [], unavailable: false });
    assert.deepEqual(unified[key], {
      outside: ["Healdsburg Unified (K–6)"],
      unavailable: false,
    });
  }
});
