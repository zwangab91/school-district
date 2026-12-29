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
  paired: boolean;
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
export function positionPins(
  map: L.Map,
  homes: Home[],
  blocked: Box[],
  edges: Box[],
) {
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
  return packPins(
    sites,
    map.getSize(),
    map.getZoom(),
    blocked,
    compact,
    edges,
  ).map((pin) => ({
    ...pin,
    x: pin.x + origin.x,
    y: pin.y + origin.y,
    tip: [pin.tip[0] + origin.x, pin.tip[1] + origin.y] as Point,
  }));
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

function screenRings(shape: Shape, map: L.Map, exact = false) {
  const scale = map.getZoomScale(map.getZoom(), 0);
  const offset = map.getPixelBounds().min!;
  const size = map.getSize();
  const bounds = L.bounds([-2, -2], [size.x + 2, size.y + 2]);
  return project(shape)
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
}

// Reserve the visible strokes, including the edges of holes, as a soft
// constraint for marker placement. Subdivide long diagonal segments so
// their bounding boxes don't rule out a large part of the map.
export function outlineEdges(map: L.Map, regions: Drawing[]) {
  const edges: Box[] = [];
  for (const r of regions)
    for (const ring of screenRings(r.feature, map))
      for (let i = 1; i < ring.length; i++) {
        const a = ring[i - 1],
          b = ring[i];
        const dx = b.x - a.x,
          dy = b.y - a.y;
        const n = Math.max(
          1,
          Math.ceil(Math.min(Math.abs(dx), Math.abs(dy)) / 5),
        );
        for (let j = 0; j < n; j++) {
          const t = (j + 0.5) / n;
          edges.push(
            box(a.x + dx * t, a.y + dy * t, Math.abs(dx) / n, Math.abs(dy) / n),
          );
        }
      }
  return edges;
}

// Label anchors are inside the displayed polygon. A scan line through all
// shells and holes yields candidate interior spans without changing the
// underlying geometry or moving a label across a district boundary.
function spans(shape: Shape, map: L.Map, exact = false) {
  const rings = screenRings(shape, map, exact);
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
function labelLines(d: District, focused: boolean, wrapAt = 17) {
  const short = focused
    ? d.name
    : d.name.replace(/ Union Elementary$/, " Union");
  if (short.length <= wrapAt) return [short];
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
  edges: Box[] = [],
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
  for (let y = top; y <= bottom; y += edges.length ? 6 : 17) {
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
        if (edges.some((edge) => touches(rect, edge, 3))) continue;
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
function interiorAnchors(map: L.Map, r: Drawing, blocked: Box[]) {
  const [west, south, east, north] = r.district.bounds;
  const top = Math.max(5, map.latLngToContainerPoint([north, west]).y);
  const bottom = Math.min(
    map.getSize().y - 5,
    map.latLngToContainerPoint([south, east]).y,
  );
  const get = spans(r.feature, map, true);
  const anchors: (Slot & { clearance: number })[] = [];
  for (let y = top; y <= bottom; y += Math.max(1, (bottom - top) / 35)) {
    for (const [a, b] of get(y)) {
      for (const f of [0.5, 0.25, 0.75]) {
        const x = a + (b - a) * f;
        const clearance = Math.min(b - x, x - a, bottom - y, y - top);
        if (
          clearance <= 1 ||
          blocked.some((rect) => touches(rect, box(x, y, 6, 6), 1))
        )
          continue;
        anchors.push({ x, y, clearance });
      }
    }
  }
  return anchors.sort((a, b) => b.clearance - a.clearance);
}
// Small districts may not have room for their own name next to a parcel pin.
// Keep a leader to an interior anchor for selected districts.
function callout(
  map: L.Map,
  r: Drawing,
  blocked: Box[],
  w: number,
  h: number,
  paired: boolean,
  edges: Box[],
) {
  // In overlapping areas the first name may block the best anchor for
  // the second. Try other points in that same polygon before giving up.
  const center = findLabel(map, r, blocked, 8, 7);
  const anchors: Slot[] =
    paired || !center ? interiorAnchors(map, r, blocked) : [];
  if (center) anchors.unshift(center);
  if (!anchors.length) return;
  const size = map.getSize();
  const left = w / 2 + 8,
    right = size.x - left,
    top = h / 2 + 8,
    bottom = size.y - top;
  // An external label can otherwise cover the very stretch of boundary
  // its leader points to. Prefer clear space next to the polygon.
  let fallback: (Slot & { anchor: Slot }) | undefined;
  for (
    let radius = Math.max(h / 2 + 16, 39);
    radius <= 155;
    radius += paired ? 4 : 10
  ) {
    for (const anchor of anchors) {
      for (let i = 0; i < 16; i++) {
        const a = (i * Math.PI) / 8;
        const x = anchor.x + Math.sin(a) * radius,
          y = anchor.y - Math.cos(a) * radius;
        if (x < left || x > right || y < top || y > bottom) continue;
        const rect = box(x, y, w, h);
        if (
          touches(rect, box(anchor.x, anchor.y, 5, 5), 9) ||
          blocked.some((b) => touches(rect, b, paired ? 5 : 8))
        )
          continue;
        if (paired) {
          const leader = box(
            (x + anchor.x) / 2,
            (y + anchor.y) / 2,
            Math.abs(x - anchor.x),
            Math.abs(y - anchor.y),
          );
          if (blocked.some((b) => touches(leader, b, 2))) continue;
          if (edges.some((b) => touches(b, rect, 4))) {
            fallback ??= { x, y, anchor };
            continue;
          }
        }
        return { x, y, anchor };
      }
    }
  }
  return fallback;
}
export function positionLabels(
  map: L.Map,
  regions: Drawing[],
  blocked: Box[],
  focus: string[],
  overview: boolean,
  showGrades: boolean,
  labelGrades: Record<string, string>,
  companions: string[],
  edges: Box[],
) {
  const labels: Label[] = [];
  const origin = map.containerPointToLayerPoint([0, 0]);
  const small = window.matchMedia(
    "(max-width: 640px), (max-height: 575px)",
  ).matches;
  const ordered = [...regions].sort((a, b) => {
    function priority(r: Drawing) {
      const [w, s, e, n] = r.district.bounds;
      return (
        (focus.includes(r.district.cds) ? 10 : 0) +
        (companions.includes(r.district.cds) ? 5 : 0) +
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
    // A high-school district can overlap ten smaller districts. Keep all
    // their colors, but let names fit naturally instead of blanketing a
    // crowded map with callouts. A pair or trio can be labelled together.
    const paired =
      (overview && focus.length === 2 && focused) ||
      (companions.length > 0 &&
        (focused || (companions.length <= 2 && companions.includes(d.cds))));
    const compact = paired && small;
    const lines = labelLines(d, focused || paired, compact ? 12 : 17);
    const grades =
      labelGrades[d.cds] ??
      (showGrades && d.ranges.length === 1 ? span(d.ranges[0]) : undefined);
    const length = Math.max(...lines.map((t) => t.length));
    const height = lines.length * 17 + 10 + (grades ? 16 : 0);
    const badgeWidth = length * 8 + (compact ? 23 : 47);
    const badgeHeight = height + (compact ? 0 : 7);
    const badge = overview || paired;
    let h = badge ? badgeHeight : height;
    let w = badge ? badgeWidth : focused ? length * 8 + 32 : length * 7.2 + 25;
    // When the upper district extends beyond the selected lower district,
    // try that part first. Both anchors must still be inside their polygons.
    const lower =
      paired && r.dashed && (!focused || overview)
        ? regions.find(
            (other) => !other.dashed && focus.includes(other.district.cds),
          )
        : undefined;
    let p: (Slot & { anchor?: Slot }) | undefined;
    if (lower) {
      const [west, south, east, north] = lower.district.bounds;
      const { x: left, y: top } = map.latLngToContainerPoint([north, west]);
      const { x: right, y: bottom } = map.latLngToContainerPoint([south, east]);
      const outside = [...blocked, { left, top, right, bottom }];
      p =
        findLabel(map, r, outside, w, h, edges) ??
        callout(map, r, outside, w, h, true, edges);
    }
    p ??= findLabel(map, r, blocked, w, h, edges);
    if (!p && (focused || paired)) {
      // A long name can be wider than a narrow district, especially on a
      // phone. Reserve a solid backdrop so the leader stays behind the text.
      h = badgeHeight;
      w = badgeWidth;
      p = callout(map, r, blocked, w, h, paired, edges);
    }
    if (p) {
      if (paired && p.anchor) blocked.push(box(p.anchor.x, p.anchor.y, 10, 10));
      labels.push({
        x: p.x + origin.x,
        y: p.y + origin.y,
        r,
        lines,
        width: w,
        grades,
        anchor: p.anchor && {
          x: p.anchor.x + origin.x,
          y: p.anchor.y + origin.y,
        },
        paired,
      });
      blocked.push(box(p.x, p.y, w, h + (paired ? 4 : 18)));
      seen.add(d.cds);
    }
  }
  return labels;
}
