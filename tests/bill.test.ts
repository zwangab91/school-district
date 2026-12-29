import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { once } from "node:events";
import { readBill, parseBill, billHandler } from "../scripts/county-bill.ts";
import { findAPN, findAddress, type ReadFile } from "../src/lib/parcels.ts";
import { checkBill } from "../src/lib/verify.ts";
import { billPath, currentBill } from "../src/lib/bill.ts";
import { stateRecord } from "../src/lib/sources.ts";
import { unpackData } from "../src/lib/data.ts";
import state from "./fixtures/contra-costa.json" with { type: "json" };

const read: ReadFile = async <T>(path: string) =>
  unpackData<T>(
    Uint8Array.from(await readFile("public/records/" + path)).buffer,
  );
const apn = "017-150-066-3";
const url =
  "https://taxcolp.contracosta.ca.gov/PTS_TaxbillsHtmlCY?APN=017-150-066";
const bill = {
  apn,
  address: "717 DAINTY AVE, BRENTWOOD CA",
  area: "010011",
  year: 2026,
};
// Representative county markup with synthetic bill number and finance fields.
const html = [
  "<title>Secured property tax bill - " + apn + "</title>",
  "<h1>Secured property tax bill (current year)</h1>",
  "<h2>Property and bill identification</h2>",
  "<dl>",
  "<dt>Property address</dt><dd>" + bill.address + "</dd>",
  "<dt>Assessor parcel number (APN)</dt><dd>" + apn + " 0</dd>",
  "<dt>Bill number</dt><dd>2026-123456</dd>",
  "<dt>Tax rate area (TRA)</dt><dd>10011</dd>",
  "<dt>Bill type</dt><dd>ORIGINAL</dd>",
  "</dl>",
  "<dt>Net taxable value as of Jan 1, 2026</dt><dd>PRIVATE</dd>",
  "<dt>Amount paid</dt><dd>PRIVATE</dd>",
].join("\n   ");

test("Contra Costa lookup accepts the body or full APN and never imports a district or value", async () => {
  const list = await findAddress(
    "717 Dainty Avenue, Brentwood, CA 94513",
    read,
  );
  assert.equal(list.length, 1);
  const parcel = list[0];
  assert.equal(parcel.apn, apn);
  assert.equal(parcel.area, "");
  assert.deepEqual(parcel.assignments, []);
  assert.equal(parcel.assessed, 0);
  for (const q of [apn, "017-150-066", "0171500663", "APN 017150066"])
    assert.deepEqual(await findAPN(q, read), list);
  assert.deepEqual(await findAPN("017-150-066-2", read), []);
  assert.deepEqual(await findAddress("717 Dainty Ave #3, Brentwood", read), []);
  assert.deepEqual(
    await findAddress("717 Dainty Ave, Brentwood CA 94516", read),
    [],
  );
});

test("the county bill reader preserves only four reviewed fields", async () => {
  assert.equal(currentBill(apn), url);
  assert.deepEqual(parseBill(html, apn), bill);
  for (const changed of [
    html.replace("ORIGINAL", "REVISED"),
    html.replace("2026-", "2025-"),
    html.replace("10011", "1 0011"),
    html.replace(apn + " 0", apn + " 1"),
    html + html,
    html.replace(bill.address, "<div>" + bill.address + "</div>"),
    html.replace("Tax rate area", "District"),
    html + "<dt>Tax rate area (TRA)</dt>",
  ]) {
    assert.equal(parseBill(changed, apn), undefined);
  }
  const result = await readBill(apn, async (input, opts) => {
    assert.equal(input, url);
    assert.equal(opts.redirect, "error");
    assert.equal(opts.credentials, "omit");
    return new Response(html, {
      headers: { "Content-Type": "text/html;charset=utf-8" },
    });
  });
  assert.deepEqual(result, bill);
  await assert.rejects(readBill(apn, async () => new Response(html)));
  await assert.rejects(
    readBill(
      apn,
      async () =>
        new Response(html + " ".repeat(33000), {
          headers: { "Content-Type": "text/html" },
        }),
    ),
  );
  let attempts = 0;
  for (const id of [
    "017-150-066",
    "017-150-066-3?redirect=end",
    "https://invalid.example",
    "0171500663",
  ]) {
    await assert.rejects(
      readBill(id, async () => {
        attempts++;
        return new Response(html);
      }),
    );
  }
  assert.equal(attempts, 0);
});

