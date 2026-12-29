import type { Point, Extent } from "../lib/districts.ts";

export type Box = { left: number; top: number; right: number; bottom: number };
type Viewport = { x: number; y: number };
export type Site<T> = { x: number; y: number; item: T };
export type Pin<T> = {
  x: number;
  y: number;
  tip: Point;
  below: boolean;
  offset: number;
  leader: boolean;
  items: T[];
};

export const box = (x: number, y: number, w: number, h: number): Box => ({
  left: x - w / 2,
  top: y - h / 2,
  right: x + w / 2,
  bottom: y + h / 2,
});
export function touches(a: Box, b: Box, margin = 5) {
  return (
    a.left < b.right + margin &&
    a.right + margin > b.left &&
    a.top < b.bottom + margin &&
    a.bottom + margin > b.top
  );
}
const clamp = (a: number, v: number, b: number) => Math.max(a, Math.min(v, b));

// Comparison markers must stay distinct, including for two units on
// one parcel. Keep each exact site and draw a leader to its letter.
export function comparePins<T>(
  sites: Site<T>[],
  size: Viewport,
  blocked: Box[],
  minRadius = 24,
) {
  const points = sites.map((s) => box(s.x, s.y, 7, 7));
  const letters = sites.map((site) => {
    const at = { x: site.x, y: site.y };
    let center: Viewport | undefined;
    const safe = (x: number, y: number) => {
      if (
        x < 21 ||
        x > size.x - 21 ||
        y < 21 ||
        y > size.y - 21 ||
        blocked.some((b) => touches(b, box(x, y, 36, 36))) ||
        points.some((p) => touches(p, box(x, y, 36, 36), 2))
      )
        return false;
      center = { x, y };
      return true;
    };
    // Try the closest ring first. In a group, the next letter falls
    // to the opposite side of the shared point.
    const directions = [
      -Math.PI / 2,
      Math.PI / 2,
      0,
      Math.PI,
      -Math.PI / 4,
      (-3 * Math.PI) / 4,
      Math.PI / 4,
      (3 * Math.PI) / 4,
    ];
    for (let r = minRadius; !center && r < Math.max(size.x, size.y); r += 10) {
      if (
        directions.some((a) =>
          safe(
            Math.round(site.x + Math.cos(a) * r),
            Math.round(site.y + Math.sin(a) * r),
          ),
        )
      )
        break;
    }
    const slot: Viewport = center ?? at;
    blocked.push(box(slot.x, slot.y, 36, 36));
    return { item: site.item, ...slot, tip: [at.x, at.y] as Point };
  });
  blocked.push(...points);
  return letters;
}

