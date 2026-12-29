import {
  EtagMismatch,
  PMTiles,
  type Source,
  type RangeResponse,
} from "pmtiles";
import type { Extent } from "../lib/districts.ts";

// These limits constrain map movement only. The low-zoom surroundings are
// wider than the pan limits so a wide viewport can still show the coast.
export const regionalBounds: Extent = [-124, 36.05, -120.29, 39.39];
export const overviewBounds: Extent = [-131, 30, -113, 45];

// Serve all original Bay Area tiles first. The second archive contains
// context for joint districts and wide views, with the urban core omitted.
// PMTiles reads its header on first use. Neither lookup geocodes a home.
export class RegionalStreets extends PMTiles {
  private context: PMTiles;
  constructor(bay: Source, context: Source) {
    super(bay);
    this.context = new PMTiles(context);
  }
  override async getZxy(z: number, x: number, y: number, signal?: AbortSignal) {
    const tile = await super.getZxy(z, x, y, signal);
    if (tile || signal?.aborted) return tile;
    return this.context.getZxy(z, x, y, signal);
  }
}

// Request only the map bytes needed for this view. Chromium can merge
// overlapping 206s from a shared cache entry into an invalid gzip stream.
// The map renderer already caches tiles in memory.
export class StreetArchive implements Source {
  private url: string;
  private full?: Promise<ArrayBuffer>;
  constructor(url: string) {
    this.url = url;
  }
  getKey() {
    return this.url;
  }
  async getBytes(
    offset: number,
    length: number,
    signal?: AbortSignal,
    etag?: string,
  ): Promise<RangeResponse> {
    const end = offset + length;
    if (!this.full) {
      const request = "bytes=" + offset + "-" + (end - 1);
      const response = await fetch(this.url, {
        signal,
        headers: { Range: request },
        cache: "no-store",
      });
      const version = response.headers.get("etag");
      const tag = version && !version.startsWith("W/") ? version : undefined;
      if (response.status === 416 || (tag && etag && tag !== etag)) {
        await response.body?.cancel();
        throw new EtagMismatch("Map archive changed");
      }
      if (response.status === 206) {
        const range = response.headers.get("content-range");
        if (!range?.startsWith("bytes " + offset + "-" + (end - 1) + "/")) {
          await response.body?.cancel();
          throw Error("Unexpected map byte range");
        }
        const data = await response.arrayBuffer();
        if (data.byteLength !== length) throw Error("Incomplete map tile");
        return { data, etag: tag };
      }
      // Simple static servers may ignore the first Range request. Keep just
      // one copy of the local archive in this case, never one per tile.
      if (
        response.status !== 200 ||
        offset !== 0 ||
        Number(response.headers.get("content-length")) > 64 * 1024 * 1024
      ) {
        await response.body?.cancel();
        throw Error("Street map is unavailable");
      }
      this.full = response
        .arrayBuffer()
        .then((buffer) => {
          if (
            buffer.byteLength > 64 * 1024 * 1024 ||
            new TextDecoder().decode(buffer.slice(0, 7)) !== "PMTiles"
          )
            throw Error("Invalid map archive");
          return buffer;
        })
        .catch((e) => {
          this.full = undefined;
          throw e;
        });
    }
    const data = (await this.full).slice(offset, end);
    if (data.byteLength !== length) throw Error("Incomplete map archive");
    return { data };
  }
}
