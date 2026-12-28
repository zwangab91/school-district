import type { Extent } from "../lib/districts.ts";

// Only for drawing and listing districts visible in a rectangular map window.
// No property point is passed to this test. The parcel-to-TRA join is separate.
function crosses(
  x: number,
  y: number,
  x2: number,
  y2: number,
  [w, s, e, n]: Extent,
) {
  if (
    (x <= w && x2 <= w) ||
    (x >= e && x2 >= e) ||
    (y <= s && y2 <= s) ||
    (y >= n && y2 >= n)
  )
    return false;
  if (x === x2 || y === y2) return true;
  const x1t = (w - x) / (x2 - x),
    x2t = (e - x) / (x2 - x);
  const y1t = (s - y) / (y2 - y),
    y2t = (n - y) / (y2 - y);
  return (
    Math.max(0, Math.min(x1t, x2t), Math.min(y1t, y2t)) <
    Math.min(1, Math.max(x1t, x2t), Math.max(y1t, y2t))
  );
}

function partVisible(rings: GeoJSON.Position[][], window: Extent) {
  const xMid = (window[0] + window[2]) / 2;
  const yMid = (window[1] + window[3]) / 2;
  let covered = false;
  for (const ring of rings) {
    for (let i = 1; i < ring.length; i++) {
      const a = ring[i - 1],
        b = ring[i];
      const x = a[0],
        y = a[1],
        dx = b[0],
        dy = b[1];
      if (crosses(x, y, dx, dy, window)) return true;
      // If no edges enter the window, all of it is either inside or outside.
      // Count crossings of all rings, including holes, along the midline.
      if (
        y > yMid !== dy > yMid &&
        x + ((dx - x) * (yMid - y)) / (dy - y) > xMid
      )
        covered = !covered;
    }
  }
  return covered;
}

export function inViewport(
  geometry: GeoJSON.Polygon | GeoJSON.MultiPolygon,
  window: Extent,
) {
  return geometry.type === "Polygon"
    ? partVisible(geometry.coordinates, window)
    : geometry.coordinates.some((part) => partVisible(part, window));
}
