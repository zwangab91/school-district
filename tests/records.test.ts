import { readFile } from "node:fs/promises";
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  activeLevels,
  allLevels,
  areaCode,
  assignments,
  byLevel,
  visibleAssignments,
  counties,
  districts,
  span,
} from "../src/lib/districts.ts";
import { unpackData } from "../src/lib/data.ts";
import {
  addressMatch,
  addressQuery,
  addressShard,
  findAddress,
  findAPN,
  isParcelQuery,
  key,
  parcelCount,
  indexedCount,
  siteSources,
  rolls,
  streetName,
  type ReadFile,
} from "../src/lib/parcels.ts";
import {
  countyMap,
  countyPortal,
  directoryRecord,
  districtSite,
  lookupForms,
  marinAddress,
  parcelRecord,
  stateRecord,
} from "../src/lib/sources.ts";
import areas from "../src/data/tax-areas.json" with { type: "json" };
import {
  larkspurGuidance,
  residencePage,
  tamalpais,
} from "../src/lib/residence.ts";

const local: ReadFile = async <T>(path: string) => {
  const file = await readFile("public/records/" + path);
  return unpackData<T>(Uint8Array.from(file).buffer);
};

test("an exception is a reading aid for named Larkspur streets only", async () => {
  assert.equal(tamalpais.cds, "2165482");
  for (const [id, street] of [
    ["01823127", "Old Quarry Road"],
    ["01817219", "East Sir Francis Drake Blvd"],
    ["01819134", "Lincoln Village Circle"],
    ["01825019", "Drakes Cove Court"],
  ]) {
    const p = (await findAPN(id, local)).find((v) => v.county === "21")!;
    const hint = larkspurGuidance(p)!;
    assert.equal(hint.name, street);
    assert.equal(hint.suffix, street === "Old Quarry Road");
    assert.match(hint.document, /tamdistrictorg.*CitiesintheTUHSD_1\.pdf$/);
    assert.equal(hint.contact, "https://www.srcs.org/myschool");
    assert.match(hint.streetList, /lcmschools.org.*boundaries/);
    assert.deepEqual(p.assignments, []);
    for (const alter of [
      { zip: "" },
      { area: "008004" },
      { county: "43" },
      { situs: { ...p.situs, city: "SAN RAFAEL" } },
      ...[
        "15 QUARRY RD",
        "15 OLD QUARRY RD S",
        "1 LINCOLN VILLAGE DR",
        "2 DRAKES WAY",
        "3 W SIR FRANCIS DRAKE BLVD",
        "OLD QUARRY RD N",
      ].map((street) => ({ situs: { ...p.situs, street } })),
    ]) {
      assert.equal(larkspurGuidance({ ...p, ...alter }), undefined);
    }
  }
});

test("Ross Valley page references require the exact county address and edition", async () => {
  const p = (await findAPN("00612119", local)).find((p) => p.county === "21")!;
  const book = await local<{
    url: string;
    modified: number;
    rows: Record<string, unknown[]>;
  }>("marin/ross-valley.gz");
  assert.equal(Object.keys(book.rows).length, 8157);
  const ref = residencePage(p, book);
  assert.equal(ref?.page, 30);
  assert.equal(
    ref?.source,
    "https://www.rossvalleyschools.org/about-rvsd/school-boundaries",
  );
  assert.match(
    ref!.url,
    /Residence_Listings_for_School_of_ResidenceRevised1026\.pdf#page=30$/,
  );
  assert.match(
    ref!.instructions,
    /rossvalleyschools.org\/student-registration/,
  );
  for (const other of [
    { county: "43" },
    { apn: "006-121-20" },
    { area: "008004" },
    { zip: "94901" },
    { situs: { ...p.situs, street: "25 1/2 BUENA VISTA" } },
    { situs: { ...p.situs, city: "FAIRFAX" } },
  ])
    assert.equal(residencePage({ ...p, ...other }, book), undefined);
  for (const other of [
    { url: "https://example.com" },
    { modified: book.modified - 1 },
    { rows: null },
    { rows: { [p.apn]: [...book.rows[p.apn].slice(0, 3), 247] } },
  ])
    assert.equal(residencePage(p, { ...book, ...other }), undefined);
  assert.deepEqual(p.assignments, []);
  for (const [id, page] of [
    ["00102514", 163],
    ["00620122", 3],
  ] as const) {
    const parcel = (await findAPN(id, local)).find((q) => q.county === "21")!;
    assert.equal(residencePage(parcel, book)?.page, page);
    assert.deepEqual(parcel.assignments, []);
  }
});

