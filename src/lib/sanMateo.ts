// San Mateo County publishes TRA in the Active Parcels download, not in
// the public parcel viewer. The first two ZIP entries are a tiny code page
// and the DBF. Request only that prefix. Never send an address or APN.
const file = "SAN_MATEO_COUNTY_ACTIVE_PARCELS.dbf";
const limit = 25_000_000;
const text = new TextDecoder("utf-8", { fatal: true });
const fields = [
  "APN",
  "SITUS_ADDR",
  "SITUS_CITY",
  "SITUS_NO1",
  "SITUS_NO2",
  "SITUS_BOX",
  "TRA",
] as const;
export type CountyRow = Record<(typeof fields)[number], string>;
type RangeReader = (
  url: string,
  length: number,
) => Promise<Uint8Array<ArrayBuffer>>;

function requireFormat(test: unknown): asserts test {
  if (!test) throw new Error("Unexpected San Mateo County file");
}

async function prefix(url: string, length: number) {
  const response = await fetch(url, {
    headers: { Range: "bytes=0-" + (length - 1) },
    credentials: "omit",
    referrerPolicy: "no-referrer",
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(45000),
  });
  if (
    response.status !== 206 ||
    Number(response.headers.get("content-length")) !== length
  ) {
    await response.body?.cancel();
    throw new Error("The county file must support byte ranges");
  }
  const bytes = new Uint8Array(await response.arrayBuffer());
  requireFormat(bytes.length === length);
  return bytes;
}

// Accept the county's exact ZIP layout. Refuse encryption, data descriptors,
// ZIP64, changed column layouts and oversized, partial or corrupted files.
function locate(data: Uint8Array<ArrayBuffer>) {
  const header = new DataView(data.buffer, data.byteOffset, data.length);
  let pos = 0;
  for (const expected of [file.replace(".dbf", ".cpg"), file]) {
    requireFormat(
      header.getUint32(pos, true) === 0x04034b50 &&
        header.getUint16(pos + 6, true) === 0 &&
        header.getUint16(pos + 8, true) === 8,
    );
    const length = header.getUint32(pos + 18, true);
    const size = header.getUint32(pos + 22, true);
    const nameEnd = pos + 30 + header.getUint16(pos + 26, true);
    requireFormat(text.decode(data.subarray(pos + 30, nameEnd)) === expected);
    const start = nameEnd + header.getUint16(pos + 28, true);
    const end = start + length;
    requireFormat(
      length > 0 && end <= limit && size > 0 && size <= 500_000_000,
    );
    if (expected === file)
      return { start, end, size, crc: header.getUint32(pos + 14, true) };
    pos = end;
  }
  throw new Error("Missing county table");
}

function schema(block: Uint8Array, size: number) {
  const h = new DataView(block.buffer, block.byteOffset, block.length);
  const count = h.getUint32(4, true),
    header = h.getUint16(8, true),
    width = h.getUint16(10, true);
  requireFormat(
    count > 0 &&
      width > 0 &&
      header >= 65 &&
      header <= 4096 &&
      (header - 33) % 32 === 0 &&
      block[header - 1] === 13 &&
      size === header + count * width + 1,
  );
  const columns = new Map<string, [number, number]>();
  let offset = 1;
  for (let p = 32; p + 32 < header; p += 32) {
    const name = text.decode(block.subarray(p, p + 11)).replace(/\0+$/, "");
    const end = offset + block[p + 16];
    requireFormat(!columns.has(name) && end > offset && block[p + 11] === 67);
    columns.set(name, [offset, end]);
    offset = end;
  }
  requireFormat(
    offset === width && fields.every((field) => columns.has(field)),
  );
  function read(row: Uint8Array, field: (typeof fields)[number]) {
    const [from, to] = columns.get(field)!;
    return text.decode(row.subarray(from, to)).trim();
  }
  return { count, header, width, read };
}

// Scan the fixed-width table in bounded blocks. Only requested APNs leave
// this function. A duplicate APN remains ambiguous even across identical rows.
async function scan(
  stream: ReadableStream<Uint8Array>,
  size: number,
  ids: ReadonlySet<string>,
) {
  const found = new Map<string, CountyRow[]>();
  let table: ReturnType<typeof schema> | undefined;
  let seen = 0,
    bytes = 0;
  let carry = new Uint8Array();
  const reader = stream.getReader();
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      bytes += value.length;
      requireFormat(bytes <= size);
      const chunk = new Uint8Array(carry.length + value.length);
      chunk.set(carry);
      chunk.set(value, carry.length);
      let pos = 0;
      if (!table) {
        if (chunk.length < 4096 && bytes < size) {
          carry = chunk;
          continue;
        }
        table = schema(chunk, size);
        pos = table.header;
      }
      while (pos + table.width <= chunk.length && seen < table.count) {
        const row = chunk.subarray(pos, pos + table.width);
        requireFormat(row[0] === 32);
        const id = table.read(row, "APN");
        if (ids.has(id)) {
          const matches = found.get(id) ?? [];
          if (matches.length < 2) {
            const entry = {} as CountyRow;
            for (const field of fields) entry[field] = table.read(row, field);
            matches.push(entry);
            found.set(id, matches);
          }
        }
        pos += table.width;
        seen++;
      }
      carry = chunk.slice(pos);
    }
    requireFormat(
      bytes === size &&
        seen === table?.count &&
        carry.length === 1 &&
        carry[0] === 26,
    );
    return found;
  } finally {
    await reader.cancel().catch(() => {});
  }
}

export async function countyRows(
  url: string,
  ids: ReadonlySet<string>,
  read: RangeReader = prefix,
) {
  requireFormat(ids.size && [...ids].every((id) => /^\d{9}$/.test(id)));
  const head = await read(url, 512);
  const { start, end, size, crc } = locate(head);
  const part = await read(url, end);
  requireFormat(
    part.length === end &&
      head.subarray(0, start).every((b, i) => b === part[i]),
  );
  // A ZIP method-8 entry and a gzip stream share the same DEFLATE payload.
  // Reuse the ZIP's CRC and length so the native decoder verifies both
  // before accepting even one row. No full-size uncompressed copy is made.
  const footer = new DataView(new ArrayBuffer(8));
  footer.setUint32(0, crc, true);
  footer.setUint32(4, size, true);
  const compressed = new Blob([
    new Uint8Array([31, 139, 8, 0, 0, 0, 0, 0, 0, 255]),
    part.subarray(start),
    footer.buffer,
  ]);
  return scan(
    compressed.stream().pipeThrough(new DecompressionStream("gzip")),
    size,
    ids,
  );
}
