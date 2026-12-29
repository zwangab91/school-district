// Optional reachability audit of the exact public links used by the application.
// No property identifiers, household addresses, or locator queries are sent.
import { setTimeout as pause } from "node:timers/promises";
import { createHash } from "node:crypto";
import guidePins from "./records/guide-pins.json" with { type: "json" };
import marinPins from "./records/marin-pins.json" with { type: "json" };
import marinDocuments from "../src/data/marin.json" with { type: "json" };
import {
  counties,
  districtOptions,
  gradeSources,
} from "../src/lib/districts.ts";
import { districtResource, schoolTools } from "../src/lib/enrollment.ts";
import { siteSources } from "../src/lib/parcels.ts";
import {
  educationMap,
  educationRecord,
  matchesEducationRecord,
} from "../src/lib/geography.ts";
import {
  agency,
  boardRecords,
  boundaryContacts,
  boundaryDocuments,
  countyMap,
  directoryRecord,
  education,
  lookupForms,
  officials,
  stateMap,
} from "../src/lib/sources.ts";

interface Reference {
  title: string;
  fragment: string;
  cds?: string;
  pdf: boolean;
}
const sites = new Map<string, Map<string, Reference[]>>();
// A live home page isn't sufficient evidence that a contact or public
// records instruction is still present. Exact section anchors are checked
// separately. These markers are taken from the publishing office's page.
const contactMarkers: Record<string, string[]> = {
  "01": ["General Inquiries", "superintendent@acoe.org"],
  "07": [
    "changes in school district boundaries",
    "Public Records Request",
    "cccoe.nextrequest.com",
  ],
  "21": ["Description of public records you are requesting"],
  "28": ["Contact Details", "County Superintendent"],
  "38": ["Requesting Public Records", "publicinfo@sfusd.edu"],
  "41": ["Office Staff", "Executive Assistant to the Superintendent"],
  "43": ["How do I make a request", "PRA@sccoe.org"],
  "48": ["Public Records Requests", "publicrecordsrequest@solanocoe.net"],
  "49": ["Questions may be directed to", "Superintendent of Schools"],
};
const boundaryEvidence = new Map<string, string[]>([
  [
    officials.educationCode,
    ["a full and correct transcript of the boundaries"],
  ],
  [
    officials.boundaryOrders,
    [
      "board of supervisors shall make an order",
      "legal description of each district",
    ],
  ],
]);
function include(
  title: string,
  href: string | undefined,
  cds?: string,
  pdf = false,
) {
  if (!href) return;
  const url = new URL(href);
  if (url.protocol !== "https:") throw new Error("Insecure link for " + title);
  const fragment = url.hash;
  url.hash = "";
  const pages = sites.get(url.hostname) ?? new Map<string, Reference[]>();
  const refs = pages.get(url.href) ?? [];
  refs.push({
    title,
    fragment,
    cds,
    pdf: pdf || url.pathname.toLowerCase().endsWith(".pdf"),
  });
  pages.set(url.href, refs);
  sites.set(url.hostname, pages);
}

include("Department of Education district areas", educationMap.source);
for (const [name, url] of Object.entries(officials))
  include(name, url, undefined, name === "contraCostaGuide");