test("every Bay Area county has a parcel index and Marin links both identifiers without a tax area", async () => {
  assert.equal(indexedCount, 2145155);
  assert.equal(siteSources["21"].accepted, 86166);
  assert.deepEqual(
    Object.keys({ ...rolls, ...siteSources }).sort(),
    Object.keys(counties).sort(),
  );
  const rows = await findAddress(
    "25 Buena Vista, San Anselmo, CA 94960",
    local,
  );
  assert.equal(rows.length, 1);
  const p = rows[0];
  assert.equal(p.id, "21:006-121-19");
  assert.equal(p.area, "");
  assert.deepEqual(p.assignments, []);
  assert.deepEqual(
    await findAPN("00612119", local).then((items) =>
      items.filter((p) => p.county === "21"),
    ),
    rows,
  );
  for (const url of [marinAddress(p.apn), parcelRecord(p)]) {
    assert.equal(new URL(url).hostname, "services6.arcgis.com");
    assert.ok(
      new URL(url).searchParams.get("where")?.includes("Parcel='00612119'"),
    );
  }
  assert.match(
    new URL(marinAddress(p.apn)).searchParams.get("where")!,
    /PrimaryID='Y'/,
  );
  assert.throws(() => marinAddress("no number"));
  assert.deepEqual(
    await findAddress("25 Buena Vista #B, San Anselmo CA 94960", local),
    [],
  );
});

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

test("a middle grade band can span two school tax districts", () => {
  const area = Object.keys(areas["49"]).find((a) =>
    assignments("49", a).some((r) => r.district.code === "490059"),
  )!;
  const parts = byLevel(assignments("49", area), "middle");
  assert.deepEqual(
    visibleAssignments(assignments("49", area), ["middle"]).map(
      ({ district }) => district.code,
    ),
    ["490059", "490104"],
  );
  assert.deepEqual(
    parts.map((r) => [r.district?.code, span(r.range)]),
    [
      ["490059", "6"],
      ["490104", "7–8"],
    ],
  );
});

