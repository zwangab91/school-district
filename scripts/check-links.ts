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
import { publishedLinks, schoolPublications } from "./published-tools.ts";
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
const committeeMarkers: Record<string, string[]> = {
  "21": [
    "Marin County Committee on School District Organization",
    "Meeting Agendas and Materials",
  ],
  "28": ["NCOE Governance Team Handbook", "Board Agendas"],
  "41": ["Recent Territory Transfers"],
  "43": ["County Committee Meeting Agendas and Minutes", "As of October 2026"],
  "48": [
    "County Committee of School District Organization",
    "View agendas, minutes and recordings here",
  ],
  "49": ["Public Hearing Notice"],
};
const boundaryEvidence = new Map<string, string[]>([
  [
    education["01"].url,
    ["Alameda County School Districts", "Alameda Unified School District"],
  ],
  [
    education["07"].url,
    [
      "SCHOOL DISTRICTS IN CONTRA COSTA COUNTY",
      "Acalanes Union High",
      "Liberty Union High",
    ],
  ],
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
  [
    officials.completion,
    ["complete when the board of supervisors makes the order"],
  ],
  [
    officials.effectiveDate,
    ["effective for all purposes on July 1 of the calendar year following"],
  ],
  [
    officials.orderEvidence,
    [
      "one year from the date of the order",
      "the order shall be conclusive evidence",
    ],
  ],
  [
    officials.schoolYear,
    [
      "school year begins on the first day of July and ends on the last day of June",
    ],
  ],
  [
    officials.filingContents,
    [
      "a certified copy of the ordinance or resolution",
      "a legal description of said boundaries",
    ],
  ],
  [
    officials.filingOffices,
    ["filed with each assessor", "State Board of Equalization in Sacramento"],
  ],
  [
    officials.boeRecords,
    ["Public Records Act request", "BOEPRARequests@boe.ca.gov"],
  ],
  [
    officials.residency,
    ["the residency of either the parent or legal guardian"],
  ],
  [
    officials.residencyExceptions,
    ["a pupil complies with the residency requirements"],
  ],
  [
    officials.residencyEvidence,
    ["reasonable evidence that the pupil meets the residency requirements"],
  ],
  [
    education["38"].tool!.url.split("#")[0],
    [
      "Temporary residence in San Francisco",
      "A person who owns property in San Francisco",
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
    if (!committeeMarkers[code]?.length)
      throw new Error("Missing committee evidence for " + name);
    include(name + " boundary changes", contact.changes.url);
    boundaryEvidence.set(
      contact.changes.url.split("#")[0],
      committeeMarkers[code],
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
  ["https://www.chooseousd.org/", "https://www.chooseousd.org/en"],
  [
    "https://fremontunified.org/enroll",
    "https://fremontunified.org/about/sped-student-support/student-support-services/enrollment-registration/",
  ],
  [
    "https://www.scsdk8.org/apps/pages/index.jsp?uREC_ID=1122061&type=d&pREC_ID=1394610",
    "https://www.scsdk8.org/apps/pages/School-Boundaries",
  ],
  [
    "https://www.srcschools.org/families/find-my-school",
    "https://www.srcschools.org/2026-2027-enrollment/registration-information/find-my-school",
  ],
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
const napaHandbook = officials.napaHandbook.split("#")[0];
referrals.set(boundaryContacts["28"].changes!.url, napaHandbook);
// A revised street guide can move a residence to another page, even if the
// published URL stays the same. Check each original document in full.
const indexedDocuments = new Map<string, string>();
indexedDocuments.set(
  napaHandbook,
  "dd4ad06b8fd726e7722ba69594df69186b670b49c0a29f5b388a27d9375a455e",
);
for (const cds of Object.keys(marinPins) as (keyof typeof marinPins)[]) {
  for (const field of ["description", "map"] as const)
    indexedDocuments.set(marinDocuments[cds][field], marinPins[cds][field]);
}
for (const [cds, digest] of Object.entries(guidePins)) {
  const d = districtOptions.find((v) => v.district.cds === cds)!.district;
  const documents = schoolTools(d).filter((t) =>
    new URL(t.url).pathname.toLowerCase().endsWith(".pdf"),
  );
  if (documents.length !== 1)
    throw new Error("Review district guide for " + d.name);
  indexedDocuments.set(new URL(documents[0].url).href, digest);
}
for (const { url, referral } of Object.values(lookupForms)) {
  redirects.set(url, url);
  if (referral) referrals.set(referral, url);
}

// Check both the school's actual link and the final tool. San Jose has
// separate locators for two school years. Checking only one would miss
// changes to the other.
const toolPages = new Set<string>();
const publishedTargets = new Map<string, Set<string>>();
const guidance = new Map<string, string>();
for (const { cds, source, published, target, title } of schoolPublications()) {
  toolPages.add(target);
  toolPages.add(source);
  if (!redirects.has(source)) redirects.set(source, source);
  if (!redirects.has(target)) redirects.set(target, target);
  if (cds === "2165367") {
    guidance.set(target, "house-number restrictions");
    publishedTargets.set(
      target,
      new Set([
        "https://drive.google.com/file/d/11xpSBpCYFXovh1IJyyttXlI7WcEok-sl/view?usp=drive_link",
      ]),
    );
  }
  if (cds === "2165466") {
    guidance.set(source, "open enrollment district");
    guidance.set(
      target,
      title.includes("2026–27") ? "2026-27 school year" : "2027-28 school year",
    );
  }
  if (!published) {
    if (cds === "2165482")
      guidance.set(target, "exception of Larkspur Landing");
    if (cds === "3868478")
      guidance.set(
        target,
        "Middle and high schools do not have attendance areas",
      );
    continue;
  }
  const urls = publishedTargets.get(source) ?? new Set<string>();
  urls.add(published);
  publishedTargets.set(source, urls);
  if (published !== target) {
    include(title + " referral", published);
    toolPages.add(published);
    redirects.set(published, target);
  }
}
// The district FAQ explains both Petaluma grade bands and links to the
// county service for confirming district of residence.
const petaluma = districtResource("4970854")!.url.split("#")[0];
publishedTargets.get(petaluma)!.add(education["49"].tool!.url);
guidance.set(petaluma, "for general guidance only");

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
    publishedTargets.has(url) ||
    toolPages.has(url) ||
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
      // The BOE encodes the at sign in its records request address.
      .replace(/&#(?:0*64|x0*40);/gi, "@")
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
  const tools = publishedTargets.get(url);
  if (tools) {
    const links = publishedLinks(final.href, text);
    for (const expectedLink of tools) {
      if (!links.has(expectedLink))
        throw new Error("District no longer links to " + expectedLink);
    }
  }
  const rule = guidance.get(url);
  if (rule && !text.includes(rule))
    throw new Error("District guidance changed, review " + rule);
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
      (fragment.startsWith("#fs-panel-") ||
        fragment.startsWith("#fsEl_") ||
        fragment.startsWith("#acc-block-")) &&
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
if (process.argv.includes("--tools")) {
  for (const [host, pages] of sites) {
    for (const url of pages.keys()) if (!toolPages.has(url)) pages.delete(url);
    if (!pages.size) sites.delete(host);
  }
}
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
