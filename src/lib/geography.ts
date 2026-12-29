import metadata from "../data/education.json" with { type: "json" };
import overlapsBySource from "../data/layer-overlaps.json" with { type: "json" };
import {
  activeLevels,
  districts,
  type Assignment,
  type District,
  type Extent,
  type Level,
  type Point,
} from "./districts.ts";

// A map source controls only the geometry, labels and camera. The agency
// in a parcel result is always taken from its county + tax roll records.
export type BoundarySource = "education" | "tax";
export const educationMap = {
  source: metadata.source,
  service: metadata.service,
  edition: metadata.edition.replace("-", "–"),
  item: metadata.item,
  version: metadata.version,
};

interface Outline {
  code: string;
  object: number;
  center: Point;
  bounds: Extent;
}
const index = metadata.districts as unknown as Record<string, Outline>;

export function educationRecord(cds: string) {
  if (!Object.hasOwn(index, cds)) throw new Error("Unknown education boundary");
  return (
    educationMap.service +
    "/query?" +
    new URLSearchParams({
      where: "CDCode='" + cds + "'",
      outFields: "OBJECTID,Year,CDCode,CDSCode,DistrictName,DistrictType",
      returnGeometry: "false",
      f: "pjson",
    })
  );
}

export function matchesEducationRecord(cds: string, rows: unknown) {
  if (!Object.hasOwn(index, cds) || !Array.isArray(rows) || rows.length !== 1)
    return false;
  const d = districts[index[cds].code];
  const values = rows[0]?.attributes;
  return (
    !!values &&
    values.CDCode === cds &&
    values.CDSCode === cds + "0000000" &&
    values.OBJECTID === index[cds].object &&
    values.Year === metadata.edition &&
    values.DistrictName === d.name &&
    values.DistrictType?.toLowerCase() === d.kind
  );
}

export const mappedAgencies: Record<string, District> = Object.fromEntries(
  Object.entries(index).map(([cds, { code, center, bounds }]) => {
    const d = districts[code];
    if (d.cds !== cds) throw new Error("Mismatched education boundary");
    // Only the position of the label and the camera change. Keep reviewed
    // local grade ranges, even where Census grade fields differ.
    return [cds, { ...d, center, bounds }];
  }),
);

// Only direct overlaps in the displayed edition. Following the graph a
// second time would add Sunnyvale to a search for Cupertino Union.
export function layerPairs(source: BoundarySource, selected: string) {
  return overlapsBySource[source].filter(
    ([lower, upper]) => lower === selected || upper === selected,
  );
}

// The map and its camera must agree about which footprint is enabled.
// Healdsburg has distinct K–6 and 7–12 footprints, both in a middle view.
export function drawsGrades(d: District, levels: Level[], lower: boolean) {
  if (d.ranges.length === 1) return activeLevels(d.ranges, levels).length > 0;
  return (
    levels.includes("middle") || levels.includes(lower ? "primary" : "high")
  );
}

export type MapShape = GeoJSON.Feature<
  GeoJSON.MultiPolygon | GeoJSON.Polygon,
  { code: string; cds?: string; lower?: boolean }
>;
interface Collection {
  item?: string;
  version?: number;
  features: MapShape[];
}
export interface Region {
  feature: MapShape;
  district: District;
  lower: boolean;
}

// A tax area can list Healdsburg only for grades 7–12, even when its
// selected "middle" band also includes grade 6 in a separate district.
// Keep the extra K–6 footprint only for rows that include those grades.
export function matchesAreaOutline(region: Region, rows: Assignment[]) {
  return rows.some(
    ({ district, range }) =>
      district.cds === region.district.cds && (!region.lower || range[0] <= 6),
  );
}

// Require an exact edition, an unambiguous agency ID and the full set of
// features for a file. A missing file must not switch the map silently.
export function unpackRegions(key: string, data: Collection): Region[] {
  const [set, county] = key.split("-");
  const cde = set === "education";
  if (
    (set !== "boundaries" && !cde) ||
    (cde
      ? data.item !== educationMap.item || data.version !== educationMap.version
      : data.item !== undefined)
  )
    throw new Error("Unexpected boundary edition");
  const expected = new Set<string>();
  for (const d of Object.values(cde ? mappedAgencies : districts)) {
    if (d.county !== county) continue;
    expected.add(d.code);
    if (d.ranges.length > 1) expected.add(d.code + "-lower");
  }
  if (!expected.size || expected.size !== data.features.length)
    throw new Error("Incomplete boundary set");
  return data.features.map((feature) => {
    const { code, cds, lower = false } = feature.properties;
    const district = cde && cds ? mappedAgencies[cds] : districts[code];
    if (
      !district ||
      district.code !== code ||
      (cde ? district.cds !== cds : cds !== undefined) ||
      !expected.delete(code + (lower ? "-lower" : "")) ||
      !["Polygon", "MultiPolygon"].includes(feature.geometry.type) ||
      !feature.geometry.coordinates.length
    )
      throw new Error("Unexpected boundary feature");
    return { feature, district, lower };
  });
}
