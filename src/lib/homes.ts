import inventory from "../data/rentals.json" with { type: "json" };
import records from "../data/listing-parcels.json" with { type: "json" };
import { asParcel, type ParcelRow } from "./parcels.ts";
import { localities } from "./navigation.ts";
import {
  drawsGrades,
  layerPairs,
  mappedAgencies,
  type BoundarySource,
} from "./geography.ts";
import {
  activeLevels,
  allLevels,
  counties,
  districtGroup,
  districts,
  type Assignment,
  type District,
  type Extent,
  type Point,
  type Level,
} from "./districts.ts";

export function rentalDate(date: string) {
  return new Date(date + "T12:00:00Z").toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}
export const snapshot = rentalDate(inventory.captured);
export const homeTypes = ["Apartment", "House", "Townhouse", "Condo", "Duplex"];
const parcels = records as unknown as Record<string, ParcelRow>;

export const homes = inventory.items.map((item, index) => {
  const parcel = asParcel(parcels[item.county + ":" + item.apn]);
  const street = parcel.street + (item.unit ? " #" + item.unit : "");
  const location = parcel.city + ", CA " + item.zip;
  return {
    ...item,
    parcel,
    street,
    location,
    city: parcel.city,
    point: parcel.point,
    index,
  };
});
export type Home = (typeof homes)[number];
export const homesById = new Map(homes.map((h) => [h.id, h]));
export function money(n: number) {
  return "$" + n.toLocaleString("en-US");
}
export function count(n: number, word: string, plural = word + "s") {
  return n.toLocaleString("en-US") + " " + (n === 1 ? word : plural);
}

export type View = {
  center: Point;
  zoom: number;
  bounds: Extent;
  fitted?: boolean;
};
export type Target =
  | { center: Point; zoom: number }
  | { bounds: Extent; maxZoom?: number; phoneZoom?: number; frame?: boolean };
export interface SearchArea {
  label: string;
  title: string;
  target: Target;
  county?: string;
  kind?: string;
}
export type Mode = "rent" | "districts";
export type Sort =
  | "Top picks"
  | "Price (low to high)"
  | "Price (high to low)"
  | "Most bedrooms"
  | "Largest area";
export const sorts: Sort[] = [
  "Top picks",
  "Price (low to high)",
  "Price (high to low)",
  "Most bedrooms",
  "Largest area",
];
export interface Filters {
  min: number | null;
  max: number | null;
  beds: number | null;
  baths: number | null;
  exact: boolean;
  types: string[];
  district: string;
}
export const initialFilters: Filters = {
  min: null,
  max: null,
  beds: null,
  baths: null,
  exact: false,
  types: [],
  district: "",
};
export function hasFilters(f: Filters) {
  return (
    f.min !== null ||
    f.max !== null ||
    f.beds !== null ||
    f.baths !== null ||
    f.types.length > 0 ||
    !!f.district
  );
}
export function matches(home: Home, f: Filters) {
  return (
    (f.min === null || home.price >= f.min) &&
    (f.max === null || home.price <= f.max) &&
    (f.beds === null ||
      (f.beds === 0 || f.exact ? home.beds === f.beds : home.beds >= f.beds)) &&
    (f.baths === null || home.baths >= f.baths) &&
    (!f.types.length || f.types.includes(home.type)) &&
    (!f.district ||
      home.parcel.assignments.some(
        (row) => row.district.cds === districts[f.district]?.cds,
      ))
  );
}
export function sorted(h: Home[], sort: Sort) {
  return [...h].sort((a, b) => {
    if (sort === "Price (low to high)") return a.price - b.price;
    if (sort === "Price (high to low)") return b.price - a.price;
    if (sort === "Most bedrooms") return b.beds - a.beds;
    if (sort === "Largest area") return b.sqft - a.sqft;
    return a.index - b.index;
  });
}