for (const site of Object.values(siteSources)) {
  include(site.name, site.directory);
  include(site.name + " parcel data", site.parcelDirectory);
}
for (const [code, { name }] of Object.entries(counties)) {
  include(name + " assessor", agency[code].url);
  include(name + " parcel lookup", lookupForms[code].url);
  include(name + " parcel lookup instructions", lookupForms[code].referral);
  include(name + " board", boardRecords[code]);
  include(name + " education", education[code].url);
  include(name + " tool", education[code].tool?.url);
  const contact = boundaryContacts[code];
  include(name + " superintendent", contact.url);
  boundaryEvidence.set(contact.url.split("#")[0], contactMarkers[code]);
  if (contact.changes) {
    include(name + " boundary changes", contact.changes.url);
    boundaryEvidence.set(
      contact.changes.url,
      code === "41"
        ? ["Recent Territory Transfers"]
        : ["Public Hearing Notice"],
    );
  }
  include(name + " BOE", countyMap(code));
  include(name + " tax areas", stateMap(code));
}
for (const { district: d } of districtOptions) {
  include(d.name + " resource", districtResource(d.cds)?.url);
  include(d.name + " grades", gradeSources[d.cds]);
  for (const t of schoolTools(d)) include(d.name + " " + t.label, t.url);
  if (process.argv.includes("--directory")) {
    include(d.name + " state directory", directoryRecord(d), d.cds);
    include(d.name + " education boundary", educationRecord(d.cds), d.cds);
  }
  const local = boundaryDocuments(d);
  if (local) {
    include(d.name + " description", local.description, undefined, true);
    include(d.name + " boundary", local.map, undefined, true);
    include(d.name + " office", local.office);
  }
}

// Some districts provide a stable URL that forwards to a designated provider.
// An unexpected change of host or locator ID needs a new source review.
const redirects = new Map([
  [
    "https://www.cv.k12.ca.us/242168_2",
    "https://castro-valley-unified.schoolexplorerapp.com/",
  ],
  [
    "https://www.vcusd.org/fs/resource-manager/view/3deb383a-d068-4ba3-9d7f-136e8eefc2da",
    "https://locator.pea.powerschool.com/?studyId=172335",
  ],
  [
    "https://www.lasdschools.org/148556_3",
    "https://woolpertinc.maps.arcgis.com/apps/webappviewer/index.html?id=64149d5b54ac4f22b4210eb9345c066e",
  ],
  [
    "https://www.mvla.net/school-boundaries",
    "https://residency.school/v2/map/mvla/",
  ],
  ["https://www.musd.org/243159_2", "https://findmyschool.musd.org/"],
  [
    "https://www.patterson.k12.ca.us/students-families/school-locator",
    "https://locator.pea.powerschool.com/?studyId=199181",
  ],
  [
    "https://www.martinezusd.net/30742_2",
    "https://residency.school/v2/martinez/map",
  ],
  [
    "https://www.wrightesd.org/120622_2",
    "https://wrightesd.asp.aeries.net/air/",
  ],
]);
const referrals = new Map<string, string>();
referrals.set(educationMap.source, educationMap.item + "_0");
referrals.set(
  districtResource("4369393")!.url,
  "https://campbell-union.schoolexplorerapp.com",
);
referrals.set(
  districtResource("4369401")!.url,
  "https://campbell-union-high.schoolexplorerapp.com/",
);
referrals.set(
  districtResource("4369575")!.url,
  "locator.decisioninsite.com/?StudyID=162014",
);
referrals.set(
  districtResource("4369468")!.url.split("#")[0],
  schoolTools(
    districtOptions.find((g) => g.district.cds === "4369468")!.district,
  )[0].url,
);

// A revised street guide can move a residence to another page, even if the
// published URL stays the same. Check each original document in full.
const indexedDocuments = new Map<string, string>();
for (const cds of Object.keys(marinPins) as (keyof typeof marinPins)[]) {
  for (const field of ["description", "map"] as const)
    indexedDocuments.set(marinDocuments[cds][field], marinPins[cds][field]);
}
for (const [cds, digest] of Object.entries(guidePins)) {
  const d = districtOptions.find((v) => v.district.cds === cds)!.district;
  const pdf = schoolTools(d).find(
    (v) => v.label === "Street guide" || v.label === "Residence list (PDF)",
  )!;
  indexedDocuments.set(new URL(pdf.url).href, digest);
  if (cds === "2175002") referrals.set(districtResource(cds)!.url, pdf.url);
}
for (const { url, referral } of Object.values(lookupForms)) {
  redirects.set(url, url);
  if (referral) referrals.set(referral, url);
}

