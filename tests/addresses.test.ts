import test from "node:test";
import assert from "node:assert/strict";
import samples from "./fixtures/marin.json" with { type: "json" };
import { asParcel } from "../src/lib/parcels.ts";
import { marinAddress, parcelRecord } from "../src/lib/sources.ts";
import { checkMarinAddress } from "../src/lib/verify.ts";

test("both Marin IDs, primary designation, unit and full postal address must agree", async () => {
  for (const [apn, row] of Object.entries(samples)) {
    const p = asParcel([
      "21",
      apn,
      "",
      row.street,
      row.city,
      row.postal,
      0,
      0,
      0,
    ]);
    const check = (address: unknown, parcel: unknown) =>
      checkMarinAddress(p, async (url) => {
        if (url === marinAddress(apn)) return address;
        assert.equal(url, parcelRecord(p));
        return parcel;
      });
    assert.equal(await check(row.address, row.parcel), "match");
    assert.equal(await check({ features: [] }, row.parcel), "county");
    assert.equal(
      await check(row.address, {
        features: [...row.parcel.features, ...row.parcel.features],
      }),
      "county",
    );
    assert.equal(
      await check(row.address, { ...row.parcel, exceededTransferLimit: true }),
      "unavailable",
    );
    assert.equal(await check(row.address, { error: {} }), "unavailable");
    const site = row.address.features[0].attributes;
    for (const field of Object.keys(site)) {
      assert.equal(
        await check(
          { features: [{ attributes: { ...site, [field]: "changed" } }] },
          row.parcel,
        ),
        "county",
        field,
      );
    }
    const parcel = row.parcel.features[0].attributes;
    for (const field of Object.keys(parcel)) {
      assert.equal(
        await check(row.address, {
          features: [{ attributes: { ...parcel, [field]: "changed" } }],
        }),
        "county",
        field,
      );
    }
    assert.equal(
      await checkMarinAddress(p, async () => {
        throw new Error("offline");
      }),
      "unavailable",
    );
    assert.deepEqual(p.assignments, []);
    assert.equal(p.area, "");
  }
});
