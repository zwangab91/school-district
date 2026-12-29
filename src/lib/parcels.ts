import manifest from "../data/parcels.json" with { type: "json" };
import sites from "../data/sites.json" with { type: "json" };
import { assignments, type Point } from "./districts.ts";
import { fetchData } from "./data.ts";

export type ParcelRow = [
  county: string,
  apn: string,
  area: string,
  street: string,
  city: string,
  zip: string,
  longitude: number,
  latitude: number,
  assessed: number,
];
interface Roll {
  name: string;
  url: string;
  year: number;
  accepted: number;
  count: number;
  fetched: string;
  modified: number | null;
}

export const rolls: Record<string, Roll> = manifest.sources;
export const siteSources: Record<
  string,
  {
    name: string;
    url: string;
    group: string;
    directory: string;
    parcelUrl?: string;
    parcelDirectory?: string;
    accepted: number;
    fetched: string;
  }
> = sites.sources;
export const searchable = (county: string) =>
  Object.hasOwn(rolls, county) || Object.hasOwn(siteSources, county);
export const parcelCount = Object.values(rolls).reduce(
  (sum, r) => sum + r.accepted,
  0,
);
export const indexedCount = Object.values(siteSources).reduce(
  (sum, r) => sum + r.accepted,
  parcelCount,
);