// Keep the original handoff from each district even when the family-facing
// link goes straight to its confirmed locator. A working provider homepage
// would not prove that the district still routes to the same study.
for (const [published, locator] of [
  [
    "https://newexplorer.azurewebsites.net/",
    "https://dublin-unified.schoolexplorerapp.com/",
  ],
  [
    "https://losgatossaratogaunifiedexplorer.azurewebsites.net/",
    "https://los-gatos-saratoga-union-high.schoolexplorerapp.com/",
  ],
  [
    "https://betalocator.decisioninsite.com/?StudyID=214830",
    "https://locator.pea.powerschool.com/?StudyID=214830",
  ],
  [
    "https://fairfieldsuisununifiedschoolexplorer.azurewebsites.net/",
    "https://fairfield-suisun-unified.schoolexplorerapp.com/",
  ],
  [
    "https://vacavilleunifiedschoolexplorer.azurewebsites.net/",
    "https://vacaville-unified.schoolexplorerapp.com/",
  ],
]) {
  const ref = sites.get(new URL(locator).hostname)?.get(locator)?.[0];
  if (!ref) throw new Error("Missing locator " + locator);
  include(ref.title + " referral", published);
  redirects.set(published, locator);
}
// Providers may host many districts on one domain. Check the full URL,
// including the path, app ID, study ID or map ID, after every redirect.
for (const [host, pages] of sites)
  if (
    /^(?:.*\.)?(?:schoolexplorerapp\.com|powerschool\.com|schoolsitelocator\.com|arcgis\.com|residency\.school|google\.com)$/.test(
      host,
    )
  )
    for (const url of pages.keys())
      if (!redirects.has(url)) redirects.set(url, url);

let count = 0,
  failures = 0;
async function inspect(url: string, refs: Reference[]) {
  const r = await fetch(url, { signal: AbortSignal.timeout(25000) });
  if (!r.ok) {
    await r.body?.cancel();
    throw new Error("HTTP " + r.status);
  }
  const final = new URL(r.url);
  if (final.protocol !== "https:") throw new Error("Unexpected protocol");
  const reader = r.body?.getReader();
  if (!reader) throw new Error("Empty response");
  let text = "";
  const decoder = new TextDecoder();
  const expected = indexedDocuments.get(url);
  const digest = expected ? createHash("sha256") : undefined;
  let bytes = 0;
  const htmlCheck =
    boundaryEvidence.has(url) ||
    referrals.has(url) ||
    refs.some((t) => t.cds || t.fragment.startsWith("#fs-panel-"));
  const cap = htmlCheck ? 3_000_000 : 140_000;
  try {
    while (digest || text.length < cap) {
      const { done, value } = await reader.read();
      if (done) break;
      if (digest) {
        bytes += value.byteLength;
        if (bytes > 16_000_000) throw new Error("Review source document size");
        digest.update(value);
        if (text.length >= 5) continue;
      }
      text += decoder.decode(value, { stream: true });
      if (!digest && text.startsWith("%PDF-")) break;
    }
  } finally {
    await reader.cancel();
  }
  if (digest && digest.digest("hex") !== expected)
    throw new Error("Source document changed, review the linked edition");
  if (!text.trim()) throw new Error("Empty response");
  const markers = boundaryEvidence.get(url);
  if (markers) {
    // Napa's heading wraps each word in a separate inline span.
    const normalized = text
      .replace(/<\/?span\b[^>]*>/gi, " ")
      .replace(/\s+/g, " ")
      .toLowerCase();
    if (
      !markers.length ||
      markers.some((phrase) => !normalized.includes(phrase.toLowerCase()))
    )
      throw new Error("Boundary record instructions changed");
    for (const { fragment } of refs) {
      if (
        fragment &&
        !text.includes('id="' + fragment.slice(1) + '"') &&
        !text.includes("id='" + fragment.slice(1) + "'")
      )
        throw new Error("Missing contact section " + fragment);
    }
  }
  const target = referrals.get(url);
  if (target && !text.includes(target))
    throw new Error("Agency no longer links to " + target);
  const title =
    text
      .match(/<title\b[^>]*>([^<]{1,350})<\/title>/i)?.[1]
      ?.replace(/\s+/g, " ")
      .trim() ?? "";
  if (
    /not found|access denied|just a moment|^error$|page unavailable|^404\b|page (?:has )?moved|sign in - google accounts/i.test(
      title,
    )
  )
    throw new Error(title);
  for (const { cds, fragment, pdf } of refs) {
    if (
      cds &&
      url.startsWith(educationMap.service + "/query?") &&
      !matchesEducationRecord(cds, JSON.parse(text).features)
    )
      throw new Error("Education record changed for " + cds);
    if (cds && !text.includes(cds + "0000000"))
      throw new Error("Missing directory ID " + cds);
    if (pdf && !text.startsWith("%PDF-")) throw new Error("Expected PDF");
    if (
      (fragment.startsWith("#fs-panel-") || fragment.startsWith("#fsEl_")) &&
      !text.includes(fragment.slice(1))
    )
      throw new Error("Missing section " + fragment);
  }
  const changed =
    final.hostname.replace(/^www\./, "") !==
    new URL(url).hostname.replace(/^www\./, "");
  const marinPDF =
    url.startsWith("https://www.marinschools.org/fs/resource-manager/view/") &&
    final.hostname === "resources.finalsite.net" &&
    text.startsWith("%PDF-");
  if (
    (changed || redirects.has(url)) &&
    !marinPDF &&
    redirects.get(url) !== final.href
  )
    throw new Error("Review destination " + final.href);
  if (process.argv.includes("--verbose"))
    console.log(
      changed ? "REDIRECT" : "OK",
      refs[0].title,
      url,
      "→",
      final.href,
      title,
    );
}

