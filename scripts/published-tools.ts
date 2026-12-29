import { parse, type DefaultTreeAdapterTypes as HTML } from "parse5";
import originals from "./records/locator-redirects.json" with { type: "json" };
import { districtOptions } from "../src/lib/districts.ts";
import { districtResource, schoolTools } from "../src/lib/enrollment.ts";

// These three are documents published on the agency's own site. They need
// no intermediary. The Jefferson PDF also has a pinned digest.
const directPages = new Map([
  [
    "https://www.tamdistrict.org/about-us/about-us/cities-in-the-tuhsd",
    "2165482",
  ],
  [
    "https://www.sfusd.edu/student-assignment-policy/tiebreakers/attendance-area",
    "3868478",
  ],
  [
    "https://www.jsd.k12.ca.us/files/user/2781/file/BOUNDARY-BOOK-2026-2027%282%29.pdf",
    "4168916",
  ],
]);

export function schoolPublications() {
  const via = new Map<string, { tool: string; url: string; source?: string }>(
    Object.entries(originals),
  );
  const direct = new Map(directPages);
  const publications = districtOptions.flatMap(({ district: d }) => {
    const tools = schoolTools(d);
    if (!tools.length) return [];
    const resource = districtResource(d.cds)!.url.split("#")[0];
    const alias = via.get(d.cds);
    return tools.map(({ url, label }) => {
      const route = alias?.tool === label ? alias : undefined;
      if (route && !via.delete(d.cds))
        throw new Error("Ambiguous locator redirect for " + d.name);
      const source = route?.source
        ? tools.find((t) => t.label === route.source)?.url
        : resource;
      if (!source || new URL(source).origin !== new URL(resource).origin)
        throw new Error("Missing district referral for " + d.name);
      const local = direct.get(url) === d.cds;
      if (local) {
        if (new URL(source).origin !== new URL(url).origin)
          throw new Error("District document changed host");
        direct.delete(url);
      }
      return {
        cds: d.cds,
        title: d.name + " " + label,
        source,
        published: local ? undefined : (route?.url ?? url),
        target: url,
      };
    });
  });
  if (direct.size || via.size)
    throw new Error("A published school resource needs review");
  return publications;
}

function attribute(element: HTML.Element, field: string) {
  return element.attrs.find((a) => a.name === field)?.value;
}

// Normalize just the display controls on a district-published My Map.
// Another user account, map ID, or editor path is not interchangeable.
function identity(url: URL) {
  if (
    url.origin === "https://www.google.com" &&
    /^\/maps\/d\/(?:u\/0\/)?viewer$/.test(url.pathname)
  ) {
    url.pathname = "/maps/d/viewer";
    url.searchParams.delete("ll");
    url.searchParams.delete("z");
  }
  return url.href;
}

function destination(raw: string, page: URL) {
  if (!URL.canParse(raw, page)) return;
  let url = new URL(raw, page);
  if (url.username || url.password) return;
  // Union Elementary's Google Sites link wraps the district's URL.
  if (
    page.hostname === "www.unionsd.org" &&
    url.origin === "https://www.google.com" &&
    url.pathname === "/url"
  ) {
    const args = url.searchParams.getAll("q");
    if (
      args.length !== 1 ||
      url.searchParams.has("url") ||
      !URL.canParse(args[0])
    )
      return;
    url = new URL(args[0]);
  }
  // Moreland still publishes the HTTP form. Only probe HTTPS.
  if (
    page.hostname === "www.moreland.org" &&
    url.href === "http://locator.decisioninsite.com/?StudyID=162014"
  )
    url.protocol = "https:";
  if (url.protocol !== "https:" || url.username || url.password) return;
  return identity(url);
}

// Fairfield-Suisun publishes the menu in Nuxt's data table, not on a
// static anchor. Read just the public link entry without running page code.
function menuLinks(script: HTML.Element) {
  const json = script.childNodes
    .map((c) => ("value" in c ? c.value : ""))
    .join("");
  const refs = JSON.parse(json);
  if (!Array.isArray(refs)) return [];
  const links: string[] = [];
  for (const entry of refs) {
    if (!entry || typeof entry !== "object") continue;
    if (
      refs[entry.type] === "link" &&
      refs[entry.name] === "Locate your School" &&
      refs[entry.hidden] === false &&
      refs[entry.status] === "published" &&
      typeof refs[entry.url] === "string"
    )
      links.push(refs[entry.url]);
  }
  return links;
}

// Only accept actual link targets or embedded tools on the authority's
// page. Ignore strings in unrelated JavaScript, comments and visible text.
export function publishedLinks(pageURL: string, markup: string) {
  const dom = parse(markup);
  const root = new URL(pageURL);
  let base: URL | undefined;
  const targets: string[] = [];
  function visit(node: HTML.Node) {
    if ("tagName" in node) {
      const tag = node.tagName;
      if (tag === "base" && !base) {
        const href = attribute(node, "href");
        if (href) base = new URL(href, root);
      }
      if (tag === "a" || tag === "area" || tag === "iframe") {
        const href = attribute(node, tag === "iframe" ? "src" : "href");
        if (href) targets.push(href);
      }
      if (
        tag === "script" &&
        root.hostname === "www.fsusd.org" &&
        attribute(node, "type") === "application/json" &&
        attribute(node, "id") === "__NUXT_DATA__"
      )
        targets.push(...menuLinks(node));
    }
    if ("childNodes" in node) for (const child of node.childNodes) visit(child);
  }
  visit(dom);
  return new Set(
    targets
      .map((t) => destination(t, base ?? root))
      .filter((t) => t !== undefined),
  );
}