test("selected levels and a district filter determine the summary, leaving the source in grade order", () => {
  const home = assignments("43", "010025");
  const high = home[1].district;
  assert.deepEqual(visibleAssignments(home, ["high"]), [home[1]]);
  assert.deepEqual(visibleAssignments(home, ["primary", "middle"], high), [
    home[0],
  ]);
  assert.deepEqual(visibleAssignments(home, allLevels, high), [
    home[1],
    home[0],
  ]);
  assert.deepEqual(visibleAssignments(home, []), []);
  assert.equal(home[0].district.name, "Campbell Union");
  assert.deepEqual(
    visibleAssignments(assignments("01", "012145"), ["high"]),
    [],
  );
  assert.equal(
    visibleAssignments(assignments("38", "001000"), allLevels).length,
    1,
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
  assert.equal(Object.keys(rolls).length, 7);
  assert.equal(parcelCount, 1696523);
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
    countyPortal(record),
    "https://asr.santaclaracounty.gov/online-services/property-search/real-property",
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

test("active San Mateo parcels retain units, city and APN without adding a ZIP", async () => {
  const [p] = await findAddress("902 Peninsula Ave #201, San Mateo", local);
  assert.equal(p.county, "41");
  assert.equal(p.apn, "140300010");
  assert.equal(p.area, "012001");
  assert.equal(p.zip, "");
  assert.deepEqual(
    p.assignments.map((a) => a.district.cds),
    ["4169039", "4169047"],
  );
  assert.deepEqual(await findAPN("APN 140-300-010", local), [p]);
  assert.deepEqual(
    await findAddress("902 Peninsula Ave #201, Millbrae", local),
    [],
  );
  assert.deepEqual(await findAPN("101-010-999", local), []);
  assert.equal(
    (await findAddress("225 Abbot Ave, Daly City", local))[0].apn,
    "003432090",
  );
});

test("a property suggestion retains house numbers, California streets, units and postal constraints", async () => {
  assert.equal(
    addressMatch(
      addressQuery("1 Stewart Drive, San Jose"),
      "1 STEWART DR",
      "SAN JOSE",
      "95101",
    ),
    "complete",
  );
  for (const [q, result] of [
    ["1 Stewart Dr #2 San Jose", "complete"],
    ["1 Stewart Dr Apt. 02, San José, California", "complete"],
    ["1 Stewart Dr #2", "street"],
    ["1 Stewart Dr", "suggestion"],
    ["1 Stewart Dr Unit 21", undefined],
    ["1 Stewart Dr #A San Jose", undefined],
    ["11 Stewart Dr #2 San Jose", undefined],
    ["1 Stewart Dr 95008", undefined],
  ] as const) {
    assert.equal(
      addressMatch(addressQuery(q), "1 STEWART DR #2", "SAN JOSE", "95101"),
      result,
      q,
    );
  }
  assert.equal(
    addressMatch(
      addressQuery("1 Stewart Dr #2"),
      "1 STEWART DR #21",
      "SAN JOSE",
      "95101",
    ),
    undefined,
  );
  assert.equal(streetName("70 02ND ST"), "70 2nd St");
  assert.equal(isParcelQuery("0649 016"), true);
  assert.equal(isParcelQuery("0649 16th St"), false);
  const sf = await findAPN("0649 016", local);
  assert.equal(sf[0].apn, "0649016");
  const q = "1969 California St, San Francisco, CA 94109";
  assert.deepEqual(await findAddress(q, local), sf);
  assert.equal(
    addressMatch(addressQuery(q), sf[0].street, sf[0].city, sf[0].zip),
    "postalGap",
  );
  assert.deepEqual(await findAddress("1969 California St 94109", local), []);
  for (const [query, apn] of [
    ["70 2nd Street, San Francisco, CA 94105", "3707009"],
    ["2180 15th St Apt 1, San Francisco, CA 94114", "3541097"],
    ["3235 California Street, Berkeley CA 94703", "52-1521-21"],
    ["831 Gale Dr, Campbell, CA 95008-1293, United States", "30740036"],
  ])
    assert.equal((await findAddress(query, local))[0].apn, apn);
  for (const query of [
    "31 Gale Dr, Campbell",
    "831 Gale Drive #101 Campbell CA 95008",
    "3235 California Street, Berkeley CA 94702",
  ])
    assert.deepEqual(await findAddress(query, local), []);
});

test("county search forms do not send parcel identifiers or open a raw database", () => {
  assert.deepEqual(
    Object.keys(lookupForms).sort(),
    Object.keys(counties).sort(),
  );
  for (const county of Object.keys(counties)) {
    const form = new URL(countyPortal({ county }));
    assert.equal(form.protocol, "https:");
    assert.doesNotMatch(
      form.href,
      /FeatureServer|MapServer|\/datasets\/|apn=|parcel_number=|apnvalue=|address=/i,
    );
  }
  for (const county of ["01", "28", "38", "48", "49"])
    assert(lookupForms[county].referral?.startsWith("https://"));
  assert.equal(lookupForms["28"].url.split("/").at(-2), "napa");
  assert.equal(lookupForms["49"].url.split("/").at(-2), "SONOMA");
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