test("the local handler accepts only a user-initiated same-site POST and bounds requests", async (t) => {
  let hits = 0;
  const handler = billHandler(async (u, opts) => {
    assert.equal(u, url);
    assert.deepEqual(opts.headers, { Accept: "text/html" });
    hits++;
    return new Response(html, { headers: { "Content-Type": "text/html" } });
  });
  const server = createServer((req, res) =>
    handler(req, res, () => res.writeHead(404).end()),
  );
  server.listen(0, "127.0.0.1");
  t.after(() => server.close());
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const endpoint = "http://127.0.0.1:" + address.port + "/" + billPath;
  const post = (id = apn, site = "same-origin") =>
    fetch(endpoint, {
      method: "POST",
      headers: {
        "X-Parcel-Number": id,
        "Sec-Fetch-Site": site,
        Cookie: "never forwarded",
      },
    });
  assert.equal((await fetch(endpoint)).status, 400);
  assert.equal((await post(apn, "cross-site")).status, 400);
  assert.equal((await post(apn + "x")).status, 400);
  assert.equal(hits, 0);
  const response = await post();
  assert.match(response.headers.get("cache-control") ?? "", /no-store/);
  assert.deepEqual(await response.json(), bill);
  for (let i = 1; i < 15; i++) assert.equal((await post()).status, 200);
  assert.equal((await post()).status, 429);
  assert.equal(hits, 15);
});

test("missing or mismatched county and state evidence withholds the result", async () => {
  const [p] = await findAPN(apn, read);
  let calls = 0;
  const readState = async (url: string) => {
    calls++;
    assert.equal(url, stateRecord("07", bill.area, 2026));
    return state["010011"];
  };
  for (const change of [
    { apn: "017-150-066-5" },
    { area: "10011" },
    { year: 2025 },
    { address: bill.address.replace("BRENTWOOD", "OAKLEY") },
    { address: "717 DAINTY AVE 3, BRENTWOOD CA" },
  ])
    assert.equal(
      (await checkBill(p, async () => ({ ...bill, ...change }), readState))
        .outcome,
      "county",
    );
  assert.equal(
    (await checkBill(p, async () => undefined, readState)).outcome,
    "county",
  );
  assert.equal(
    (
      await checkBill(
        p,
        async () => {
          throw new Error();
        },
        readState,
      )
    ).outcome,
    "unavailable",
  );
  assert.equal(calls, 0);
  assert.equal(
    (
      await checkBill(
        p,
        async () => bill,
        async () => state["016002"],
      )
    ).outcome,
    "state",
  );
  assert.equal(
    (
      await checkBill(
        p,
        async () => bill,
        async () => ({ features: state["010011"].features.slice(1) }),
      )
    ).outcome,
    "state",
  );
  assert.deepEqual(await checkBill(p, async () => bill, readState), {
    outcome: "match",
    area: "010011",
  });
  assert.equal(calls, 1);
  const [unit] = await findAPN("196150013", read);
  const unitBill = {
    apn: unit.apn,
    address: "562 EL PINTADO A, DANVILLE CA",
    area: "016002",
    year: 2026,
  };
  assert.equal(
    (
      await checkBill(
        unit,
        async () => unitBill,
        async () => state["016002"],
      )
    ).outcome,
    "match",
  );
  assert.equal(
    (
      await checkBill(
        unit,
        async () => ({ ...unitBill, address: "562 EL PINTADO, DANVILLE CA" }),
        readState,
      )
    ).outcome,
    "county",
  );
});
