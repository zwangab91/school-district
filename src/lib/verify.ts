import solano from "../data/solano.json" with { type: "json" };
import { areaCode, assignments, year } from "./districts.ts";
import { billPath, type Bill } from "./bill.ts";
import { rolls, type Parcel } from "./parcels.ts";
import { marinAddress, parcelRecord, stateRecord } from "./sources.ts";

// Compare a dated snapshot with the same county and state records a person
// can inspect. No geocoder, school finder or boundary inference on this path.
export type Outcome = "match" | "county" | "state" | "unavailable";
export interface BillResult {
  outcome: Outcome;
  area?: string;
}
type Fields = Record<string, unknown>;
type Reader = (url: string) => Promise<unknown>;

function object(data: unknown): data is Fields {
  return !!data && typeof data === "object" && !Array.isArray(data);
}
function rows(data: unknown, sf = false): Fields[] {
  if (sf && Array.isArray(data) && data.every(object)) return data;
  if (
    !sf &&
    object(data) &&
    !data.error &&
    !data.exceededTransferLimit &&
    Array.isArray(data.features)
  )
    return data.features.map((r: unknown) => {
      if (!object(r) || !object(r.attributes)) throw new Error("Invalid row");
      return r.attributes;
    });
  throw new Error("Missing or partial agency response");
}

