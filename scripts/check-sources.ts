// Opt-in live check of the same links a visitor can open. Do not use the
// network in deterministic tests or during a visitor's property search.
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { unpackData } from "../src/lib/data.ts";
import { areaCode, counties } from "../src/lib/districts.ts";
import { asParcel, rolls, type ParcelRow } from "../src/lib/parcels.ts";
import {
  countyMap,
  parcelRecord,
  stateRecord,
  taxField,
} from "../src/lib/sources.ts";

async function read(path: string) {
  const bytes = await readFile("public/records/" + path);
  return unpackData<ParcelRow[]>(Uint8Array.from(bytes).buffer);
}
async function get(url: string) {
  const r = await fetch(url, { signal: AbortSignal.timeout(25000) });
  if (!r.ok) throw new Error(r.status + " at " + url);
  return r;
}
interface ResponseRow {
  attributes: Record<string, string>;
}

const rows = [
  ...(await read("addresses/0.gz")),
  ...(await read("sonoma/0.gz")),
];
for (const [code, c] of Object.entries(counties)) {
  const html = await (await get(countyMap(code))).text();
  assert(html.toLowerCase().includes(c.name.toLowerCase()));
  if (!rolls[code]) continue;
  const p = asParcel(rows.find((row) => row[0] === code)!);
  const county = await (await get(parcelRecord(p))).json();
  const record = code === "38" ? county[0] : county.features?.[0]?.attributes;
  assert(
    record,
    "No county response for " + code + " " + JSON.stringify(county.error),
  );
  const raw =
    code === "01"
      ? record.TRAPrimary + "-" + record.TRASecondary
      : record[taxField[code]];
  assert.equal(areaCode(String(raw)), p.area, code + " county TRA");
  const state = await (
    await get(stateRecord(code, p.area, rolls[code].year))
  ).json();
  const labels = state.features?.map(
    (r: ResponseRow) => r.attributes.D_CODE + " " + r.attributes.DISTRICT,
  ) as string[];
  for (const { district } of p.assignments)
    assert(
      labels?.includes(district.code.slice(2) + " " + district.raw),
      code + " state district " + district.raw,
    );
  console.info(c.name, p.apn, p.area, labels.join(", "));
}
