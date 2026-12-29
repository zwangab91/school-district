import catalog from "../data/catalog.json" with { type: "json" };
import taxAreas from "../data/tax-areas.json" with { type: "json" };

export type Range = [from: number, to: number];
export type Point = [lng: number, lat: number];
export type Extent = [west: number, south: number, east: number, north: number];

export interface District {
  code: string;
  county: string;
  cds: string;
  name: string;
  raw: string;
  phone: string;
  website: string;
  kind: "elementary" | "high" | "unified";
  ranges: Range[];
  center: Point;
  bounds: Extent;
}
export interface DistrictView {
  districts: District[];
  pending: boolean;
  incomplete: boolean;
}

interface County {
  name: string;
  source: string;
  item: string;
  districts: Record<string, Omit<District, "code" | "county">>;
  gaps: { noPolygon: string[]; noSchool: string[] };
}

export const year = catalog.year;
export const counties = catalog.counties as unknown as Record<string, County>;
export const gradeSources: Record<string, string> = catalog.gradeSources;
export const districts: Record<string, District> = Object.fromEntries(
  Object.entries(counties).flatMap(([county, record]) =>
    Object.entries(record.districts).map(([code, district]) => [
      code,
      { ...district, code, county },
    ]),
  ),
);
// Some joint districts appear in multiple BOE county tables. Keep the rows
// separate for evidence, and show one filter per education agency.
const agencies = new Map<string, District[]>();
for (const row of Object.values(districts)) {
  const records = agencies.get(row.cds) ?? [];
  records.push(row);
  agencies.set(row.cds, records);
}
export const districtOptions = Array.from(agencies.values(), (records) => {
  const district =
    records.find((d) => d.cds.startsWith(d.county)) ?? records[0];
  const countyNames =
    records
      .map((d) => counties[d.county].name)
      .sort()
      .join(" & ") +
    (records.length === 1 ? " County" : " counties") +
    (Object.hasOwn(counties, district.cds.slice(0, 2)) ? "" : " portion");
  return { district, countyNames, records };
});
const agencyDirectory = new Map(
  districtOptions.map((group) => [group.district.cds, group]),
);
export function districtGroup(d: District) {
  const group = agencyDirectory.get(d.cds);
  if (!group) throw new Error("Unknown district");
  return group;
}
const areas = taxAreas as unknown as Record<
  string,
  Record<string, Record<string, Range>>
>;

export const levels = [
  { id: "primary", name: "Elementary", grades: "K–5", range: [0, 5] },
  { id: "middle", name: "Middle", grades: "6–8", range: [6, 8] },
  { id: "high", name: "High", grades: "9–12", range: [9, 12] },
] as const;
export type Level = (typeof levels)[number]["id"];
export const allLevels = levels.map((l) => l.id);

export function gradeName(n: number) {
  return n === 0 ? "K" : String(n);
}
export function span([a, b]: readonly number[]) {
  return a === b ? gradeName(a) : gradeName(a) + "–" + gradeName(b);
}

export function intersects(
  [a, b]: readonly number[],
  [c, d]: readonly number[],
) {
  return a <= d && c <= b;
}

export function activeLevels(ranges: Range[], selected: Level[]) {
  return levels.filter(
    (l) =>
      selected.includes(l.id) && ranges.some((r) => intersects(r, l.range)),
  );
}

export interface Assignment {
  district: District;
  range: Range;
}

// The sole assignment path. No coordinates, proximity or name matching.
export function assignments(county: string, area: string): Assignment[] {
  if (!/^\d{2}$/.test(county) || !/^\d{6}$/.test(area)) return [];
  return Object.entries(areas[county]?.[area] ?? {})
    .map(([code, range]) => ({ district: districts[code], range }))
    .sort((a, b) => a.range[0] - b.range[0]);
}

// Keep the same grade semantics in a search card and on the map. A single
// district can span several selected bands. A middle band can also be split
// across districts, so selecting it must keep both rows.
export function visibleAssignments(
  rows: Assignment[],
  selected: Level[],
  priority?: District,
) {
  const choices = rows.filter(
    ({ range }) => activeLevels([range], selected).length,
  );
  if (priority)
    choices.sort(
      (a, b) =>
        Number(b.district.cds === priority.cds) -
        Number(a.district.cds === priority.cds),
    );
  return choices;
}

// Preserve splits and explicit gaps even within a single school level.
export function byLevel(rows: Assignment[], level: Level) {
  const band = levels.find((l) => l.id === level)!;
  const parts: { district?: District; range: Range }[] = [];
  for (let n: number = band.range[0]; n <= band.range[1]; n++) {
    const district = rows.find(
      (r) => r.range[0] <= n && r.range[1] >= n,
    )?.district;
    const previous = parts.at(-1);
    if (previous && previous.district === district) previous.range[1] = n;
    else parts.push({ district, range: [n, n] });
  }
  return parts;
}

export function areaCode(input: string) {
  const match = input
    .trim()
    .match(/^(?:(\d{1,3})\s*[-–.]\s*(\d{1,3})|(\d{1,6}))$/);
  if (!match) return "";
  return match[3]
    ? match[3].padStart(6, "0")
    : match[1].padStart(3, "0") + match[2].padStart(3, "0");
}

export function formatArea(area: string) {
  return area.slice(0, 3) + "-" + area.slice(3);
}