function clean(v: unknown) {
  if (v == null) return "";
  if (typeof v !== "string" && typeof v !== "number")
    throw new Error("Invalid record field");
  return String(v).trim().replace(/\s+/g, " ");
}
function unit(v: unknown) {
  const n = clean(v).replace(/^#+/, "");
  return n ? " #" + n : "";
}
function sfStreet(v: unknown) {
  // Keep the same fixed-width address range and unit as the secured roll.
  if (typeof v !== "string" || v.length < 36) return "";
  const number = (s: string) => s.trim().replace(/^0+/, "");
  const a = number(v.slice(5, 10)),
    b = number(v.slice(0, 5));
  return (
    a +
    (b && b !== a ? "–" + b : "") +
    " " +
    v.slice(10, 30) +
    " " +
    v.slice(30, 32) +
    unit(number(v.slice(32)))
  );
}
const schoolCodes: Record<string, string> = solano;
function sameParcel(p: Parcel, row: Fields): boolean {
  const expected = String(rolls[p.county].year);
  function same(
    id: unknown,
    tax: unknown,
    address: string,
    city: unknown,
    zip?: unknown,
  ) {
    const postal = clean(zip).slice(0, 5);
    return (
      clean(id) === p.apn &&
      areaCode(clean(tax)) === p.area &&
      clean(address) === p.situs.street &&
      clean(city) === p.situs.city &&
      (postal.match(/^\d+$/) ? postal : "") === p.zip
    );
  }
  switch (p.county) {
    case "41": {
      const city = clean(row.SITUS_CITY);
      const address = clean(row.SITUS_ADDR);
      const suffix = ", " + city;
      const number = clean(row.SITUS_NO1);
      const box = clean(row.SITUS_BOX);
      if (!city || !address.endsWith(suffix) || !/^[1-9]\d*$/.test(number))
        return false;
      const street = address.slice(0, -suffix.length);
      return (
        street.startsWith(number + " ") &&
        clean(row.SITUS_NO2) === "" &&
        (box ? street.endsWith(" " + box) : !street.includes("#")) &&
        clean(row.TRA) === p.area &&
        same(row.APN, row.TRA, street, city)
      );
    }
    case "01":
      return same(
        row.APN,
        clean(row.TRAPrimary) + "-" + clean(row.TRASecondary),
        clean(row.SitusStreetNumber) +
          " " +
          clean(row.SitusStreetName) +
          unit(row.SitusUnit),
        row.SitusCity,
        row.SitusZip,
      );
    case "28":
      return (
        row.asmt_status === "ACTIVE" &&
        same(
          row.ASMT,
          row.TRA,
          clean(row.StreetAddr),
          clean(row.FullSitusAddress1)
            .split(",")
            .slice(1)
            .join(",")
            .replace(/ CA$/, ""),
          row.Zip,
        )
      );
    case "38":
      return (
        clean(row.closed_roll_year) === expected &&
        same(
          row.parcel_number,
          row.tax_rate_area_code,
          sfStreet(row.property_location),
          "SAN FRANCISCO",
        )
      );
    case "43":
      return (
        (row.FEATURE === "PAR" || row.FEATURE === "PARCEL") &&
        same(
          row.APN,
          row.TRA,
          [row.HOUSE_NUM, row.HOUSE_SUFF, row.ST_DIR, row.ST_NAME, row.ST_TYP]
            .map(clean)
            .join(" ") + unit(row.UNIT_NUM),
          row.CITY,
          row.SITUS_ZIP,
        )
      );
    case "48":
      return (
        row.status === "AC" &&
        row.situs === "YS" &&
        clean(row.rollyear) === expected &&
        p.assignments.some(
          (a) =>
            a.district.code === schoolCodes[clean(row.d_school).split(" ")[0]],
        ) &&
        same(row.parcelid, row.tac, clean(row.p_address), row.sitecity)
      );
    case "49":
      return (
        row.AsmtStatus === "A" &&
        clean(row.Value601RollYear) === expected &&
        same(
          row.APN,
          row.TaxRateArea,
          clean(row.SitusFormatted1),
          clean(row.SitusFormatted2).replace(/ CA$/, ""),
        )
      );
    default:
      return false;
  }
}

const kinds = { elementary: "02", high: "03", unified: "04" };
function sameDistricts(p: Parcel, data: unknown): boolean {
  if (!p.assignments.length) return false;
  const expected = new Map(
    p.assignments.map((r) => [r.district.code, r.district]),
  );
  for (const r of rows(data)) {
    if (
      clean(r.CO).padStart(2, "0") !== p.county ||
      r.TRA !== p.area ||
      r.PARENT !== "True" ||
      typeof r.DISTRICT !== "string" ||
      typeof r.D_CODE !== "string"
    )
      return false;
    // These exclusions match scripts/records/areas.py. Debt and facilities
    // entries are sometimes returned by the state as parents.
    if (r.DISTRICT.includes("SFID") || r.DISTRICT.endsWith("-BLO")) continue;
    const d = expected.get(p.county + r.D_CODE);
    if (!d || d.raw !== r.DISTRICT || kinds[d.kind] !== r.DIST_TYPE)
      return false;
    expected.delete(d.code);
  }
  return expected.size === 0;
}

async function read(url: string) {
  const response = await fetch(url, {
    credentials: "omit",
    referrerPolicy: "no-referrer",
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) throw new Error("Agency unavailable");
  return response.json() as Promise<unknown>;
}

export type CountyFileReader = (url: string, apn: string) => Promise<unknown>;
async function fromCountyFile(url: string, apn: string) {
  const worker = new Worker(new URL("./sanMateo.worker.ts", import.meta.url), {
    type: "module",
    name: "County parcel check",
  });
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await new Promise<unknown>((resolve, reject) => {
      const fail = () => reject(new Error("Could not read county file"));
      timer = setTimeout(fail, 60000);
      worker.onmessage = (event: MessageEvent<unknown>) => resolve(event.data);
      worker.onerror = worker.onmessageerror = fail;
      worker.postMessage({ url, apn });
    });
  } finally {
    clearTimeout(timer);
    worker.terminate();
  }
}
// Marin publishes the address and parcel in separate tables. Check both
// primary IDs and the complete formatted situs. Neither file supplies a TRA.
export async function checkMarinAddress(
  p: Parcel,
  get: Reader = read,
): Promise<"match" | "county" | "unavailable"> {
  if (p.county !== "21" || p.area || !/^\d{3}-\d{3}-\d{2}$/.test(p.apn))
    return "unavailable";
  try {
    const [sites, parcels] = await Promise.all([
      get(marinAddress(p.apn)).then((data) => rows(data)),
      get(parcelRecord(p)).then((data) => rows(data)),
    ]);
    if (sites.length !== 1 || parcels.length !== 1) return "county";
    const [site] = sites;
    const key = p.apn.replaceAll("-", "");
    const number = clean(site.Unit);
    const code = clean(site.UnitCode);
    const [street, apartment = "", extra] = p.situs.street.split(" #");
    if (
      parcels[0].Parcel !== key ||
      parcels[0].Prop_ID !== p.apn ||
      site.Parcel !== key ||
      site.PropID !== p.apn ||
      site.PrimaryID !== "Y" ||
      clean(site.MailCity) !== p.situs.city ||
      clean(site.ZipCode) !== p.zip ||
      !Object.hasOwn(site, "Unit") ||
      !Object.hasOwn(site, "UnitCode") ||
      !["", "UNIT", "U", "APT"].includes(code) ||
      (code && !number) ||
      extra !== undefined ||
      number !== apartment ||
      clean(site.Formatted) !== [street, code, number].filter(Boolean).join(" ")
    )
      return "county";
    return "match";
  } catch {
    return "unavailable";
  }
}

// Exposed to the CLI audit and deterministic tests as well as the opt-in UI.
export async function compareRecords(
  p: Parcel,
  get: Reader = read,
  fromFile: CountyFileReader = fromCountyFile,
): Promise<Outcome> {
  const roll = rolls[p.county];
  if (!roll) return "unavailable";
  try {
    // Santa Clara reuses a service URL as the roll advances. Check the actual
    // layer name, not the year embedded in that URL.
    const [county, layer] = await Promise.all([
      p.county === "41" ? fromFile(roll.url, p.apn) : get(parcelRecord(p)),
      p.county === "43" ? get(roll.url + "?f=json") : null,
    ]);
    if (p.county === "43") {
      if (!object(layer) || typeof layer.name !== "string")
        return "unavailable";
      if (layer.name !== roll.name) return "county";
    }
    const found = rows(county, p.county === "38" || p.county === "41");
    if (found.length !== 1 || !sameParcel(p, found[0])) return "county";
    for (const y of new Set([roll.year, year])) {
      const agency = await get(stateRecord(p.county, p.area, y));
      if (!sameDistricts(p, agency)) return "state";
    }
    return "match";
  } catch {
    return "unavailable";
  }
}

type BillReader = (apn: string) => Promise<Bill | undefined>;
async function getBill(apn: string): Promise<Bill | undefined> {
  const response = await fetch("./" + billPath, {
    method: "POST",
    headers: { "X-Parcel-Number": apn },
    credentials: "omit",
    referrerPolicy: "no-referrer",
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(12000),
  });
  if (response.status === 422) return;
  if (
    !response.ok ||
    !response.headers.get("content-type")?.startsWith("application/json")
  )
    throw new Error("Bill check unavailable");
  return response.json();
}

// An address-only record has no stored tax area. Bind it to a state row only
// after two independent checks. The bill formats a unit with a space, while
// the Assessor file supplies a separate apartment field shown as # in search.
export async function checkBill(
  p: Parcel,
  bill: BillReader = getBill,
  get: Reader = read,
): Promise<BillResult> {
  if (p.county !== "07" || !/^\d{3}-\d{3}-\d{3}-\d$/.test(p.apn))
    return { outcome: "unavailable" };
  try {
    const row = await bill(p.apn);
    const expected =
      p.situs.street.replace(" #", " ") + ", " + p.situs.city + " CA";
    if (
      !row ||
      row.apn !== p.apn ||
      row.year !== year ||
      row.address !== expected ||
      typeof row.area !== "string" ||
      !/^\d{6}$/.test(row.area) ||
      (p.area && row.area !== p.area)
    )
      return { outcome: "county" };
    const { area } = row;
    const candidate = { ...p, area, assignments: assignments(p.county, area) };
    if (!candidate.assignments.length) return { outcome: "state", area };
    const state = await get(stateRecord(p.county, area, year));
    return {
      outcome: sameDistricts(candidate, state) ? "match" : "state",
      area,
    };
  } catch {
    return { outcome: "unavailable" };
  }
}
