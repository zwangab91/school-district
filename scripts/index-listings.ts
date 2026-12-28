import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { unpackData } from "../src/lib/data.ts";
import { addressShard, type ParcelRow } from "../src/lib/parcels.ts";
import { assignments } from "../src/lib/districts.ts";
import inventory from "../src/data/rentals.json" with { type: "json" };

// Generate the small index used by map pins. Use the same public shard and
// TRA as a typed address search. A drifted listing must be reviewed again.
const rows: Record<string, ParcelRow> = {};
const ids = new Set<string>();
for (const home of inventory.items) {
  assert(!ids.has(home.id));
  ids.add(home.id);
  const shard = addressShard(home.street);
  assert(
    shard !== undefined &&
      home.price > 0 &&
      home.sqft > 0 &&
      home.photos.length,
  );
  const group = home.county === "49" ? "sonoma" : "addresses";
  const bytes = await readFile("public/records/" + group + "/" + shard + ".gz");
  const candidates = (
    await unpackData<ParcelRow[]>(Uint8Array.from(bytes).buffer)
  ).filter(
    (p) =>
      p[0] === home.county &&
      p[3] === home.street &&
      p[4] === home.city &&
      (!p[5] || home.zip === p[5]),
  );
  assert.equal(
    candidates.length,
    1,
    "Ambiguous or missing parcel for " + home.street,
  );
  const [parcel] = candidates;
  assert.equal(parcel[1], home.apn, home.street);
  assert(assignments(parcel[0], parcel[2]).length > 0);
  rows[home.county + ":" + home.apn] = parcel;
}
await writeFile("src/data/listing-parcels.json", JSON.stringify(rows) + "\n");
console.log(
  ids.size +
    " rentals linked to " +
    Object.keys(rows).length +
    " county parcel records.",
);
