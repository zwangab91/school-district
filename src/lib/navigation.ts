import cameras from "../data/navigation.json" with { type: "json" };
import type { Point } from "./districts.ts";

// Only the search box and agency help links use this table. The
// Census reference points never participate in property lookups.
type Kind = "Town" | "City" | "Community";
type Camera = [longitude: number, latitude: number, zoom: number];
type Place = [name: string, county: string, kind: Kind, ...Camera];
export const localities = cameras.places as Place[];
const postal: Record<string, number[]> = cameras.zips;
export function zipArea(code: string) {
  if (!/^\d{5}$/.test(code) || !postal[code]) return;
  const [x, y, zoom] = postal[code];
  return {
    label: code,
    title: "Rentals near " + code,
    target: { center: [x, y] as Point, zoom },
  };
}
