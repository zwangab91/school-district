import enrollment from "../data/enrollment.json" with { type: "json" };
import locators from "../data/locators.json" with { type: "json" };
import pages from "../data/guide-pages.json" with { type: "json" };
import type { District } from "./districts.ts";
import { key, type Parcel } from "./parcels.ts";

interface SchoolTool {
  label: string;
  url: string;
}

// The same education agency may have different tax codes across counties.
// All school-office links use its statewide County-District identifier.
export const districtLinks: Record<string, string> = enrollment;
const tools: Record<string, SchoolTool[]> = locators;
const guides: Record<string, Record<string, number>> = pages;

// Localities only route people to an agency when there is no parcel match.
// They never yield an APN, a TRA, a district or a campus.
const resources: Record<string, string[]> = {
  "07": [
    "Antioch",
    "Brentwood",
    "Clayton",
    "Concord",
    "Danville",
    "El Cerrito",
    "Hercules",
    "Lafayette",
    "Martinez",
    "Moraga",
    "Oakley",
    "Orinda",
    "Pinole",
    "Pittsburg",
    "Pleasant Hill",
    "Richmond",
    "San Pablo",
    "San Ramon",
    "Walnut Creek",
    "Alamo",
    "El Sobrante",
    "Contra Costa County",
  ],
  "21": [
    "Belvedere",
    "Corte Madera",
    "Fairfax",
    "Larkspur",
    "Mill Valley",
    "Novato",
    "Ross",
    "San Anselmo",
    "San Rafael",
    "Sausalito",
    "Tiburon",
    "Kentfield",
    "Marin County",
  ],
  "41": [
    "Atherton",
    "Belmont",
    "Brisbane",
    "Burlingame",
    "Colma",
    "Daly City",
    "East Palo Alto",
    "Foster City",
    "Half Moon Bay",
    "Hillsborough",
    "Menlo Park",
    "Millbrae",
    "Pacifica",
    "Portola Valley",
    "Redwood City",
    "San Bruno",
    "San Carlos",
    "San Mateo",
    "South San Francisco",
    "Woodside",
    "San Mateo County",
  ],
};
const byCity = Object.entries(resources)
  .flatMap(([county, localities]) =>
    localities.map((name) => ({ county, name, token: key(name) })),
  )
  .sort((a, b) => b.token.length - a.token.length);
const jefferson = new Map(
  Object.entries(guides["4168916"]).map(([street, page]) => [
    key(street),
    page,
  ]),
);
export function authorityHint(input: string) {
  if (!/^\d+\S*\s+/.test(input)) return;
  const text = key(input).replace(/ \d{5}(?: \d{4})?$/, "");
  const hint = byCity.find((h) => text.endsWith(" " + h.token));
  if (!hint) return;
  const street = text.slice(0, -hint.token.length - 1).replace(/^\d+ /, "");
  if (!street || !/\D/.test(street)) return;
  const page =
    hint.name === "Daly City" || hint.name === "Colma"
      ? jefferson.get(street)
      : undefined;
  return {
    county: hint.county,
    guide: page
      ? {
          label: "Jefferson Elementary street guide · p. " + page,
          url: tools["4168916"][0].url + "#page=" + page,
        }
      : undefined,
  };
}

function guidePage(d: District, p: Parcel) {
  const streets = guides[d.cds];
  if (!streets || !p.assignments.some((a) => a.district.cds === d.cds)) return;
  // Only a page shortcut. District guides separate the street name from
  // street type, direction, odd/even side, and address range. The family
  // must verify those details in the actual document.
  const name = p.situs.street
    .split(" #")[0]
    .replace(/^\d+ (?:[NSEW] )?/, "")
    .replace(
      / (?:AV|AVE|BL|BLVD|CIR|CL|CT|DR|HWY|LN|LOOP|LP|PKWY|PL|PY|RD|SQ|ST|TER|TR|WAY|WY)$/,
      "",
    );
  if (Object.hasOwn(streets, name)) return streets[name];
}

export function schoolTools(d: District, p?: Parcel): SchoolTool[] {
  const links = tools[d.cds] ?? [];
  if (!p || !guides[d.cds]) return links;
  const page = guidePage(d, p);
  if (!page) return links;
  return links.map(({ url, label }) => ({
    url: url + "#page=" + page,
    label: label + " · p. " + page,
  }));
}