async function checkPage(url: string, refs: Reference[]) {
  count++;
  try {
    await inspect(url, refs);
  } catch (error) {
    // A single short retry for transport failures. Never retry a changed
    // host, missing directory ID, changed document, 404 or access denial.
    if (
      !(error instanceof Error) ||
      !(
        error.name === "TimeoutError" ||
        error.message === "fetch failed" ||
        /^HTTP 50[234]$/.test(error.message)
      )
    )
      throw error;
    console.warn("RETRY", url, error.message);
    await pause(1500);
    await inspect(url, refs);
  }
}

// A PDF with an updated URL needs review even if it still downloads.
for (const url of indexedDocuments.keys())
  if (!sites.get(new URL(url).hostname)?.has(url))
    throw new Error("Missing pinned document in source audit: " + url);
if (process.argv.includes("--contacts")) {
  for (const [host, pages] of sites) {
    for (const url of pages.keys())
      if (!boundaryEvidence.has(url)) pages.delete(url);
    if (!pages.size) sites.delete(host);
  }
}
if (process.argv.includes("--documents")) {
  for (const [host, pages] of sites) {
    for (const url of pages.keys())
      if (!indexedDocuments.has(url)) pages.delete(url);
    if (!pages.size) sites.delete(host);
  }
}

// Recheck one published host after an outage without contacting every
// other school agency again. The argument cannot introduce a new URL.
const hostArgument = process.argv.find((v) => v.startsWith("--host="));
if (hostArgument) {
  const host = hostArgument.slice("--host=".length).toLowerCase();
  if (!sites.has(host)) throw new Error("No source links for this host");
  for (const key of sites.keys()) if (key !== host) sites.delete(key);
}

// Serialize reads from each host, even when several districts use it.
const queue = [...sites.values()].sort((a, b) => b.size - a.size);
async function worker() {
  while (queue.length) {
    const pages = queue.shift()!;
    let first = true;
    for (const [url, refs] of pages) {
      if (!first) await pause(550);
      first = false;
      try {
        await checkPage(url, refs);
      } catch (error) {
        failures++;
        console.error(
          "REVIEW",
          refs.map((r) => r.title).join(", "),
          url,
          error instanceof Error ? error.message : String(error),
        );
      }
    }
  }
}
await Promise.all(Array.from({ length: 4 }, worker));
console.log(
  count +
    " public pages checked across " +
    sites.size +
    " hosts, " +
    failures +
    " require review.",
);
if (failures) process.exitCode = 1;
