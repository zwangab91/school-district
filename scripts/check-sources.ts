// Explicit opt-in live verification of the same agency rows linked in the UI.
import { readFile } from "node:fs/promises";
import { setTimeout as pause } from "node:timers/promises";
import assert from "node:assert/strict";
import { unpackData } from "../src/lib/data.ts";
import { counties } from "../src/lib/districts.ts";
import { asParcel, rolls, type ParcelRow } from "../src/lib/parcels.ts";
import { countyMap } from "../src/lib/sources.ts";
import {
  checkBill,
  checkMarinAddress,
  compareRecords,
} from "../src/lib/verify.ts";
import { readBill } from "./county-bill.ts";
import { homes } from "../src/lib/homes.ts";
import { countyRows } from "../src/lib/sanMateo.ts";

async function read(path: string) {
  const bytes = await readFile("public/records/" + path);
  return unpackData<ParcelRow[]>(Uint8Array.from(bytes).buffer);
}
async function get(url: string) {
  const r = await fetch(url, {
    signal: AbortSignal.timeout(25000),
    redirect: "error",
  });
  if (!r.ok) throw new Error(r.status + " at " + url);
  return r;
}
const cache = new Map<string, Promise<unknown>>();
function json(url: string) {
  if (!cache.has(url))
    cache.set(
      url,
      get(url).then((r) => r.json()),
    );
  return cache.get(url)!;
}
const rows = [
  ...(await read("addresses/0.gz")),
  ...(await read("san-mateo/0.gz")),
  ...(await read("sonoma/0.gz")),
  ...(await read("marin/0.gz")),
];
const samples = [];
for (const [code, c] of Object.entries(counties)) {
  const html = await (await get(countyMap(code))).text();
  assert(html.toLowerCase().includes(c.name.toLowerCase()));
  if (rolls[code] || code === "21")
    samples.push(asParcel(rows.find((row) => row[0] === code)!));
}
if (process.argv.includes("--listings"))
  samples.push(...homes.filter((h) => h.county !== "07").map((h) => h.parcel));
const unique = new Map(samples.map((p) => [p.id, p]));
const sanMateo = await countyRows(
  rolls["41"].url,
  new Set(samples.filter((p) => p.county === "41").map((p) => p.apn)),
);
const failed: string[] = [];
for (const p of unique.values()) {
  const result =
    p.county === "21"
      ? await checkMarinAddress(p, json)
      : await compareRecords(
          p,
          json,
          async (_, apn) => sanMateo.get(apn) ?? [],
        );
  if (result !== "match") failed.push(p.id + " " + result);
  console.info(
    counties[p.county].name,
    p.apn,
    p.area || "address only",
    result,
  );
}
console.info(
  unique.size,
  "distinct parcel checks,",
  cache.size,
  "JSON queries plus the San Mateo parcel table",
);
assert.equal(failed.length, 0, failed.join(", "));

// Keep even the sample bill request separate and explicit.
if (process.argv.includes("--bill")) {
  const parcel = asParcel(
    (await read("contra-costa/" + (717 % 211) + ".gz")).find(
      (r) => r[0] === "07" && r[1] === "017-150-066-3",
    )!,
  );
  const result = await checkBill(parcel, readBill, json);
  assert.equal(result.outcome, "match");
  console.info("Contra Costa sample bill and district records matched");
}

// No financial details or bill contents are retained. Limit requests to
// the tax collector, and keep them separate from ordinary listing checks.
if (process.argv.includes("--listing-bills")) {
  const parcels = new Map(
    homes.filter((h) => h.county === "07").map((h) => [h.parcel.id, h.parcel]),
  );
  for (const p of parcels.values()) {
    await pause(4500);
    const { outcome } = await checkBill(p, readBill, json);
    console.info("Contra Costa", p.apn, outcome);
    if (outcome !== "match") failed.push(p.id + " " + outcome);
  }
  assert.deepEqual(failed, []);
  console.info(
    parcels.size,
    "Contra Costa rental bills and state district records matched",
  );
}
