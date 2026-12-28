import { readFile } from "node:fs/promises";
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  activeLevels,
  allLevels,
  areaCode,
  assignments,
  byLevel,
  counties,
  districts,
  span,
} from "../src/lib/districts.ts";
import { unpackData } from "../src/lib/data.ts";
import {
  addressShard,
  findAddress,
  findAPN,
  key,
  parcelCount,
  rolls,
  streetName,
  type ReadFile,
} from "../src/lib/parcels.ts";
import {
  countyMap,
  countyPortal,
  directoryRecord,
  districtSite,
  parcelRecord,
  stateRecord,
} from "../src/lib/sources.ts";
import areas from "../src/data/tax-areas.json" with { type: "json" };

const local: ReadFile = async <T>(path: string) => {
  const file = await readFile("public/records/" + path);
  return unpackData<T>(Uint8Array.from(file).buffer);
};

test("the exact TRA determines district membership, including unified and unrecorded levels", () => {
  assert.deepEqual(
    assignments("43", "010025").map((r) => r.district.name),
    ["Campbell Union", "Campbell Union High"],
  );
  const sf = assignments("38", "001000");
  assert.equal(sf.length, 1);
  assert.deepEqual(
    activeLevels(sf[0].district.ranges, allLevels).map((l) => l.id),
    allLevels,
  );
  assert.deepEqual(byLevel([], "primary"), [
    { range: [0, 5], district: undefined },
  ]);
  for (const bad of ["", "0100259", "foo", "0100", "0100a5", "__proto__"])
    assert.deepEqual(assignments("43", bad), []);
  assert.deepEqual(assignments("00", "010025"), []);
});

test("a middle grade band can span two legal districts", () => {
  const area = Object.keys(areas["49"]).find((a) =>
    assignments("49", a).some((r) => r.district.code === "490059"),
  )!;
  const parts = byLevel(assignments("49", area), "middle");
  assert.deepEqual(
    parts.map((r) => [r.district?.code, span(r.range)]),
    [
      ["490059", "6"],
      ["490104", "7–8"],
    ],
  );
});

test("tax rate codes accept printed separators and preserve leading zeros", () => {
  for (const text of ["3-2", "003-002", "3.002", "3002", "003002"])
    assert.equal(areaCode(text), "003002");
  for (const bad of ["1 24 4", "35b", "-2", "1-3456", "1-2-3", "1234567", ""])
    assert.equal(areaCode(bad), "");
});

test("search normalization and friendly formatting do not change parcel numbers", () => {
  assert.equal(addressShard("831 Gale Drive"), 831 % 211);
  assert.equal(addressShard(" 0"), undefined);
  assert.equal(addressShard("99999999"), undefined);
  assert.equal(
    key("0100 Union Avenue, Apt 02 · Campbell CA"),
    key("100 UNION AV #2 CAMPBELL"),
  );
  assert.equal(streetName("100 UNION AV"), "100 Union Ave");
  assert.equal(streetName("2110–2112 STOCKTON ST"), "2110–2112 Stockton St");
  assert.equal(streetName("2 S 2ND ST #AB"), "2 S 2nd St #AB");
});

test("public shards allow full address and exact APN lookup, with an audit link for each step", async () => {
  assert.equal(Object.keys(rolls).length, 6);
  assert(parcelCount > 1400000);
  const list = await findAddress(
    "831 Gale Drive, Campbell, California 95008",
    local,
  );
  assert.equal(list.length, 1);
  const [record] = list;
  assert.equal(record.apn, "30740036");
  assert.equal(record.area, "010003");
  assert.equal(record.assignments[0].district.name, "Moreland");
  assert.deepEqual(await findAPN("APN 307-40-036", local), list);
  assert.equal(
    new URL(parcelRecord(record)).searchParams.get("where"),
    "APN='30740036'",
  );
  assert.equal(
    new URL(countyPortal(record)).searchParams.get("apnvalue"),
    record.apn,
  );
  assert.equal(
    new URL(stateRecord("43", record.area)).searchParams
      .get("where")
      ?.split(" AND ")[0],
    "TRA='010003'",
  );
  assert.match(stateRecord("38", "001000", 2025), /2025_Roll_Year/);
  assert.throws(() => stateRecord("43", "010025", 2025));
  assert.throws(() => parcelRecord({ county: "43", apn: "3' OR 1=1" }));
  assert.deepEqual(await findAPN("ZZ0000", local), []);
  assert.deepEqual(await findAddress("831 Gale Dr, San Francisco", local), []);
  assert.deepEqual(await findAddress("831 wholly unknown address", local), []);
  assert.equal(
    (await findAddress("100 Union Ave, Campbell", local))[0].apn,
    "41212026",
  );
});

test("directory links and county maps are agency records", () => {
  for (const county of Object.keys(counties))
    assert.match(
      countyMap(county),
      /^https:\/\/www\.boe\.ca\.gov\/maps\/[a-z]+co.htm$/,
    );
  for (const d of Object.values(districts)) {
    assert.equal(
      new URL(directoryRecord(d)).searchParams.get("cdscode"),
      d.cds + "0000000",
    );
    assert.match(districtSite(d), /^https?:\/\//);
  }
});

test("a server may already have unpacked the JSON data", async () => {
  const bytes = new TextEncoder().encode('{"ok":true}');
  assert.deepEqual(await unpackData(bytes.buffer), { ok: true });
});
