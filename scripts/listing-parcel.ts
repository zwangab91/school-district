import assert from "node:assert/strict";
import { key, type ParcelRow } from "../src/lib/parcels.ts";

interface ListingAddress {
  listingAddress: string;
  county: string;
  street: string;
  city: string;
  zip: string;
  unit?: string;
  apn: string;
}

// The manager's unit may be absent on a building-level tax record. A
// bare building row can also be common property among many condo APNs.
// Reject it whenever the county indexes separate units at that address.
export function listingParcel(home: ListingAddress, shard: ParcelRow[]) {
  const { listingAddress, street, city, zip, county, unit } = home;
  const expected = [street, unit, city, zip].filter(Boolean).join(" ");
  assert.equal(
    key(listingAddress),
    key(expected),
    "Listing address changed at " + listingAddress,
  );
  const number = parseInt(street, 10);
  const building = key(street);
  const cityName = key(city);
  const matches: ParcelRow[] = [];
  for (const row of shard) {
    const [code, , , address, locality, postal] = row;
    if (
      code !== county ||
      number !== parseInt(address, 10) ||
      cityName !== key(locality)
    )
      continue;
    const normalized = key(address);
    if (!street.includes("#") && normalized.startsWith(building + " ")) {
      throw new Error("County has separate unit records at " + street);
    }
    if (normalized === building && (!postal || zip === postal))
      matches.push(row);
  }
  assert.equal(
    matches.length,
    1,
    "Ambiguous or missing parcel for " + listingAddress,
  );
  const [parcel] = matches;
  assert.equal(parcel[1], home.apn, listingAddress);
  assert.equal(parcel[3], street, listingAddress);
  assert.equal(parcel[4], city, listingAddress);
  return parcel;
}