const substitutions: Record<string, string> = {
  av: "ave",
  avenue: "ave",
  bl: "blvd",
  boulevard: "blvd",
  wy: "way",
  rd: "rd",
  road: "rd",
  street: "st",
  ct: "ct",
  court: "ct",
  drive: "dr",
  ln: "ln",
  lane: "ln",
  cl: "cir",
  circle: "cir",
  pl: "pl",
  place: "pl",
  sq: "square",
  expwy: "expy",
  expressway: "expy",
  ex: "expy",
  py: "pkwy",
  parkway: "pkwy",
  loop: "lp",
  tr: "ter",
  terrace: "ter",
  north: "n",
  south: "s",
  east: "e",
  west: "w",
  highway: "hwy",
  crescent: "cres",
  heights: "hts",
  hts: "hts",
  mount: "mt",
};
export function key(text: string): string {
  const words = text
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/,\s*(?:united states(?: of america)?|usa)\s*$/, "")
    .replace(/\b(\d{5})-\d{4}\s*$/, "$1")
    .replace(/['’]/g, "")
    .split(/[^0-9a-z]+/)
    .filter(Boolean);
  // Only remove a trailing state designator. California Street and
  // California Avenue are real situs names in multiple Bay Area counties.
  const last = words.length - 1;
  const state = last - Number(/^\d{5}$/.test(words[last]));
  if (
    state > 0 &&
    /^(ca|california)$/.test(words[state]) &&
    !/^\d+[a-z]?$/.test(words[state - 1])
  )
    words.splice(state, 1);
  return words
    .filter((w) => !/^(?:apt|apartment|unit|suite|ste)$/.test(w))
    .map((w) =>
      Object.hasOwn(substitutions, w)
        ? substitutions[w]
        : w.replace(/^0+(?=\d)/, ""),
    )
    .join(" ");
}

export function title(text: string) {
  return text
    .toLowerCase()
    .replace(/\b(?:[a-z]|\d+[a-z]\b)|#\w+/g, (w) => w.toUpperCase())
    .replace(/\bMc([a-z])/g, (_, c: string) => "Mc" + c.toUpperCase());
}

const expanded: Record<string, string> = {
  Av: "Ave",
  Bl: "Blvd",
  Wy: "Way",
  Py: "Pkwy",
  Cl: "Cir",
  Ex: "Expy",
};
export function streetName(text: string) {
  return title(text.replace(/\b0+(\d+(?:ST|ND|RD|TH))\b/gi, "$1")).replace(
    /\b(?:Av|Bl|Wy|Py|Cl|Ex)(?= #|$)/g,
    (w) => expanded[w],
  );
}
export function asParcel(row: ParcelRow) {
  const [county, apn, area, street, city, zip, x, y, assessed] = row;
  return {
    id: county + ":" + apn,
    county,
    apn,
    area,
    situs: { street, city },
    street: streetName(street),
    city: title(city),
    zip,
    assessed,
    point: [x / 1e6, y / 1e6] as Point,
    assignments: assignments(county, area),
  };
}
export type Parcel = ReturnType<typeof asParcel>;
export const compactId = (text: string) =>
  text.toUpperCase().replace(/[^A-Z0-9]/g, "");
export const parcelNumber = (text: string) =>
  compactId(text.replace(/^\s*apn\s*[:#]?\s*/i, ""));

export function isParcelQuery(input: string) {
  const q = input.trim();
  return (
    /^apn\b/i.test(q) ||
    /^\d{4}[a-z]?\s+\d{3}[a-z]?$/i.test(q) ||
    (/^\d[0-9A-Za-z-]{4,}$/.test(q) && (q.includes("-") || q.length >= 6))
  );
}

export function addressQuery(input: string) {
  const words = key(input);
  const raw = input
    .trim()
    .replace(/,\s*(?:united states(?: of america)?|usa)\s*$/i, "");
  const zip = raw.match(/[\s,](\d{5})(?:-\d{4})?$/)?.[1];
  const unit = raw.match(
    /(?:#|\b(?:apt|apartment|unit|suite|ste)\b\.?\s*#?)\s*([a-z\d-]+)/i,
  )?.[1];
  return {
    words,
    number: parseInt(raw, 10),
    zip: unit === zip ? undefined : zip,
    unit: unit ? key(unit) : undefined,
  };
}

export type AddressMatch = "complete" | "street" | "postalGap" | "suggestion";

// Normalize suggestions only. A selectable result keeps its exact APN,
// street, unit and city. No edit distances or nearest-number matches.
export function addressMatch(
  query: ReturnType<typeof addressQuery>,
  street: string,
  city: string,
  zip: string,
): AddressMatch | undefined {
  if (parseInt(street, 10) !== query.number) return;
  const address = key(street);
  const [building, unit] = street.split("#");
  if (query.unit && (!unit || query.unit !== key(unit.trim().split(/\s+/)[0])))
    return;
  const location = key(city);
  const full = address + " " + location;
  const q = query.words;
  const withoutUnit = unit && !query.unit ? key(building) : undefined;
  if (query.zip) {
    if (zip && zip !== query.zip) return;
    const withoutZip = q.replace(/ \d{5}$/, "");
    if (!zip) {
      // A postal code absent from the county source cannot be checked.
      // Require the complete street AND city and an explicit selection.
      if (
        withoutZip === full ||
        (withoutUnit && withoutZip === withoutUnit + " " + location)
      )
        return "postalGap";
      return;
    }
    if (withoutZip === full || withoutZip === address) return "complete";
    if (
      withoutUnit &&
      (withoutZip === withoutUnit ||
        withoutZip === withoutUnit + " " + location)
    )
      return "suggestion";
    return;
  }
  if (full === q) return "complete";
  if (address === q) return "street";
  const variants = [full + " " + zip, address + " " + zip];
  if (withoutUnit)
    variants.push(
      withoutUnit + " " + location + " " + zip,
      withoutUnit + " " + zip,
    );
  if (variants.some((v) => v.startsWith(q))) return "suggestion";
}

export type ReadFile = <T>(path: string) => Promise<T>;
const cached = new Map<string, Promise<unknown>>();
// Keep only a few shards per tab. No address, coordinates or parcel ID is
// sent to a geocoder or included in a request to an attribution service.
const read: ReadFile = <T>(file: string) => {
  if (!cached.has(file)) {
    if (cached.size >= 10) cached.delete(cached.keys().next().value!);
    const promise = fetchData<T>(file).catch((e) => {
      cached.delete(file);
      throw e;
    });
    cached.set(file, promise);
  }
  return cached.get(file) as Promise<T>;
};
const prefixes: Record<string, string[]> = {
  ...manifest.prefixes,
  ...sites.prefixes,
};
const groups = Object.keys(prefixes);

export function addressShard(text: string) {
  const n = text.trim().match(/^\d{1,7}(?!\d)/)?.[0];
  if (!n || !Number(n)) return;
  return Number(n) % manifest.shards;
}

export async function findAddress(query: string, load: ReadFile = read) {
  const n = addressShard(query);
  if (n === undefined) return [];
  const parsed = addressQuery(query);
  const sets = await Promise.all(
    groups.map((group) => load<ParcelRow[]>(group + "/" + n + ".gz")),
  );
  const results: { row: ParcelRow; score: number }[] = [];
  const ranks = { complete: 0, street: 1, postalGap: 2, suggestion: 3 };
  for (const row of sets.flat()) {
    const match = addressMatch(parsed, row[3], row[4], row[5]);
    if (match) results.push({ row, score: ranks[match] });
  }
  return results
    .sort(
      (a, b) =>
        a.score - b.score ||
        a.row[3].localeCompare(b.row[3], "en", { numeric: true }),
    )
    .map((r) => asParcel(r.row));
}

export async function findAPN(query: string, load: ReadFile = read) {
  if (!/^[\da-z -]+$/i.test(query.replace(/^\s*apn\s*[:#]?\s*/i, "")))
    return [];
  const q = parcelNumber(query);
  if (q.length < 3 || q.length > 24) return [];
  const results = await Promise.all(
    groups.map(async (group) => {
      const prefix = q.slice(0, 2);
      if (!prefixes[group].includes(prefix)) return [];
      // Contra Costa also accepts its nine-digit body without the check digit.
      const matches = (id: string) =>
        id === q ||
        (group === "contra-costa" &&
          q.length === 9 &&
          id.length === 10 &&
          id.startsWith(q));
      const index = await load<[string, number][]>(
        group + "/apn-" + prefix + ".gz",
      );
      const shards = [
        ...new Set(index.filter(([id]) => matches(id)).map(([, n]) => n)),
      ];
      const rows = await Promise.all(
        shards.map((n) => load<ParcelRow[]>(group + "/" + n + ".gz")),
      );
      return rows
        .flat()
        .filter((r) => matches(compactId(r[1])))
        .map(asParcel);
    }),
  );
  return results.flat();
}
