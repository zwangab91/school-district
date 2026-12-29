import type { Connect } from "vite";
import { currentBill, billPath, type Bill } from "../src/lib/bill.ts";

// Only accept the county's current, original secured-bill layout. Never
// return, cache, or log any of the assessment or payment fields.
export function parseBill(html: string, parcel: string): Bill | undefined {
  const lines = html.replace(/\s+/g, " ");
  const identifier =
    /<h2>Property and bill identification<\/h2> <dl> (.*?)<\/dl>/g;
  const blocks = [...lines.matchAll(identifier)];
  if (
    blocks.length !== 1 ||
    !lines.includes("<h1>Secured property tax bill (current year)</h1>") ||
    !lines.includes(
      "<title>Secured property tax bill - " + parcel + "</title>",
    ) ||
    (lines.match(/<dt>Tax rate area \(TRA\)<\/dt>/g) ?? []).length !== 1
  )
    return;
  const fields = blocks[0][1]
    .trim()
    .match(
      /^<dt>Property address<\/dt><dd>([A-Z0-9 '-]+, [A-Z '-]+ CA)<\/dd> <dt>Assessor parcel number \(APN\)<\/dt><dd>(\d{3}-\d{3}-\d{3}-\d) 0<\/dd> <dt>Bill number<\/dt><dd>(\d{4})-\d{1,9}<\/dd> <dt>Tax rate area \(TRA\)<\/dt><dd>(\d{1,6})<\/dd> <dt>Bill type<\/dt><dd>ORIGINAL<\/dd>$/,
    );
  if (!fields) return;
  const [, address, apn, year, area] = fields;
  if (
    apn !== parcel ||
    !lines.includes("<dt>Net taxable value as of Jan 1, " + year + "</dt>")
  )
    return;
  return { apn, year: Number(year), address, area: area.padStart(6, "0") };
}

type Get = (url: string, options: RequestInit) => Promise<Response>;

export async function readBill(apn: string, get: Get = fetch) {
  const response = await get(currentBill(apn), {
    headers: { Accept: "text/html" },
    signal: AbortSignal.timeout(9000),
    credentials: "omit",
    redirect: "error",
    cache: "no-store",
  });
  const stream = response.body?.getReader();
  if (!stream) throw new Error("Missing bill");
  try {
    if (
      !response.ok ||
      !/^text\/html(?:;|$)/i.test(response.headers.get("content-type") ?? "")
    )
      throw new Error("County unavailable");
    const limit = 32_768;
    const bytes = new Uint8Array(limit);
    let offset = 0;
    for (;;) {
      const { done, value } = await stream.read();
      if (done) break;
      if (offset + value.length > limit)
        throw new Error("Unexpected bill size");
      bytes.set(value, offset);
      offset += value.length;
    }
    return parseBill(
      new TextDecoder("utf-8", { fatal: true }).decode(
        bytes.subarray(0, offset),
      ),
      apn,
    );
  } finally {
    await stream.cancel();
  }
}

// A single fixed destination. A custom header keeps APNs out of URL logs
// and prevents other origins from submitting simple form requests.
export function billHandler(get: Get = fetch): Connect.NextHandleFunction {
  const requests: number[] = [];
  let active = 0;
  return async (req, res, next) => {
    if (req.url !== "/" + billPath) return next();
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("Content-Type", "application/json");
    res.setHeader("X-Content-Type-Options", "nosniff");
    const apn = req.headers["x-parcel-number"];
    const site = req.headers["sec-fetch-site"];
    if (
      req.method !== "POST" ||
      (site && site !== "same-origin") ||
      typeof apn !== "string" ||
      !/^\d{3}-\d{3}-\d{3}-\d$/.test(apn)
    ) {
      res.writeHead(400).end();
      return;
    }
    const now = Date.now();
    while (requests.length && now - requests[0] >= 60_000) requests.shift();
    if (requests.length >= 15 || active >= 3) {
      res.setHeader("Retry-After", "60");
      res.writeHead(429).end();
      return;
    }
    requests.push(now);
    active++;
    try {
      const result = await readBill(apn, get);
      if (!result) res.writeHead(422).end();
      else res.end(JSON.stringify(result));
    } catch {
      res.writeHead(502).end();
    } finally {
      active--;
    }
  };
}
