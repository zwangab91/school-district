import manifest from "../data/parcels.json" with { type: "json" };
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
export const parcelCount = Object.values(rolls).reduce(
  (sum, r) => sum + r.accepted,
  0,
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
  california: "ca",
  crescent: "cres",
  heights: "hts",
  hts: "hts",
  mount: "mt",
};
export function key(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .split(/[^0-9a-z]+/)
    .filter(
      (w) => !!w && !/^(?:apt|apartment|unit|suite|ste|ca|california)$/.test(w),
    )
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
  return title(text).replace(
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
  compactId(text.replace(/^\s*apn\s*:?\s*/i, ""));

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
const groups = Object.keys(
  manifest.prefixes,
) as (keyof typeof manifest.prefixes)[];

export function addressShard(text: string) {
  const n = text.trim().match(/^\d{1,7}(?!\d)/)?.[0];
  if (!n || !Number(n)) return;
  return Number(n) % manifest.shards;
}

export async function findAddress(query: string, load: ReadFile = read) {
  const n = addressShard(query);
  if (n === undefined) return [];
  const q = key(query);
  const sets = await Promise.all(
    groups.map((group) => load<ParcelRow[]>(group + "/" + n + ".gz")),
  );
  const results: { row: ParcelRow; score: number }[] = [];
  for (const row of sets.flat()) {
    if (parseInt(row[3]) !== parseInt(query)) continue;
    const street = key(row[3]),
      city = key(row[4]);
    const variants = [
      street + " " + city + " " + row[5],
      street + " " + row[5],
    ];
    // Let a building search surface its individual condo records. Return
    // the candidates verbatim and leave disambiguation to the user.
    if (row[3].includes("#"))
      variants.push(key(row[3].split("#")[0]) + " " + city + " " + row[5]);
    if (variants.some((v) => v.startsWith(q)))
      results.push({
        row,
        score:
          street === q ||
          street + " " + city === q ||
          variants.some((v) => v.trim() === q)
            ? 0
            : 1,
      });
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
  const q = parcelNumber(query);
  if (q.length < 3 || q.length > 24) return [];
  const results = await Promise.all(
    groups.map(async (group) => {
      const prefix = q.slice(0, 2);
      if (!manifest.prefixes[group].includes(prefix)) return [];
      const index = await load<[string, number][]>(
        group + "/apn-" + prefix + ".gz",
      );
      const shards = [
        ...new Set(index.filter(([id]) => id === q).map(([, n]) => n)),
      ];
      const rows = await Promise.all(
        shards.map((n) => load<ParcelRow[]>(group + "/" + n + ".gz")),
      );
      return rows
        .flat()
        .filter((r) => compactId(r[1]) === q)
        .map(asParcel);
    }),
  );
  return results.flat();
}
