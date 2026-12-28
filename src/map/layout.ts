import L from "leaflet";
import { type Home, inside, money } from "../lib/homes.ts";
import { latLng } from "./base.ts";
import { type Shape, type Drawing } from "./areas.ts";
import type { District, Point } from "../lib/districts.ts";

export type Box = { left: number; top: number; right: number; bottom: number };
type Slot = { x: number; y: number };
export type Pin = Slot & {
  items: Home[];
  below: boolean;
  offset: number;
  width: number;
  tip: Point;
};
export type Label = Slot & { r: Drawing; lines: string[]; width: number };
const box = (x: number, y: number, w: number, h: number): Box => ({
  left: x - w / 2,
  top: y - h / 2,
  right: x + w / 2,
  bottom: y + h / 2,
});
function touches(a: Box, b: Box, margin = 5) {
  return (
    a.left < b.right + margin &&
    a.right + margin > b.left &&
    a.top < b.bottom + margin &&
    a.bottom + margin > b.top
  );
}
export function pinLabel(h: Home) {
  return money(h.price) + (h.starting ? "+" : "");
}
export function positionPins(map: L.Map, homes: Home[], blocked: Box[]) {
  const size = map.getSize();
  const z = map.getZoom();
  const pins: Pin[] = [];
  const origin = map.containerPointToLayerPoint([0, 0]);
  const b = map.getBounds();
  for (const home of [...homes].sort((a, b) => b.point[1] - a.point[1])) {
    if (
      !inside(home.point, [
        b.getWest(),
        b.getSouth(),
        b.getEast(),
        b.getNorth(),
      ])
    )
      continue;
    const { x, y } = map.latLngToContainerPoint(latLng(home.point));
    const w = pinLabel(home).length * 7.5 + 20;
    const h = 30;
    const near = pins.find(
      (pin) =>
        Math.abs(pin.tip[0] - x) < (z < 11 ? 56 : 5) &&
        Math.abs(pin.tip[1] - y) < (z < 11 ? 34 : 5),
    );
    if (near) {
      near.items.push(home);
      continue;
    }
    const placements = [false, true]
      .flatMap((below) =>
        [0, -12, 12, -21, 21].map((offset) => {
          const px = Math.max(
              w / 2 + 4,
              Math.min(size.x - w / 2 - 4, x + offset),
            ),
            py = y + (below ? 1 : -1) * (h / 2 + 6);
          const region = box(px, py, w, h);
          const outside =
            Math.max(-region.left, 0) +
            Math.max(region.right - size.x, 0) +
            Math.max(-region.top, 0) +
            Math.max(region.bottom - size.y, 0);
          const penalty = blocked.some((r) => touches(region, r)) ? 90 : 0;
          return {
            below,
            offset: Math.max(-21, Math.min(21, px - x)),
            px,
            py,
            region,
            cost: outside * 2 + penalty + Math.abs(offset) + (below ? 8 : 0),
          };
        }),
      )
      .sort((a, b) => a.cost - b.cost);
    const p = placements[0];
    if (p.cost >= 90) {
      const adjacent = pins.find(
        (pin) => Math.abs(pin.tip[0] - x) < 70 && Math.abs(pin.tip[1] - y) < 39,
      );
      if (adjacent) {
        adjacent.items.push(home);
        continue;
      }
      if (blocked.some((r) => touches(p.region, r))) continue;
    }
    pins.push({
      x: p.px + origin.x,
      y: p.py + origin.y,
      below: p.below,
      offset: p.offset,
      items: [home],
      width: w,
      tip: [x, y],
    });
    blocked.push(p.region);
  }
  return pins;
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

// Labels must be inside the displayed BOE polygon. A scan line through all
// shells and holes yields candidate interior spans without changing the
// underlying geometry or moving a label across a district boundary.
function spans(shape: Shape, map: L.Map) {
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
    .map((r) => L.LineUtil.simplify(r, 0.55));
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
function labelLines(d: District) {
  const short = d.name.replace(/ Union Elementary$/, " Union");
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
export function positionLabels(
  map: L.Map,
  regions: Drawing[],
  blocked: Box[],
  focus: string[],
) {
  const labels: Label[] = [];
  const origin = map.containerPointToLayerPoint([0, 0]);
  const ordered = [...regions].sort((a, b) => {
    function priority(r: Drawing) {
      const [w, s, e, n] = r.district.bounds;
      return (
        (focus.includes(r.district.cds) ? 10 : 0) +
        (r.dashed ? 0 : 2) +
        (e - w) * (n - s)
      );
    }
    return priority(b) - priority(a);
  });
  const seen = new Set<string>();
  for (const r of ordered) {
    const d = r.district;
    if (seen.has(d.cds)) continue;
    const lines = labelLines(d);
    const h = lines.length * 17 + 10,
      w = Math.max(...lines.map((t) => t.length)) * 7.2 + 25;
    const p = findLabel(map, r, blocked, w, h);
    if (p) {
      labels.push({ x: p.x + origin.x, y: p.y + origin.y, r, lines, width: w });
      blocked.push(box(p.x, p.y, w, h + 18));
      seen.add(d.cds);
    }
  }
  return labels;
}
