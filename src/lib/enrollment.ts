import enrollment from "../data/enrollment.json" with { type: "json" };
import locators from "../data/locators.json" with { type: "json" };
import pages from "../data/guide-pages.json" with { type: "json" };
import { localities } from "./navigation.ts";
import { counties, type District } from "./districts.ts";
import { addressQuery, key, type Parcel } from "./parcels.ts";
import {
  alumReference,
  jeffersonReference,
  type StreetExcerpt,
} from "./streetGuides.ts";

interface SchoolTool {
  label: string;
  url: string;
  excerpt?: StreetExcerpt;
}

// The same education agency may have different tax codes across counties.
// All school-office links use its statewide County-District identifier.
export const districtLinks: Record<string, string> = enrollment;
// Name the resource on the receiving page. Some smaller districts publish
// a staff list or a transfer policy instead of online enrollment.
const resourceNames: Partial<Record<keyof typeof enrollment, string>> = {
  "0161176": "Enrollment & capacity",
  "0161192": "School boundaries",
  "0161218": "Enrollment & residency",
  "0161242": "Attendance areas",
  "0161259": "Enrollment FAQ",
  "0175093": "Boundaries & placement",
  "0761697": "Enrollment on district site",
  "2165458": "School boundary information",
  "2165466": "High school boundary guidance",
  "2175002": "New student registration",
  "2173361": "District office",
  "2866241": "Registration help",
  "3567504": "About the district",
  "3868478": "Assignment policy",
  "4168916": "District schools",
  "4168940": "District office",
  "4369401": "District boundaries",
  "4369419": "District locator page",
  "4369427": "Boundary guidance",
  "4369468": "Enrollment center",
  "4369534": "Enrollment",
  "4369583": "Find your school",
  "4369591": "Residency",
  "4369617": "Street directory",
  "4369625": "Registration help",
  "4369682": "District boundaries",
  "4369690": "Student enrollment",
  "4870524": "Find your school",
  "4870565": "District locator page",
  "4870573": "School boundaries",
  "4970607": "Student transfers",
  "4970649": "Enrollment on district site",
  "4970656": "Parent & transfer information",
  "4970698": "Registration & enrollment",
  "4970706": "Family enrollment forms",
  "4970722": "County directory",
  "4970763": "District staff",
  "4970789": "Enrollment & residency",
  "4970813": "County directory",
  "4970821": "Enrollment & transfers",
  "4970854": "District enrollment FAQ",
  "4970862": "District enrollment FAQ",
  "4970896": "School finder",
  "4971035": "Online enrollment",
  "5772702": "Student services",
};

// District-specific caveats are shown alongside the source. They never
// participate in matching a parcel or calculating a grade range.
const placementNotes: Partial<Record<keyof typeof locators, string>> = {
  "0161143":
    "Berkeley warns that the zone directory can include addresses outside the district. Confirm your address with the district.",
  "0161176":
    "Fremont may place students at another school if a grade is full. Some new developments have no designated school.",
  "0175093":
    "If the neighborhood school is full, Dublin may offer a place at another school.",
  "2165367":
    "The district checks house numbers. Some addresses have no designated elementary school. Ask the district to confirm priority for the address.",
  "2165458":
    "San Rafael’s linked street list dates to February 2010. Ask Student Services to confirm the current boundaries.",
  "2165466":
    "San Rafael describes open enrollment for high school. Confirm residency and the school year with Student Services.",
  "2165482":
    "Tamalpais Union High lists an exception for Larkspur Landing. Its registration guide also names Drakes Cove. Confirm your full address with the district.",
  "2175002":
    "Use the October 2026 residence list on the district’s School Boundaries page. The registration page links to an older list.",
  "3868478":
    "Elementary attendance areas can affect placement. San Francisco has no geographic attendance areas for middle or high school.",
  "4369393":
    "Campbell Union has special enrollment conditions for TK–8 schools. Ask enrollment staff to confirm eligibility.",
  "4369401":
    "Campbell Union High identifies its own school locator as the only official source for a student’s school of residence.",
  "4369468":
    "Fremont Union High provides Address Check through its enrollment center. For a parcel lookup, the Santa Clara County Office of Education directs families to the Assessor.",
  "4970854":
    "Petaluma directs families to Sonoma County’s lookup for district of residence. The elementary map helps locate a neighborhood school.",
  "4970862":
    "Petaluma’s grades 7–12 street list is for guidance. Confirm school placement with the district office.",
};
export function placementNote(cds: string) {
  if (Object.hasOwn(placementNotes, cds))
    return placementNotes[cds as keyof typeof placementNotes];
}
export function districtResource(cds: string) {
  if (!Object.hasOwn(enrollment, cds)) return;
  return {
    url: districtLinks[cds],
    label:
      resourceNames[cds as keyof typeof enrollment] ?? "Enrollment & schools",
  };
}
const tools: Record<string, SchoolTool[]> = locators;
const guides: Record<string, Record<string, number>> = pages;

// Localities only route people to an agency when there is no parcel match.
// They never yield an APN, a TRA, a district or a campus.
const tokens = localities.map(([name]) => key(name));
const uniqueLocalities = localities.filter(
  (_, i) => tokens.indexOf(tokens[i]) === tokens.lastIndexOf(tokens[i]),
);
const byCity = [
  ...uniqueLocalities.map(([name, county]) => ({
    county,
    name,
    token: key(name),
  })),
  ...Object.entries(counties).map(([county, data]) => ({
    county,
    name: data.name + " County",
    token: key(data.name + " County"),
  })),
].sort((a, b) => b.token.length - a.token.length);
export function authorityHint(input: string) {
  if (!/^\d+\S*\s+/.test(input)) return;
  const text = key(input).replace(/ \d{5}(?: \d{4})?$/, "");
  const hint = byCity.find((h) => text.endsWith(" " + h.token));
  if (!hint) return;
  const street = text.slice(0, -hint.token.length - 1).replace(/^\d+ /, "");
  if (!street || !/\D/.test(street)) return;
  const query = addressQuery(input);
  const ref =
    hint.name === "Daly City" || hint.name === "Colma"
      ? jeffersonReference(street, query.number, query.zip)
      : undefined;
  return {
    county: hint.county,
    guide: ref
      ? {
          label: "Jefferson Elementary street guide · p. " + ref.page,
          page: ref.page,
          url: tools["4168916"][0].url + "#page=" + ref.page,
          excerpt: ref.excerpt,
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
  const ref =
    d.cds === "4369369"
      ? alumReference(p)
      : d.cds === "4168916" &&
          p.assignments.some((row) => row.district.cds === d.cds)
        ? authorityHint(p.street + ", " + p.city)?.guide
        : undefined;
  const page = ref?.page ?? guidePage(d, p);
  if (!page) return links;
  return links.map(({ url, label }) => ({
    url: url + "#page=" + page,
    label: label + " · p. " + page,
    excerpt: ref?.excerpt,
  }));
}
