import L from "leaflet";
import { type Home, inside, money } from "../lib/homes.ts";
import { latLng } from "./base.ts";
import { type Shape, type Drawing } from "./areas.ts";
import { span, type District, type Point } from "../lib/districts.ts";

import { box, touches, packPins, comparePins, type Box } from "./packing.ts";
import type { Compared } from "../lib/comparison.ts";

type Slot = { x: number; y: number };
export type Label = Slot & {
  r: Drawing;
  lines: string[];
  width: number;
  grades?: string;
  anchor?: Slot;
};
export function pinLabel(h: Home) {
  return money(h.price) + (h.starting ? "+" : "");
}

export function comparisonPins(map: L.Map, items: Compared[], blocked: Box[]) {
  if (!items.length) return [];
  const origin = map.containerPointToLayerPoint([0, 0]);
  const sites = items.flatMap((item) => {
    const point = latLng(item.detail.parcel.point);
    if (!map.getBounds().contains(point)) return [];
    const { x, y } = map.latLngToContainerPoint(point);
    return [{ x, y, item }];
  });
  // At regional scale leave space around the point for the district itself.
  return comparePins(
    sites,
    map.getSize(),
    blocked,
    map.getZoom() < 11 ? 42 : 24,
  ).map((pin) => ({
    ...pin,
    x: pin.x + origin.x,
    y: pin.y + origin.y,
    tip: [pin.tip[0] + origin.x, pin.tip[1] + origin.y] as Point,
  }));
}
export function positionPins(map: L.Map, homes: Home[], blocked: Box[]) {
  const origin = map.containerPointToLayerPoint([0, 0]);
  const b = map.getBounds();
  const sites = homes
    .filter((h) =>
      inside(h.point, [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()]),
    )
    .map((item) => {
      const { x, y } = map.latLngToContainerPoint(latLng(item.point));
      return { x, y, item };
    })
    .sort((a, b) => a.y - b.y);
  const compact = window.matchMedia("(max-width: 640px)").matches;
  return packPins(sites, map.getSize(), map.getZoom(), blocked, compact).map(
    (pin) => ({
      ...pin,
      x: pin.x + origin.x,
      y: pin.y + origin.y,
      tip: [pin.tip[0] + origin.x, pin.tip[1] + origin.y] as Point,
    }),
  );
}

const world = new WeakMap<Shape, L.Point[][]>();
function project(shape: Shape) {
  if (world.has(shape)) return world.get(shape)!;
  const geometry = shape.geometry;
  const coords =
    geometry.type === "Polygon"
      ? geometry.coordinates
      : geometry.coordinates.flat(1);
  const rings = coords.map((ring) =>
    ring.map(([lng, lat]) =>
      L.CRS.EPSG3857.latLngToPoint(new L.LatLng(lat, lng), 0),
    ),
  );
  world.set(shape, rings);
  return rings;
}

