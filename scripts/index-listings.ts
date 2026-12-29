import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { unpackData } from "../src/lib/data.ts";
import {
  addressShard,
  siteSources,
  type ParcelRow,
} from "../src/lib/parcels.ts";
import { assignments } from "../src/lib/districts.ts";
import inventory from "../src/data/rentals.json" with { type: "json" };
import { listingParcel } from "./listing-parcel.ts";

// Generate the small index used by map pins. Use the same public shard and
// TRA as a typed address search. Address-only files must stay address-only.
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
  const site = siteSources[home.county];
  const group =
    site?.group ??
    (home.county === "49"
      ? "sonoma"
      : home.county === "41"
        ? "san-mateo"
        : "addresses");
  const bytes = await readFile("public/records/" + group + "/" + shard + ".gz");
  const parcel = listingParcel(
    home,
    await unpackData<ParcelRow[]>(Uint8Array.from(bytes).buffer),
  );
  if (site) {
    assert.equal(parcel[2], "");
    assert.equal(parcel[8], 0);
  } else {
    assert(assignments(parcel[0], parcel[2]).length > 0);
  }
  rows[home.county + ":" + home.apn] = parcel;
}
await writeFile("src/data/listing-parcels.json", JSON.stringify(rows) + "\n");
console.log(
  ids.size +
    " rentals linked to " +
    Object.keys(rows).length +
    " county parcel records.",
);
