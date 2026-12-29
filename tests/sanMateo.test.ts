import assert from "node:assert/strict";
import test from "node:test";
import { crc32, deflateRawSync } from "node:zlib";
import { countyRows, type CountyRow } from "../src/lib/sanMateo.ts";
import { asParcel, rolls, type ParcelRow } from "../src/lib/parcels.ts";
import { parcelRecord } from "../src/lib/sources.ts";
import { compareRecords } from "../src/lib/verify.ts";
import fixture from "./fixtures/san-mateo.json" with { type: "json" };

const sample = asParcel(fixture.row as ParcelRow);
const source = rolls["41"].url;

// A small in-memory DBF with the public fields used by the app. Repeat a
// different APN to force records across decompression block boundaries.
function zip(entries: CountyRow[], rename = false) {
  const keys = Object.keys(fixture.county) as (keyof CountyRow)[];
  const width = 1 + keys.length * 62,
    header = 33 + 32 * keys.length;
  const data = Buffer.alloc(header + entries.length * width + 1);
  data[0] = 3;
  data.writeUInt32LE(entries.length, 4);
  data.writeUInt16LE(header, 8);
  data.writeUInt16LE(width, 10);
  keys.forEach((field, i) => {
    const index = 32 * (i + 1);
    data.write(rename && field === "TRA" ? "OTHER" : field, index);
    data[index + 11] = 67;
    data[index + 16] = 62;
  });
  data[header - 1] = 13;
  entries.forEach((entry, i) => {
    const line = " " + keys.map((k) => entry[k].padEnd(62)).join("");
    data.write(line, header + i * width);
  });
  data[data.length - 1] = 26;
  function pack(ext: string, raw: Buffer) {
    const path = Buffer.from("SAN_MATEO_COUNTY_ACTIVE_PARCELS." + ext);
    const payload = deflateRawSync(raw);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(8, 8);
    local.writeUInt32LE(crc32(raw), 14);
    local.writeUInt32LE(payload.length, 18);
    local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(path.length, 26);
    return Buffer.concat([local, path, payload]);
  }
  return Buffer.concat([
    pack("cpg", Buffer.from("UTF-8")),
    pack("dbf", data),
    Buffer.alloc(800),
  ]);
}
const rows = [
  fixture.county,
  ...Array.from({ length: 430 }, (_, i) => ({
    ...fixture.county,
    APN: String(800000000 + i),
  })),
];
function read(data: Buffer) {
  return countyRows(source, new Set([sample.apn]), async (url, n) => {
    assert.equal(url, source);
    return Uint8Array.from(data.subarray(0, n));
  });
}

test("the county ZIP verifies its table before returning exact requested APNs only", async () => {
  assert.equal(parcelRecord(sample), source);
  const good = zip(rows);
  assert.deepEqual(await read(good), new Map([[sample.apn, [fixture.county]]]));
  assert.equal(
    (await read(zip([...rows, fixture.county]))).get(sample.apn)?.length,
    2,
  );
  await assert.rejects(read(good.subarray(0, 520)));
  await assert.rejects(read(zip(rows, true)));
  const corrupt = Buffer.from(good);
  corrupt[corrupt.indexOf(Buffer.from("PK"), 4) + 14] ^= 1;
  await assert.rejects(read(corrupt));
  const unsupported = Buffer.from(good);
  unsupported[6] = 8;
  await assert.rejects(read(unsupported));
});

test("APN, unit, city, TRA and state rows must all agree with a unique current record", async () => {
  const check = (result: unknown, state: unknown = fixture.state) =>
    compareRecords(
      sample,
      async (url) => {
        assert.match(url, /services7\.arcgis\.com/);
        return state;
      },
      async (url, id) => {
        assert.equal(url, source);
        assert.equal(id, sample.apn);
        return result;
      },
    );
  const original = fixture.county;
  assert.equal(await check([original]), "match");
  for (const edit of [
    { TRA: "012000" },
    { SITUS_NO2: "904" },
    { APN: "140300011" },
    { SITUS_BOX: "#211" },
    { SITUS_CITY: "OTHER" },
    { SITUS_NO1: "90" },
    { SITUS_ADDR: "902 PENINSULA AVE #301, SAN MATEO" },
  ])
    assert.equal(await check([{ ...original, ...edit }]), "county");
  for (const list of [[], [original, original]])
    assert.equal(await check(list), "county");
  assert.equal(
    await check([original], { features: fixture.state.features.slice(0, 1) }),
    "state",
  );
  assert.equal(await check(undefined), "unavailable");
  assert.equal(
    await compareRecords(
      sample,
      async () => fixture.state,
      async () => {
        throw new Error("Partial transfer");
      },
    ),
    "unavailable",
  );
});
