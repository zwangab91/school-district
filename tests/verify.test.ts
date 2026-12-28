import test from "node:test";
import assert from "node:assert/strict";
import samples from "./fixtures/agency.json" with { type: "json" };
import { asParcel, rolls, type ParcelRow } from "../src/lib/parcels.ts";
import { compareRecords } from "../src/lib/verify.ts";
import { education, officials } from "../src/lib/sources.ts";
import { counties } from "../src/lib/districts.ts";

// Selected fields retrieved from the linked public services on 2026-12-28.
const scc = samples["43"];
const parcel = asParcel(scc.row as ParcelRow);
const read =
  (county: unknown, state: unknown, layer = rolls["43"].name) =>
  async (url: string) => {
    if (url.includes("services7.arcgis.com")) return state;
    if (url.endsWith("?f=json")) return { name: layer };
    return county;
  };
const county = scc.county.features[0].attributes;
const districts = scc.state.features;
test("each county links to its education authority and the statutory record", () => {
  assert.deepEqual(Object.keys(education).sort(), Object.keys(counties).sort());
  assert.equal(
    new URL(officials.educationCode).searchParams.get("sectionNum"),
    "2600.",
  );
  assert.equal(new URL(officials.taxAreas).hostname, "www.boe.ca.gov");
  for (const office of Object.values(education))
    assert.equal(new URL(office.url).protocol, "https:");
});
test("a parcel check requires the same identifier, site, tax area and roll", async () => {
  assert.equal(
    await compareRecords(parcel, read(scc.county, scc.state)),
    "match",
  );
  for (const changed of [
    { APN: "30740037" },
    { TRA: 10004 },
    { HOUSE_NUM: 833 },
    { UNIT_NUM: "3" },
    { CITY: "SAN JOSE" },
    { FEATURE: "X" },
    { SITUS_ZIP: "94040" },
  ]) {
    const change = { features: [{ attributes: { ...county, ...changed } }] };
    assert.equal(
      await compareRecords(parcel, read(change, scc.state)),
      "county",
    );
  }
  assert.equal(
    await compareRecords(
      parcel,
      read(scc.county, scc.state, "AIMS_PCLSRY2027"),
    ),
    "county",
  );
  assert.equal(
    await compareRecords(parcel, read({ features: [] }, scc.state)),
    "county",
  );
  assert.equal(
    await compareRecords(
      parcel,
      read(
        { features: [...scc.county.features, ...scc.county.features] },
        scc.state,
      ),
    ),
    "county",
  );
});
test("missing, extra, duplicate, reclassified and conflicting parent rows never match", async () => {
  for (const change of [
    [],
    [districts[0]],
    [districts[0], districts[0]],
    [...districts, districts[0]],
    ...[
      { PARENT: "False" },
      { TRA: "010004" },
      { D_CODE: "0063" },
      { DIST_TYPE: "04" },
      { CO: "38" },
      { DISTRICT: "MORELAND OLD" },
    ].map((x) => [
      { attributes: { ...districts[0].attributes, ...x } },
      districts[1],
    ]),
  ]) {
    assert.equal(
      await compareRecords(parcel, read(scc.county, { features: change })),
      "state",
    );
  }
});
test("failed and partial responses are unavailable", async () => {
  for (const data of [
    null,
    {},
    { error: { code: 500 } },
    { ...scc.state, exceededTransferLimit: true },
    { features: [{}] },
  ]) {
    assert.equal(
      await compareRecords(parcel, read(scc.county, data)),
      "unavailable",
    );
  }
  assert.equal(
    await compareRecords(parcel, async () => {
      throw new Error("offline");
    }),
    "unavailable",
  );
});
test("a closed San Francisco roll must match both years", async () => {
  const sf = samples["38"];
  const p = asParcel(sf.row as ParcelRow);
  const calls: string[] = [];
  assert.equal(
    await compareRecords(p, async (url) => {
      calls.push(url);
      return read(sf.county, sf.state)(url);
    }),
    "match",
  );
  assert.match(calls[1], /2025_Roll_Year/);
  assert.match(calls[2], /2026_Roll_Year/);
  assert.equal(
    await compareRecords(p, async (url) =>
      url === calls[2] ? { features: [] } : read(sf.county, sf.state)(url),
    ),
    "state",
  );
});
test("Solano checks the county school code and active status as well", async () => {
  const s = samples["48"];
  const p = asParcel(s.row as ParcelRow);
  assert.equal(await compareRecords(p, read(s.county, s.state)), "match");
  for (const change of [
    { d_school: "WNTRS" },
    { rollyear: 2025 },
    { status: "IN" },
    { situs: "NO" },
  ]) {
    const changed = {
      features: [
        { attributes: { ...s.county.features[0].attributes, ...change } },
      ],
    };
    assert.equal(await compareRecords(p, read(changed, s.state)), "county");
  }
});
