import palette from "./palette.json" with { type: "json" };
import colorIds from "../data/district-colors.json" with { type: "json" };
import L from "leaflet";
import {
  districts,
  activeLevels,
  type District,
  type Level,
  type Extent,
} from "../lib/districts.ts";
import { fetchData } from "../lib/data.ts";
import { overlaps } from "../lib/homes.ts";
import { inViewport } from "./viewport.ts";

export type Shape = GeoJSON.Feature<
  GeoJSON.MultiPolygon | GeoJSON.Polygon,
  { code: string; lower?: boolean }
>;
export interface Region {
  feature: Shape;
  district: District;
  lower: boolean;
}
export type Drawing = Region & { dashed: boolean };
const loaded = new Map<string, Promise<Region[]>>();
export function getRegions(county: string) {
  if (!loaded.has(county)) {
    loaded.set(
      county,
      fetchData<{ features: Shape[] }>("boundaries-" + county + ".gz")
        .then(({ features }) =>
          features.map((feature) => ({
            feature,
            district: districts[feature.properties.code],
            lower: !!feature.properties.lower,
          })),
        )
        .catch((e) => {
          loaded.delete(county);
          throw e;
        }),
    );
  }
  return loaded.get(county)!;
}

const colors: Record<string, number> = colorIds;
export function districtColor(d: District) {
  const [line, text, light] = palette[colors[d.cds]];
  return { line, text, light };
}

export function drawings(
  regions: Region[],
  levels: Level[],
  box: Extent,
): Drawing[] {
  const showLower = levels.some((l) => l !== "high");
  const result: Drawing[] = [];
  for (const r of regions) {
    const { district: d } = r;
    if (
      !overlaps(d.bounds, box) ||
      !activeLevels(d.ranges, levels).length ||
      !inViewport(r.feature.geometry, box)
    )
      continue;
    // Healdsburg has different K–6 and upper-grade footprints. A middle
    // school view must show both rings to preserve the grade 7 split.
    const split = d.ranges.length > 1;
    if (
      split &&
      (r.lower
        ? !showLower
        : !(levels.includes("high") || levels.includes("middle")))
    )
      continue;
    const upper =
      d.ranges.every((range) => range[0] >= 7) || (split && !r.lower);
    result.push({ ...r, dashed: upper && showLower });
  }
  return result.sort((a, b) => Number(a.dashed) - Number(b.dashed));
}

export function styleFor(
  r: Drawing,
  focus: string[],
  z: number,
): L.PathOptions {
  const colors = districtColor(r.district);
  const highlight = focus.includes(r.district.cds);
  const dim = focus.length > 0 && !highlight;
  const dashed = r.dashed;
  const small = z < 11;
  return {
    color: colors.line,
    fillColor: colors.line,
    fillOpacity: dashed
      ? highlight && focus.length === 1
        ? 0.09
        : 0
      : dim
        ? 0.02
        : highlight
          ? 0.19
          : 0.087,
    weight: dim ? 1 : highlight ? 3.6 : dashed ? 3 : small ? 1.65 : 2.35,
    opacity: dim ? 0.35 : highlight ? 1 : dashed ? 0.98 : 0.88,
    dashArray: dashed ? "9 7" : undefined,
    lineCap: dashed ? "butt" : "round",
    lineJoin: "round",
    interactive: false,
  };
}

export function addBoundary(r: Drawing): L.GeoJSON {
  return L.geoJSON(r.feature, { interactive: false });
}
