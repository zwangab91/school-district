import {
  mappedAgencies,
  type MapShape,
  type Region,
  type BoundarySource,
} from "../lib/geography.ts";
import type { Assignment, Point } from "../lib/districts.ts";
import type { Parcel } from "../lib/parcels.ts";

// A display diagnostic only. Check one already named outline at a time.
// Never search for a district containing this point. A pin can be a parcel
// centroid or a representative point. Neither certifies a legal boundary.
function inPart([x, y]: Point, rings: GeoJSON.Position[][]) {
  let inside = false;
  if (!rings.length) throw new Error("Missing polygon");
  for (const ring of rings) {
    const last = ring[ring.length - 1];
    if (ring.length < 4 || ring[0][0] !== last[0] || ring[0][1] !== last[1])
      throw new Error("Missing closed ring");
    for (let i = 1; i < ring.length; i++) {
      const [ax, ay] = ring[i - 1],
        [bx, by] = ring[i];
      if ((y < ay && y < by) || (y > ay && y > by)) continue;
      const side = (bx - ax) * (y - ay) - (by - ay) * (x - ax);
      // Include the edge itself. Count crossings at a shared vertex once.
      if (side === 0 && x >= Math.min(ax, bx) && x <= Math.max(ax, bx))
        return true;
      const crossesY = ay > y !== by > y;
      const toRight = side > 0 === by > ay;
      if (crossesY && toRight) inside = !inside;
    }
  }
  return inside;
}
export function coversPin(point: Point, shape: MapShape["geometry"]) {
  if (!shape.coordinates.length || !point.every(Number.isFinite))
    throw new Error("Invalid pin or outline");
  return shape.type === "Polygon"
    ? inPart(point, shape.coordinates)
    : shape.coordinates.some((rings) => inPart(point, rings));
}

type Loader = (file: string) => Promise<Region[]>;
interface Observation {
  outside: string[];
  unavailable: boolean;
}
export type PinReport = Record<BoundarySource, Observation>;

async function inspectRow(
  row: Assignment,
  point: Point,
  source: BoundarySource,
  load: Loader,
) {
  const education = source === "education";
  const record = education ? mappedAgencies[row.district.cds] : row.district;
  const file = (education ? "education-" : "boundaries-") + record.county;
  const shapes = (await load(file)).filter(
    (r) => r.district.code === record.code,
  );
  // Healdsburg has a different footprint for its lower grades.
  // Test those grades only if actually listed for this parcel's tax area.
  const split = record.ranges.length > 1;
  const check = (lower: boolean) => {
    const outline = shapes.find((r) => r.lower === lower);
    if (!outline) throw new Error("Missing recorded outline");
    return coversPin(point, outline.feature.geometry);
  };
  if (!split) return check(false) ? [] : [record.name];
  const outside: string[] = [];
  if (row.range[0] <= 6 && !check(true)) outside.push(record.name + " (K–6)");
  if (row.range[1] >= 7 && !check(false)) outside.push(record.name + " (7–12)");
  return outside;
}

export async function checkPin(
  p: Pick<Parcel, "assignments" | "point">,
  load: Loader,
): Promise<PinReport> {
  async function inspect(source: BoundarySource): Promise<Observation> {
    const rows = await Promise.allSettled(
      p.assignments.map((row) => inspectRow(row, p.point, source, load)),
    );
    return {
      outside: rows.flatMap((r) => (r.status === "fulfilled" ? r.value : [])),
      unavailable: rows.some((r) => r.status === "rejected"),
    };
  }
  const [education, tax] = await Promise.all([
    inspect("education"),
    inspect("tax"),
  ]);
  return { education, tax };
}

const names = new Intl.ListFormat("en-US", { type: "conjunction" });
export function pinWarning(report: PinReport | undefined) {
  if (
    !report ||
    (!report.education.outside.length && !report.tax.outside.length)
  )
    return;
  const education = names.format(report.education.outside);
  const tax = names.format(report.tax.outside);
  const maps =
    education === tax
      ? [education + " on both state maps"]
      : [
          education && education + " on the education map",
          tax && tax + " on the tax map",
        ].filter(Boolean);
  return "The approximate pin falls outside " + maps.join(" and ") + ".";
}
