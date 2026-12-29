import { allLevels, counties, districts } from "./districts.ts";
import {
  districtArea,
  homesById,
  homeTypes,
  sorts,
  type Detail,
  type SavedSearch,
} from "./homes.ts";
import { findAPN, searchable, type ReadFile } from "./parcels.ts";

// Keep only listing IDs or county-qualified APNs. Always re-read a saved
// parcel from this snapshot. Never trust an assignment from localStorage.
export function isParcelId(id: string) {
  if (id.startsWith("07:")) return /^07:\d{3}-\d{3}-\d{3}-\d$/.test(id);
  if (id.startsWith("21:")) return /^21:\d{3}-\d{3}-\d{2}$/.test(id);
  return (
    /^\d{2}:[A-Za-z0-9][A-Za-z0-9 -]{2,35}$/.test(id) &&
    id === id.trim() &&
    searchable(id.slice(0, 2))
  );
}

export function readSavedIds(values: unknown[]): string[] {
  const ids = values.filter(
    (v): v is string =>
      typeof v === "string" && (homesById.has(v) || isParcelId(v)),
  );
  return Array.from(new Set(ids));
}
export function detailId(value: Detail) {
  return value.home?.id ?? value.parcel.id;
}
export function rentalDetail(id: string): Detail | undefined {
  const home = homesById.get(id);
  if (home) return { home, parcel: home.parcel };
}
export async function resolveDetail(
  id: string,
  read?: ReadFile,
): Promise<Detail | undefined> {
  if (!isParcelId(id)) return rentalDetail(id);
  const records = await findAPN(id.slice(3), read);
  const matches = records.filter((p) => p.id === id);
  return matches.length === 1 ? { parcel: matches[0] } : undefined;
}

const coordinates = (value: unknown, length: number): value is number[] =>
  Array.isArray(value) &&
  value.length === length &&
  value.every(
    (v, i) => Number.isFinite(v) && Math.abs(v) <= (i % 2 ? 90 : 180),
  );
const extent = (v: unknown) =>
  coordinates(v, 4) && v[0] <= v[2] && v[1] <= v[3];
const zoom = (v: unknown) => typeof v === "number" && v >= 0 && v <= 24;
function target(t: SavedSearch["area"]["target"]) {
  if (!t || typeof t !== "object") return false;
  if ("center" in t) return coordinates(t.center, 2) && zoom(t.zoom);
  return (
    extent(t.bounds) &&
    (t.maxZoom === undefined || zoom(t.maxZoom)) &&
    (t.phoneZoom === undefined || zoom(t.phoneZoom))
  );
}
function validSearch(input: unknown): input is SavedSearch {
  if (!input || typeof input !== "object") return false;
  const { area, levels, mode, filters, sort, camera, name, id, outlines } =
    input as SavedSearch;
  return (
    typeof id === "string" &&
    (outlines === undefined ||
      outlines === "tax" ||
      outlines === "education") &&
    typeof name === "string" &&
    !!name.trim() &&
    typeof area?.label === "string" &&
    typeof area.title === "string" &&
    (area.county === undefined ||
      (typeof area.county === "string" &&
        Object.hasOwn(counties, area.county))) &&
    target(area.target) &&
    (camera === undefined ||
      (target(camera) &&
        extent(camera.bounds) &&
        coordinates(camera.center, 2))) &&
    Array.isArray(levels) &&
    levels.every((level) => allLevels.includes(level)) &&
    (mode === "rent" || mode === "districts") &&
    sorts.includes(sort) &&
    !!filters &&
    [filters.min, filters.max, filters.beds, filters.baths].every(
      (n) => n === null || Number.isFinite(n),
    ) &&
    Array.isArray(filters.types) &&
    filters.types.every((type) => homeTypes.includes(type)) &&
    typeof filters.exact === "boolean" &&
    typeof filters.district === "string" &&
    (filters.district === "" || Object.hasOwn(districts, filters.district))
  );
}
export function readSavedSearches(values: unknown[]) {
  // Searches saved before the education map used tax areas exclusively.
  return values.filter(validSearch).map((s) => {
    const outlines = s.outlines ?? "tax";
    const district = districts[s.filters.district];
    // Older searches stored just the selected district's bounds. Keep
    // manual cameras, but always recenter on the current grade layers.
    const area = district ? districtArea(district, outlines, s.levels) : s.area;
    return { ...s, outlines, area };
  });
}

export function stored(key: "searches" | "homes"): unknown[] {
  try {
    const value = JSON.parse(localStorage.getItem("nestline." + key) ?? "[]");
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}
export function store(key: "searches" | "homes", value: unknown) {
  try {
    localStorage.setItem("nestline." + key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}
