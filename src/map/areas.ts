import palette from "./palette.json" with { type: "json" };
import colorIds from "../data/district-colors.json" with { type: "json" };
import overlapsBySource from "../data/layer-overlaps.json" with { type: "json" };
import type L from "leaflet";
import {
  activeLevels,
  span,
  type District,
  type Level,
  type Extent,
  type Range,
} from "../lib/districts.ts";
import { fetchData } from "../lib/data.ts";
import { countyExtents, overlaps } from "../lib/homes.ts";
import {
  mappedAgencies,
  unpackRegions,
  type BoundarySource,
  type Region,
  type MapShape,
} from "../lib/geography.ts";
import { inViewport } from "./viewport.ts";

export type { Region, MapShape as Shape };
export type Drawing = Region & { dashed: boolean };
const loaded = new Map<string, Promise<Region[]>>();

export function neededFiles(source: BoundarySource, box: Extent) {
  if (source === "tax")
    return Object.keys(countyExtents)
      .filter((c) => overlaps(countyExtents[c], box))
      .map((c) => "boundaries-" + c);
  // CDE shapes cross county lines. Their file group is just a storage key.
  return [
    ...new Set(
      Object.values(mappedAgencies)
        .filter((d) => overlaps(d.bounds, box))
        .map((d) => "education-" + d.county),
    ),
  ];
}

export function getRegions(key: string) {
  if (!loaded.has(key)) {
    loaded.set(
      key,
      fetchData<{ features: MapShape[] }>(key + ".gz")
        .then((data) => unpackRegions(key, data))
        .catch((e) => {
          loaded.delete(key);
          throw e;
        }),
    );
  }
  return loaded.get(key)!;
}

const colors: Record<string, number> = colorIds;
export function districtColor(d: District) {
  const [line, text, light] = palette[colors[d.cds]];
  return { line, text, light };
}

// A district filter picks one agency. Preserve its other visible grade
// layers without changing the results filter or assigning any property.
// Look only one step away: Cupertino and Sunnyvale overlap Fremont Union
// High, but selecting Cupertino must not also select Sunnyvale.
export function overlappingLayers(
  source: BoundarySource,
  selected: string,
  visible: Drawing[],
): string[] {
  // Check the actual visible footprints. An agency like Healdsburg can
  // have a solid lower outline as well as a different upper outline.
  const solid = new Set<string>();
  const dashed = new Set<string>();
  for (const r of visible) {
    (r.dashed ? dashed : solid).add(r.district.cds);
  }
  const related: string[] = [];
  for (const [lower, upper] of overlapsBySource[source]) {
    if (!solid.has(lower) || !dashed.has(upper)) continue;
    if (lower === selected) related.push(upper);
    if (upper === selected) related.push(lower);
  }
  return related;
}

// Clip the label to the enabled grades. Districts with two different
// footprints do not have a single unambiguous grade span on the map.
export function layerGrades(d: District, selected: Level[]) {
  if (d.ranges.length !== 1) return;
  const [start, end] = d.ranges[0];
  const parts: Range[] = [];
  for (const { range } of activeLevels(d.ranges, selected)) {
    const lo = Math.max(start, range[0]);
    const hi = Math.min(end, range[1]);
    const last = parts.at(-1);
    if (last && last[1] + 1 === lo) last[1] = hi;
    else parts.push([lo, hi]);
  }
  return parts.map(span).join(", ");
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
  { district, dashed }: Drawing,
  focus: string[],
  zoom: number,
): { line: L.PathOptions; casing?: L.PathOptions } {
  const colors = districtColor(district);
  const base: L.PathOptions = {
    color: colors.line,
    fillColor: colors.line,
    dashArray: dashed ? "9 7" : undefined,
    lineCap: dashed ? "butt" : "round",
    lineJoin: "round",
    interactive: false,
  };
  if (!focus.length)
    return {
      line: {
        ...base,
        weight: dashed ? 3 : zoom < 11 ? 1.65 : 2.35,
        opacity: dashed ? 0.98 : 0.88,
        fillOpacity: dashed ? 0 : 0.087,
      },
    };
  if (!focus.includes(district.cds))
    return {
      line: {
        ...base,
        weight: 1,
        opacity: 0.35,
        fillOpacity: dashed ? 0 : 0.02,
      },
    };
  if (!dashed)
    return {
      line: { ...base, weight: 3.8, opacity: 1, fillOpacity: 0.19 },
    };

  // Draw the same dashes slightly wider underneath. The white edge separates
  // coincident colors without shifting either district's actual geometry.
  const line = {
    ...base,
    color: colors.text,
    weight: 3.25,
    opacity: 1,
    dashArray: "10 10",
    lineCap: "round" as const,
    fillOpacity: focus.length === 1 ? 0.09 : 0.055,
  };
  return {
    line,
    casing: { ...line, color: "#fff", fill: false, weight: line.weight + 2 },
  };
}