// Label anchors are inside the displayed polygon. A scan line through all
// shells and holes yields candidate interior spans without changing the
// underlying geometry or moving a label across a district boundary.
function spans(shape: Shape, map: L.Map, exact = false) {
  const scale = map.getZoomScale(map.getZoom(), 0);
  const offset = map.getPixelBounds().min!;
  const size = map.getSize();
  const bounds = L.bounds([-2, -2], [size.x + 2, size.y + 2]);
  const rings = project(shape)
    .map((ring) =>
      L.PolyUtil.clipPolygon(
        ring.map(
          (p) => new L.Point(p.x * scale - offset.x, p.y * scale - offset.y),
        ),
        bounds,
        false,
      ),
    )
    .filter((r) => r.length > 2)
    .map((r) => (exact ? r : L.LineUtil.simplify(r, 0.55)));
  return (y: number) => {
    const xs: number[] = [];
    for (const ring of rings) {
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const a = ring[i],
          b = ring[j];
        if ((a.y <= y && b.y > y) || (b.y <= y && a.y > y)) {
          xs.push(a.x + ((y - a.y) * (b.x - a.x)) / (b.y - a.y));
        }
      }
    }
    xs.sort((a, b) => a - b);
    const runs: Point[] = [];
    for (let i = 0; i + 1 < xs.length; i += 2) runs.push([xs[i], xs[i + 1]]);
    return runs;
  };
}
function labelLines(d: District, focused: boolean) {
  const short = focused
    ? d.name
    : d.name.replace(/ Union Elementary$/, " Union");
  if (short.length <= 17) return [short];
  const words = short.split(" ");
  let result = [short];
  let best = short.length;
  for (let i = 1; i < words.length; i++) {
    const rows = [words.slice(0, i).join(" "), words.slice(i).join(" ")];
    const longest = Math.max(...rows.map((r) => r.length));
    if (longest < best) {
      best = longest;
      result = rows;
    }
  }
  return result;
}
function findLabel(
  map: L.Map,
  r: Drawing,
  blocked: Box[],
  w: number,
  h: number,
) {
  const size = map.getSize();
  const anchor = map.latLngToContainerPoint(latLng(r.district.center));
  const x0 = Math.max(0, Math.min(size.x, anchor.x)),
    y0 = Math.max(0, Math.min(size.y, anchor.y));
  const [west, south, east, north] = r.district.bounds;
  const bounds = L.bounds(
    map.latLngToContainerPoint([north, west]),
    map.latLngToContainerPoint([south, east]),
  );
  if (bounds.getSize().x < w * 0.72 || bounds.getSize().y < h + 12) return;
  const get = spans(r.feature, map);
  let best = -Infinity,
    placement: Slot | undefined;
  const top = Math.max(h / 2 + 10, bounds.min!.y),
    bottom = Math.min(size.y - h / 2 - 15, bounds.max!.y);
  for (let y = top; y <= bottom; y += 17) {
    const upper = get(y - h * 0.65),
      lower = get(y + h * 0.65);
    for (const [a, b] of get(y)) {
      const length = b - a;
      if (length < w * 0.78) continue;
      for (const frac of [0.5, 0.33, 0.67, 0.18, 0.82]) {
        const x = a + length * frac;
        if (x < w / 2 + 8 || x > size.x - w / 2 - 8) continue;
        const rect = box(x, y, w, h);
        if (blocked.some((t) => touches(rect, t, 10))) continue;
        const depth = Math.min(x - a, b - x);
        const v = [upper, lower].map((xs) =>
          xs.reduce((m, [s, e]) => Math.max(m, Math.min(x - s, e - x)), 0),
        );
        const clearance = Math.min(depth, ...v);
        if (clearance < w * 0.22) continue;
        const distance = Math.hypot(x - x0, y - y0);
        const central = Math.hypot(x - size.x / 2, y - size.y / 2);
        const score =
          Math.min(clearance, 126) * 1.7 -
          distance * 0.23 -
          central * 0.095 +
          Math.min(depth, 165) * 0.15;
        if (score > best) {
          best = score;
          placement = { x, y };
        }
      }
    }
  }
  return placement;
}
// At Bay Area scale a whole district can be smaller than one marker.
// Search for a visible point on the displayed polygon with space for the
// leader tip. Do not use a parcel point as a proxy for the district.
function smallAnchor(map: L.Map, r: Drawing, blocked: Box[]) {
  const [west, south, east, north] = r.district.bounds;
  const top = Math.max(5, map.latLngToContainerPoint([north, west]).y);
  const bottom = Math.min(
    map.getSize().y - 5,
    map.latLngToContainerPoint([south, east]).y,
  );
  const get = spans(r.feature, map, true);
  let best = 1;
  let anchor: Slot | undefined;
  for (let y = top; y <= bottom; y += Math.max(1, (bottom - top) / 35)) {
    for (const [a, b] of get(y)) {
      for (const f of [0.5, 0.25, 0.75]) {
        const x = a + (b - a) * f;
        const clearance = Math.min(b - x, x - a, bottom - y, y - top);
        if (
          clearance <= best ||
          blocked.some((rect) => touches(rect, box(x, y, 6, 6), 1))
        )
          continue;
        best = clearance;
        anchor = { x, y };
      }
    }
  }
  return anchor;
}
// Small districts may not have room for their own name next to a parcel pin.
// Keep a leader to an interior anchor for selected districts.
function callout(map: L.Map, r: Drawing, blocked: Box[], w: number, h: number) {
  const anchor =
    findLabel(map, r, blocked, 8, 7) ?? smallAnchor(map, r, blocked);
  if (!anchor) return;
  const size = map.getSize();
  const left = w / 2 + 8,
    right = size.x - left,
    top = h / 2 + 8,
    bottom = size.y - top;
  for (let radius = Math.max(h / 2 + 16, 39); radius <= 155; radius += 10) {
    for (let i = 0; i < 16; i++) {
      const a = (i * Math.PI) / 8;
      const x = anchor.x + Math.sin(a) * radius,
        y = anchor.y - Math.cos(a) * radius;
      if (x < left || x > right || y < top || y > bottom) continue;
      const rect = box(x, y, w, h);
      if (
        touches(rect, box(anchor.x, anchor.y, 5, 5), 9) ||
        blocked.some((b) => touches(rect, b, 8))
      )
        continue;
      return { x, y, anchor };
    }
  }
}
export function positionLabels(
  map: L.Map,
  regions: Drawing[],
  blocked: Box[],
  focus: string[],
  overview: boolean,
  showGrades: boolean,
  propertyGrades: Record<string, string>,
) {
  const labels: Label[] = [];
  const origin = map.containerPointToLayerPoint([0, 0]);
  const ordered = [...regions].sort((a, b) => {
    function priority(r: Drawing) {
      const [w, s, e, n] = r.district.bounds;
      return (
        (focus.includes(r.district.cds) ? 10 : 0) +
        (r.dashed ? 0 : 2) +
        (overview ? -1 : 1) * (e - w) * (n - s)
      );
    }
    return priority(b) - priority(a);
  });
  const seen = new Set<string>();
  for (const r of ordered) {
    const d = r.district;
    if (seen.has(d.cds)) continue;
    if (overview && !focus.includes(d.cds)) continue;
    const focused = focus.includes(d.cds);
    const lines = labelLines(d, focused);
    const grades =
      propertyGrades[d.cds] ??
      (showGrades && d.ranges.length === 1 ? span(d.ranges[0]) : undefined);
    const length = Math.max(...lines.map((t) => t.length));
    const height = lines.length * 17 + 10 + (grades ? 16 : 0);
    let h = height + (overview ? 7 : 0);
    let w = overview
      ? length * 8 + 47
      : focused
        ? length * 8 + 32
        : length * 7.2 + 25;
    let p = findLabel(map, r, blocked, w, h);
    let anchor: Slot | undefined;
    if (!p && focused) {
      // A long name can be wider than a narrow district, especially on a
      // phone. Reserve a solid backdrop so the leader stays behind the text.
      h = height + 7;
      w = length * 8 + 47;
      const off = callout(map, r, blocked, w, h);
      if (off) {
        p = off;
        anchor = { x: off.anchor.x + origin.x, y: off.anchor.y + origin.y };
      }
    }
    if (p) {
      labels.push({
        x: p.x + origin.x,
        y: p.y + origin.y,
        r,
        lines,
        width: w,
        grades,
        anchor,
      });
      blocked.push(box(p.x, p.y, w, h + 18));
      seen.add(d.cds);
    }
  }
  return labels;
}
