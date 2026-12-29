import book from "../data/street-references.json" with { type: "json" };
import { key, streetName, type Parcel } from "./parcels.ts";

// A reading aid for the linked PDFs. Neither path returns an education
// agency, tax area, school, or enrollment decision.
type RangeRow = [
  page: number,
  zip: string,
  low: number,
  high: number,
  side: "B" | "E" | "O",
];
type NumberRow = [page: number, zip: string, numbers: string, note: string];
export type StreetExcerpt = { zip: string; text: string; caution: boolean };
export type GuideReference = { page: number; excerpt?: StreetExcerpt };

function byStreet<T>(table: Record<string, T[]>) {
  const index = new Map<string, T[]>();
  for (const [name, rows] of Object.entries(table)) {
    // Mount/Mt. and case variants can occur in the same book.
    const id = key(name);
    index.set(id, [...(index.get(id) ?? []), ...rows]);
  }
  return index;
}
const alum = byStreet(book["4369369"] as unknown as Record<string, RangeRow[]>);
const jefferson = byStreet(
  book["4168916"] as unknown as Record<string, NumberRow[]>,
);

export function alumReference(p: Parcel): GuideReference | undefined {
  if (
    p.county !== "43" ||
    p.situs.city !== "SAN JOSE" ||
    !p.zip ||
    !p.assignments.some((a) => a.district.cds === "4369369")
  )
    return;
  const parsed = p.situs.street.match(/^(\d+) ([A-Z0-9 '.-]+?)(?: #[^#]+)?$/);
  if (!parsed) return;
  const number = Number(parsed[1]);
  if (!Number.isSafeInteger(number) || number < 1) return;
  const index = alum.get(key(parsed[2]));
  if (!index) return;
  const matches = index.filter(
    ([, z, low, high, side]) =>
      z === p.zip &&
      low <= number &&
      number <= high &&
      (side === "B" || side === (number % 2 ? "O" : "E")),
  );
  // An overlapping exception, unit-specific rule or missing column requires
  // checking the document. Never silently choose between printed rows.
  if (matches.length !== 1) return;
  const [page, zip, low, high, side] = matches[0];
  const numbers = low === high ? String(low) : low + "–" + high;
  return {
    page,
    excerpt: {
      zip,
      text: streetName(parsed[2]) + " · " + numbers + " · side code " + side,
      caution: false,
    },
  };
}

function inNumberColumn(numbers: string, number: number) {
  // Only recognize unambiguous expressions from the reviewed Jefferson
  // guide. Keep printed exceptions verbatim for the reader to check.
  if (numbers === "1 THROUGH 7 ODD (#8 IS SFUSD)")
    return number === 8;
  if (numbers === "ALL NUMBERS (except #158)") return number === 158;
  if (numbers === "500 BLOCK") return number >= 500 && number <= 599;
  if (numbers === "ALL ODD NUMBERS") return number % 2 === 1;
  if (numbers === "ALL EVEN NUMBERS") return number % 2 === 0;
  const range = numbers.match(/^(\d+) (?:THROUGH|THRU) (\d+)(?: (ODD|EVEN))?$/);
  if (range)
    return (
      Number(range[1]) <= number &&
      number <= Number(range[2]) &&
      (!range[3] || range[3] === (number % 2 ? "ODD" : "EVEN"))
    );
  const above = numbers.match(/^(\d+) (?:&|AND) (?:ABOVE|UP)$/);
  if (above) return number >= Number(above[1]);
  return undefined;
}

export function jeffersonReference(
  street: string,
  number: number,
  postal?: string,
): GuideReference | undefined {
  const rows = jefferson
    .get(street)
    ?.filter(([, zip]) => !postal || postal === zip);
  if (!rows?.length) return;
  const samePage = rows.every(([p]) => p === rows[0][0])
    ? { page: rows[0][0] }
    : undefined;
  if (!Number.isSafeInteger(number) || number < 1) return samePage;
  const checks = rows.map(([, , rule]) => inNumberColumn(rule, number));
  if (checks.includes(undefined) || checks.filter(Boolean).length !== 1)
    return samePage;
  const [page, zip, rule, note] = rows[checks.indexOf(true)];
  const caution = !!note || rule.includes("#");
  return {
    page,
    excerpt: {
      zip,
      text: note ? rule + " · " + note : rule,
      caution,
    },
  };
}