export function inside([x, y]: Point, [west, south, east, north]: Extent) {
  return west <= x && x <= east && south <= y && y <= north;
}
export function overlaps(a: Extent, b: Extent) {
  return a[0] <= b[2] && a[2] >= b[0] && a[1] <= b[3] && a[3] >= b[1];
}
export function extentOf(points: Point[]): Extent {
  const xs = points.map((p) => p[0]),
    ys = points.map((p) => p[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}
export function union(extents: Extent[]) {
  return extentOf(
    extents.flatMap(([w, s, e, n]) => [
      [w, s],
      [e, n],
    ]),
  );
}
export const countyExtents = Object.fromEntries(
  Object.keys(counties).map((county) => [
    county,
    union(Object.values(counties[county].districts).map((d) => d.bounds)),
  ]),
);
function displayBounds(ids: Set<string>, source: BoundarySource) {
  return Object.values(source === "education" ? mappedAgencies : districts)
    .filter((d) => ids.has(d.cds))
    .map((d) => d.bounds);
}
export function districtArea(
  d: District,
  source: BoundarySource = "education",
  levels: Level[] = allLevels,
): SearchArea {
  // Use the complete district index, including outlines outside the
  // current viewport and any additional counties of joint districts.
  // The property results still use just the district the user chose.
  const ids = new Set([d.cds]);
  const selectedVisible = activeLevels(d.ranges, levels).length > 0;
  for (const [lower, upper] of layerPairs(source, d.cds)) {
    const showLower = drawsGrades(mappedAgencies[lower], levels, true);
    const showUpper = drawsGrades(mappedAgencies[upper], levels, false);
    // With just 9–12 on, a K–8 filter still needs its high school's
    // extent. With both on, require the actual overlapping footprints.
    if (
      (showLower && showUpper) ||
      (!selectedVisible && (showLower || showUpper))
    ) {
      ids.add(lower);
      ids.add(upper);
    }
  }
  const bounds = union(displayBounds(ids, source));
  return {
    label: d.name,
    title: d.name + " rentals",
    county: districtGroup(d).records.length === 1 ? d.county : undefined,
    target: { bounds, frame: true },
  };
}
// A manual TRA can frame agencies without acquiring a property or pin.
export function assignmentFrame(
  rows: Assignment[],
  levels: Level[],
  source: BoundarySource = "education",
  point?: Point,
): Target | undefined {
  const active = new Set(
    rows
      .filter((r) => activeLevels([r.range], levels).length)
      .map((r) => r.district.cds),
  );
  const extents = displayBounds(active, source);
  if (!extents.length) return;
  if (point) extents.push([...point, ...point]);
  return { bounds: union(extents), frame: true };
}
export function districtFrame(
  parcel: Home["parcel"],
  levels: Level[],
  source: BoundarySource = "education",
) {
  return assignmentFrame(parcel.assignments, levels, source, parcel.point);
}
export function countyArea(code: string): SearchArea {
  const name = counties[code].name + " County";
  return {
    label: name,
    county: code,
    title: name + " rentals",
    target: { bounds: countyExtents[code] },
  };
}

export const initialArea: SearchArea = {
  label: "Campbell, CA",
  county: "43",
  kind: "City",
  title: "Rentals near Campbell",
  target: { bounds: [-122.002, 37.244, -121.9, 37.319], phoneZoom: 13.05 },
};
export const bayArea: SearchArea = {
  label: "San Francisco Bay Area",
  kind: "Region",
  title: "Bay Area rentals",
  target: { bounds: [-122.98, 37.0, -121.42, 38.58] },
};

// Camera positions for browsing only. Never used to resolve an address.
const preferred: Record<string, [number, number, number]> = {
  "San Francisco": [-122.434, 37.772, 12.4],
  "San Jose": [-121.896, 37.312, 11.8],
  Oakland: [-122.246, 37.811, 12.4],
  Berkeley: [-122.264, 37.866, 13],
  "Santa Clara": [-121.973, 37.357, 12.6],
  "Los Gatos": [-121.967, 37.245, 13.1],
  Saratoga: [-122.021, 37.271, 13.2],
  Sunnyvale: [-122.034, 37.372, 12.7],
  Cupertino: [-122.034, 37.319, 12.8],
  "Los Altos": [-122.11, 37.37, 12.4],
  "Mountain View": [-122.084, 37.386, 12.8],
  "Palo Alto": [-122.136, 37.437, 12.6],
  Milpitas: [-121.9, 37.432, 12.6],
  "Morgan Hill": [-121.65, 37.125, 12.4],
  Gilroy: [-121.575, 37.01, 12.3],
  Alameda: [-122.254, 37.767, 12.8],
  Fremont: [-121.975, 37.55, 11.9],
  "San Leandro": [-122.152, 37.718, 12.5],
  Hayward: [-122.07, 37.653, 12.2],
  Newark: [-122.035, 37.532, 12.8],
  "Castro Valley": [-122.079, 37.701, 13],
  Livermore: [-121.764, 37.689, 12.4],
  Pleasanton: [-121.891, 37.663, 12.4],
  Dublin: [-121.91, 37.714, 12.6],
  "Union City": [-122.044, 37.596, 12.3],
  Emeryville: [-122.289, 37.838, 13],
  "San Mateo": [-122.314, 37.561, 12.4],
  "Redwood City": [-122.236, 37.483, 12.5],
  "Daly City": [-122.466, 37.689, 12.5],
  "South San Francisco": [-122.421, 37.655, 12.6],
  Burlingame: [-122.364, 37.577, 13],
  "Menlo Park": [-122.184, 37.456, 13],
  "Foster City": [-122.269, 37.556, 13],
  "San Carlos": [-122.262, 37.5, 13],
  "Walnut Creek": [-122.06, 37.905, 12.4],
  "San Ramon": [-121.963, 37.764, 12.5],
  Richmond: [-122.344, 37.941, 12.5],
  Concord: [-122.017, 37.976, 12.2],
  Danville: [-121.989, 37.82, 12.5],
  Lafayette: [-122.119, 37.89, 12.5],
  "San Rafael": [-122.527, 37.975, 12.5],
  "Mill Valley": [-122.536, 37.907, 12.5],
  Novato: [-122.565, 38.1, 12.3],
  Sausalito: [-122.486, 37.859, 13],
  Vallejo: [-122.247, 38.112, 12],
  Fairfield: [-122.05, 38.256, 12],
  Vacaville: [-121.987, 38.36, 12.1],
  Dixon: [-121.822, 38.441, 13],
  "Santa Rosa": [-122.69, 38.449, 12],
  Sebastopol: [-122.824, 38.4, 13],
  Windsor: [-122.817, 38.55, 13],
  Napa: [-122.29, 38.311, 12.3],
  Sonoma: [-122.458, 38.293, 12.6],
  Petaluma: [-122.637, 38.235, 12.3],
  Healdsburg: [-122.87, 38.612, 12.4],
};
const favorites = Object.keys(preferred);
export const places: SearchArea[] = [
  initialArea,
  bayArea,
  ...localities
    .filter(([name]) => name !== "Campbell")
    .map(([name, county, kind, x, y, z]) => {
      const duplicate =
        kind === "Community" &&
        localities.some(([n, c]) => n === name && c !== county);
      const [lng, lat, zoom] = (!duplicate && preferred[name]) || [x, y, z];
      const label = duplicate
        ? name + ", " + counties[county].name + " County"
        : name + ", CA";
      return {
        label,
        county,
        kind,
        title: "Rentals near " + (duplicate ? label : name),
        target: { center: [lng, lat] as Point, zoom },
        rank:
          !duplicate && preferred[name]
            ? favorites.indexOf(name)
            : favorites.length + Number(kind === "Community"),
      };
    })
    .sort((a, b) => a.rank - b.rank)
    .map(({ rank, ...area }) => area),
];

export interface SearchState {
  outlines: BoundarySource;
  area: SearchArea;
  filters: Filters;
  mode: Mode;
  levels: Level[];
  sort: Sort;
}

export const initialState: SearchState = {
  outlines: "education",
  area: initialArea,
  filters: initialFilters,
  mode: "rent",
  levels: allLevels,
  sort: "Top picks",
};
export interface SavedSearch extends SearchState {
  id: string;
  name: string;
  camera?: View;
}

export type Detail = { parcel: Home["parcel"]; home?: Home };
export type Modal =
  | { kind: "sources"; county?: string }
  | { kind: "record"; parcel: Home["parcel"] }
  | { kind: "residence"; parcel: Home["parcel"] }
  | { kind: "district"; district: District }
  | { kind: "area"; county?: string }
  | { kind: "saved"; picking?: boolean }
  | { kind: "save" }
  | { kind: "key" }
  | { kind: "gallery"; home: Home; index: number };
