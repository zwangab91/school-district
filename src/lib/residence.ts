import { fetchData } from "./data.ts";
import { districts } from "./districts.ts";
import { districtLinks, schoolTools } from "./enrollment.ts";
import type { Parcel } from "./parcels.ts";
import sites from "../data/sites.json" with { type: "json" };

// This lookup can return a page link only. It is independent of the tax
// area and never changes the agency list, map, or enrollment results.
const ross = districts["210034"];
// The county's Tamalpais description (printed page 21a) explicitly names
// Ross Valley. Link those two documents together without assigning a parcel.
export const tamalpais = districts["210043"];
const tamGuide = schoolTools(tamalpais).find(
  (t) => t.label === "Registration guide (PDF)",
);
const larkspurList = schoolTools(districts["210024"]).find(
  (t) => t.label === "Boundary street list & rules",
);
// Exact spellings in the county's Formatted field. This routes to a
// published exception for review, never to a district or school result.
const exceptionStreets = new Map([
  ["E SIR FRANCIS DRAKE BLVD", "East Sir Francis Drake Blvd"],
  ["LINCOLN VILLAGE CIR", "Lincoln Village Circle"],
  ["OLD QUARRY RD N", "Old Quarry Road"],
  ["DRAKES COVE CT", "Drakes Cove Court"],
  ["DRAKES COVE RD", "Drakes Cove Road"],
]);

export function larkspurGuidance(p: Parcel) {
  if (
    p.county !== "21" ||
    p.area ||
    p.situs.city !== "LARKSPUR" ||
    p.zip !== "94939" ||
    !tamGuide ||
    !larkspurList
  )
    return;
  const raw = /^[1-9]\d* (.+)$/.exec(p.situs.street)?.[1];
  const name = raw && exceptionStreets.get(raw);
  if (!name) return;
  return {
    name,
    suffix: raw === "OLD QUARRY RD N",
    document: tamGuide.url,
    publisher: districtLinks[tamalpais.cds],
    contact: districtLinks["2165466"],
    streetList: larkspurList.url,
  };
}
const guide = schoolTools(ross).find(
  (item) => item.label === "Residence list (PDF)",
);
const publisher = schoolTools(ross).find(
  (item) => item.label === "School boundaries",
);

export function residencePage(p: Parcel, book: unknown) {
  if (
    p.county !== "21" ||
    p.area ||
    ross.cds !== "2175002" ||
    !guide ||
    !publisher ||
    !book ||
    typeof book !== "object" ||
    !("url" in book) ||
    book.url !== guide.url ||
    !("modified" in book) ||
    book.modified !== sites.sources["21"].modified ||
    !("rows" in book) ||
    !book.rows ||
    typeof book.rows !== "object" ||
    !Object.hasOwn(book.rows, p.apn)
  )
    return;
  const row = (book.rows as Record<string, unknown>)[p.apn];
  if (!Array.isArray(row) || row.length !== 4) return;
  const [street, city, postal, page] = row;
  if (
    street !== p.situs.street ||
    city !== p.situs.city ||
    postal !== p.zip ||
    !Number.isInteger(page) ||
    page < 1 ||
    page > 246
  )
    return;
  return {
    issuer: ross,
    page: page as number,
    url: guide.url + "#page=" + page,
    source: publisher.url,
    instructions: districtLinks[ross.cds],
  };
}

let pending: Promise<unknown> | undefined;
export async function readResidencePage(p: Parcel) {
  if (p.county !== "21" || p.area) return;
  try {
    pending ??= fetchData("marin/ross-valley.gz");
    return residencePage(p, await pending);
  } catch {
    // Keep both original county links and the manual lookup available.
    pending = undefined;
  }
}