// Work entirely in screen pixels. A mark either points at its original site,
// has a leader back to that site, or belongs to a count that zooms to its
// members. Reserve room for count text so merging can't cover another mark.
export function packPins<T>(
  sites: Site<T>[],
  size: Viewport,
  zoom: number,
  blocked: Box[],
  compact: boolean,
  edges: Box[] = [],
) {
  const pins: Pin<T>[] = [];
  const waiting: Site<T>[] = [];
  const width = compact ? 70 : 78;
  const height = compact ? 27 : 29;
  const pad = 5;
  const x1 = width / 2 + pad,
    x2 = size.x - x1;
  const y1 = height / 2 + pad,
    y2 = size.y - y1;
  const delta = height / 2 + pad;
  const available = (x: number, y: number) => {
    if (x < x1 || y < y1 || x > x2 || y > y2) return false;
    const rect = box(x, y, width, height);
    return !blocked.some((r) => touches(rect, r, 6));
  };
  function place(site: Site<T>, x: number, y: number, leader = false) {
    blocked.push(box(x, y, width, height));
    if (leader && edges.length) blocked.push(box(site.x, site.y, 8, 8));
    pins.push({
      x,
      y,
      tip: [site.x, site.y],
      offset: x - site.x,
      below: y > site.y,
      leader,
      items: [site.item],
    });
  }
  function nearest(site: Site<T>, dx = Infinity, dy = Infinity) {
    let winner: Pin<T> | undefined;
    let best = Infinity;
    for (const pin of pins) {
      const ax = Math.abs(pin.tip[0] - site.x),
        ay = Math.abs(pin.tip[1] - site.y);
      if (ax > dx || ay > dy) continue;
      const score = ax * ax + ay * ay;
      if (score < best) {
        winner = pin;
        best = score;
      }
    }
    return winner;
  }

  for (const site of sites) {
    const { x, y } = site;
    const near = nearest(site, zoom < 11 ? 54 : 5, zoom < 11 ? 32 : 5);
    if (near) {
      near.items.push(site.item);
      continue;
    }
    // Preserve the original tip. Try a small shift or a short leader
    // before accepting a price that would cover a selected boundary.
    let slot: Point | undefined;
    let fallback: Point | undefined;
    const clear = (px: number, py: number) => {
      const rect = box(px, py, width, height);
      return !edges.some((edge) => touches(edge, rect, 3));
    };
    for (const shift of [0, -11, 11, -21, 21]) {
      const px = clamp(x1, x + shift, x2);
      if (Math.abs(px - x) > 21) continue;
      for (const py of [y - delta, y + delta]) {
        if (!available(px, py)) continue;
        fallback ??= [px, py];
        if (!clear(px, py)) continue;
        slot = [px, py];
        break;
      }
      if (slot) break;
    }
    if (!slot && edges.length) {
      for (let radius = 28; radius <= 84 && !slot; radius += 7) {
        for (let i = 0; i < 16; i++) {
          const angle = (Math.PI * i) / 8;
          const px = x + radius * Math.sin(angle),
            py = y - radius * Math.cos(angle);
          if (!available(px, py) || !clear(px, py)) continue;
          if (touches(box(px, py, width, height), box(x, y, 6, 6), 5)) continue;
          slot = [px, py];
          break;
        }
      }
      if (slot) {
        place(site, ...slot, true);
        continue;
      }
      slot = fallback;
    }
    if (slot) place(site, ...slot);
    else waiting.push(site);
  }

  // A point may sit behind a control or too near an edge for a price bubble.
  // Place the other pins first, then merge locally or use the shortest
  // available leader. This never moves the stored parcel point.
  for (const site of waiting) {
    const near = nearest(site, width, 46);
    if (near) {
      near.items.push(site.item);
      continue;
    }
    const ranges: Extent[] = blocked.map((b) => [
      b.left - width / 2 - 7,
      b.top - height / 2 - 7,
      b.right + width / 2 + 7,
      b.bottom + height / 2 + 7,
    ]);
    const xs = new Set([clamp(x1, site.x, x2), x1, x2]);
    const ys = new Set([
      clamp(y1, site.y - delta, y2),
      clamp(y1, site.y + delta, y2),
      clamp(y1, site.y, y2),
      y1,
      y2,
    ]);
    for (const [xlo, ylo, xhi, yhi] of ranges) {
      if (Math.abs(xlo - site.x) < 130) xs.add(xlo);
      if (Math.abs(xhi - site.x) < 130) xs.add(xhi);
      if (Math.abs(ylo - site.y) < 130) ys.add(ylo);
      if (Math.abs(yhi - site.y) < 130) ys.add(yhi);
    }
    let best = Infinity;
    let slot: Point | undefined;
    for (const x of xs)
      for (const y of ys) {
        const distance = Math.hypot(x - site.x, y - site.y);
        if (distance >= best || !available(x, y)) continue;
        best = distance;
        slot = [x, y];
      }
    if (slot && (best <= 118 || !pins.length)) {
      place(site, slot[0], slot[1], true);
    } else {
      const group = nearest(site);
      if (group) group.items.push(site.item);
      // Only possible if the entire map is smaller than the controls.
      else place(site, size.x / 2, size.y / 2, true);
    }
  }
  return pins;
}
