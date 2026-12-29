import { test } from "node:test";
import assert from "node:assert/strict";
import {
  publishedLinks,
  schoolPublications,
} from "../scripts/published-tools.ts";

test("each school tool is a district publication or has an identified referral", () => {
  const references = schoolPublications();
  assert.equal(new Set(references.map((r) => r.cds)).size, 68);
  assert.equal(references.length, 76);
  assert.equal(
    references.filter((r) => r.published && r.published !== r.target).length,
    23,
  );
  for (const { source, published, target } of references) {
    assert.equal(new URL(source).protocol, "https:");
    if (published) assert.equal(new URL(published).protocol, "https:");
    else assert.equal(new URL(source).origin, new URL(target).origin);
  }
  const ross = references.find(
    (r) => r.cds === "2175002" && r.target.endsWith(".pdf"),
  )!;
  assert.match(ross.source, /school-boundaries$/);
  assert.match(ross.published!, /d4df60b2-9316-407e-956c-381b8fe688cb$/);
  assert.match(ross.target, /Revised1026\.pdf$/);
  const tamalpais = references.find((r) => r.cds === "2165482" && r.published)!;
  assert.match(tamalpais.source, /tamdistrict\.org.*student-registration$/);
  assert.match(tamalpais.published!, /tamdistrict\.org.*c8c189c0-/);
  assert.match(tamalpais.target, /CitiesintheTUHSD_1\.pdf$/);
  const sr = references.filter((r) => r.cds === "2165466");
  assert.deepEqual(
    sr.map((r) => r.source),
    Array(2).fill("https://www.srcs.org/myschool"),
  );
  assert.notEqual(sr[0].target, sr[1].target);
});

test("only real links, mapped URLs and iframe sources prove a district's referral", () => {
  const markup = [
    "<!-- <a href='/old'>Old</a> -->",
    "<p>https://district.test/in-text</p>",
    "<script>window.url='https://district.test/in-script'</script>",
    "<a href='https://school.test/?id=41&amp;v=2'>Tool</a>",
    "<a href='http://school.test/insecure'>Old app</a>",
    "<iframe src='//host.test/locator?studyID=94'></iframe>",
    "<a href='https://www.google.com/maps/d/u/0/viewer?mid=abc&amp;ll=38%2C-122&amp;z=13'>Map</a>",
    "<area href='direct'>",
  ].join("");
  const links = publishedLinks("https://district.test/enroll/start", markup);
  assert.deepEqual(
    links,
    new Set([
      "https://school.test/?id=41&v=2",
      "https://host.test/locator?studyID=94",
      "https://www.google.com/maps/d/viewer?mid=abc",
      "https://district.test/enroll/direct",
    ]),
  );
  assert(!links.has("https://school.test/?id=41"));
  assert(!links.has("https://host.test/locator?studyID=9"));
});

test("verify the district's specific menu entry and link wrapper without executing page scripts", () => {
  const destination = "https://school.test/our-district";
  const query =
    "https://www.google.com/url?q=" + encodeURIComponent(destination);
  const site = "https://www.unionsd.org/about/usd-schools";
  assert(
    publishedLinks(site, '<a href="' + query + '">Check</a>').has(destination),
  );
  assert(
    !publishedLinks(site, '<a href="' + query + '&amp;q=x">Check</a>').has(
      destination,
    ),
  );
  const menu = (hidden: boolean, status: string) => {
    const table = [
      { name: 1, hidden: 2, status: 3, type: 4, url: 5 },
      "Locate your School",
      hidden,
      status,
      "link",
      destination,
    ];
    return publishedLinks(
      "https://www.fsusd.org/o/fsusd/page/registration",
      '<script id="__NUXT_DATA__" type="application/json">' +
        JSON.stringify(table) +
        "</script>",
    );
  };
  assert(menu(false, "published").has(destination));
  assert(!menu(false, "draft").has(destination));
  assert(!menu(true, "published").has(destination));
});
