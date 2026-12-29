import { byLevel, type Level } from "./districts.ts";
import type { BoundarySource } from "./geography.ts";
import {
  districtFrame,
  extentOf,
  union,
  type Detail,
  type Target,
} from "./homes.ts";
import type { ReadFile } from "./parcels.ts";
import { detailId, isParcelId, resolveDetail } from "./saved.ts";

export type Pair = [Detail, Detail];
export type Selection = Detail | Pair;
export interface Compared {
  label: "A" | "B";
  detail: Detail;
  street: string;
  withheld: boolean;
}

export function selectionURL(
  base: string,
  value: Selection | null,
  source: BoundarySource = "education",
) {
  const url = new URL(base);
  url.search = "";
  if (Array.isArray(value)) {
    for (const d of value) url.searchParams.append("compare", detailId(d));
  } else if (value?.home) url.searchParams.set("home", value.home.id);
  else if (value) {
    url.searchParams.set("county", value.parcel.county);
    url.searchParams.set("apn", value.parcel.apn);
  }
  if (value && source === "tax") url.searchParams.set("map", "tax");
  return url;
}

export async function resolveSelection(
  params: URLSearchParams,
  read?: ReadFile,
): Promise<Selection | undefined> {
  const home = params.get("home"),
    county = params.get("county"),
    apn = params.get("apn");
  if (["home", "county", "apn"].some((k) => params.getAll(k).length > 1))
    return;
  const pair = params.getAll("compare");
  // A comparison is all or nothing. Never substitute another listing when
  // one side has left the snapshot or a shared link is ambiguous.
  if (pair.length) {
    if (
      pair.length !== 2 ||
      home !== null ||
      county !== null ||
      apn !== null ||
      pair[0] === pair[1]
    )
      return;
    const [a, b] = await Promise.all(pair.map((id) => resolveDetail(id, read)));
    if (a && b) return [a, b];
    return;
  }
  if (home && !home.includes(":") && county === null && apn === null)
    return resolveDetail(home, read);
  if (county && apn && home === null && isParcelId(county + ":" + apn))
    return resolveDetail(county + ":" + apn, read);
}

export function homesTarget(pair: Pair): Target {
  return { bounds: extentOf(pair.map((d) => d.parcel.point)), frame: true };
}

export function comparisonFrame(
  rows: Compared[],
  levels: Level[],
  source: BoundarySource = "education",
): Target | undefined {
  const extents = rows.flatMap(({ detail, withheld }) => {
    const t = !withheld && districtFrame(detail.parcel, levels, source);
    return t && "bounds" in t ? [t.bounds] : [];
  });
  if (!extents.length) return;
  return {
    bounds: union([
      ...extents,
      extentOf(rows.map((h) => h.detail.parcel.point)),
    ]),
    frame: true,
  };
}

export function bandComparison(rows: Compared[], level: Level) {
  const cells = rows.map(({ detail, withheld }) =>
    withheld ? [] : byLevel(detail.parcel.assignments, level),
  );
  // Align grade by grade. A 6 / 7–8 split can share only part of a band.
  const [left, right] = cells.map((parts) =>
    parts.flatMap(({ range: [lo, hi], district }) =>
      Array.from({ length: hi - lo + 1 }, () => district?.cds),
    ),
  );
  const partial =
    !left?.length ||
    left.length !== right?.length ||
    left.includes(undefined) ||
    right.includes(undefined);
  const equal = left.filter((v, i) => v === right[i]).length;
  const outcome = partial
    ? "incomplete"
    : equal === 0
      ? "different"
      : equal === left.length
        ? "same"
        : "overlap";
  return { cells, outcome } as const;
}
