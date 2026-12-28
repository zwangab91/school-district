import { test } from "node:test";
import assert from "node:assert/strict";
import { EtagMismatch } from "pmtiles";
import { packPins, box, touches } from "../src/map/packing.ts";
import { StreetArchive } from "../src/map/archive.ts";
import { inViewport } from "../src/map/viewport.ts";
import { allLevels } from "../src/lib/districts.ts";
import { districtFrame, homesById, inside } from "../src/lib/homes.ts";

test("map windows respect holes, small islands and thin crossings", () => {
  const shape: GeoJSON.Polygon = {
    type: "Polygon",
    coordinates: [
      [
        [0, 0],
        [0, 10],
        [10, 10],
        [10, 0],
        [0, 0],
      ],
      [
        [3, 3],
        [3, 7],
        [7, 7],
        [7, 3],
        [3, 3],
      ],
    ],
  };
  assert.equal(inViewport(shape, [4, 4, 6, 6]), false);
  assert.equal(inViewport(shape, [0.1, 0.2, 1, 1]), true);
  assert.equal(inViewport(shape, [-1, -1, 15, 15]), true);
  assert.equal(inViewport(shape, [4, 1, 8, 3]), true);
  assert.equal(inViewport(shape, [10, 5, 12, 8]), false);
  assert.equal(
    inViewport(
      {
        type: "MultiPolygon",
        coordinates: [
          shape.coordinates,
          [
            [
              [4.5, 4.5],
              [5, 4.5],
              [5, 5],
              [4.5, 4.5],
            ],
          ],
        ],
      },
      [4, 4, 6, 6],
    ),
    true,
  );
  const triangle: GeoJSON.Polygon = {
    type: "Polygon",
    coordinates: [
      [
        [1, 1],
        [1, 9],
        [9, 1],
        [1, 1],
      ],
    ],
  };
  assert.equal(inViewport(triangle, [7, 7, 8, 8]), false);
  assert.equal(inViewport(triangle, [4.9, 4.9, 5.1, 5.1]), true);
});

test("property zoom uses the grade-specific TRA rows and includes the parcel point", () => {
  const { parcel } = homesById.get("west")!;
  assert.equal(districtFrame(parcel, []), undefined);
  const frame = districtFrame(parcel, allLevels)!;
  assert.ok("bounds" in frame && inside(parcel.point, frame.bounds));
  assert.deepEqual(
    districtFrame(parcel, ["middle"]),
    districtFrame(parcel, ["primary"]),
  );
  assert.deepEqual(frame, districtFrame(parcel, ["high"]));
  assert.notDeepEqual(frame, districtFrame(parcel, ["primary"]));
});

test("price and count pins keep every home on a crowded phone map", () => {
  const size = { x: 320, y: 368 };
  const controls = [
    { left: 30, right: 290, top: 10, bottom: 68 },
    { left: 238, right: 306, top: 215, bottom: 330 },
    { left: 12, right: 117, top: 296, bottom: 333 },
    { left: 78, right: 320, top: 350, bottom: 368 },
  ];
  const sites = Array.from({ length: 130 }, (_, i) => ({
    x: (79 * i) % size.x,
    y: (47 * i) % size.y,
    item: i,
  }));
  for (const zoom of [9, 12.5, 16]) {
    const pins = packPins(sites, size, zoom, [...controls], true);
    assert.deepEqual(
      pins.flatMap((p) => p.items).sort((a, b) => a - b),
      sites.map((s) => s.item),
    );
    const occupied = [...controls];
    for (const p of pins) {
      assert.ok(p.items.length);
      const rect = box(p.x, p.y, 70, 27);
      assert.ok(
        rect.left >= 0 &&
          rect.right <= 320 &&
          rect.top >= 0 &&
          rect.bottom <= size.y,
      );
      assert.ok(!occupied.some((obstacle) => touches(rect, obstacle)));
      occupied.push(rect);
    }
  }
});

test("a pin moved around a control retains the original leader endpoint", () => {
  const site = { x: 25, y: 30, item: "listing" };
  const [pin] = packPins(
    [site],
    { x: 600, y: 430 },
    13,
    [{ left: 18, top: 13, right: 345, bottom: 66 }],
    false,
  );
  assert.equal(pin.leader, true);
  assert.deepEqual(pin.tip, [25, 30]);
  const [pair] = packPins(
    [site, { ...site, item: "unit 2" }],
    { x: 600, y: 430 },
    17,
    [],
    false,
  );
  assert.deepEqual(pair.items, ["listing", "unit 2"]);
});

test("a map request accepts only its requested bytes and detects stale tiles", async (t) => {
  const source = new StreetArchive("/map");
  const range = "bytes 10-13/48";
  const download = t.mock.method(
    globalThis,
    "fetch",
    async (url: string, init: RequestInit) => {
      assert.equal(url, source.getKey());
      assert.equal(init.cache, "no-store");
      assert.equal(new Headers(init.headers).get("range"), "bytes=10-13");
      return new Response("tile", {
        status: 206,
        headers: { "Content-Range": range, ETag: '"v3"' },
      });
    },
  );
  const result = await source.getBytes(10, 4);
  assert.equal(new TextDecoder().decode(result.data), "tile");
  assert.equal(result.etag, '"v3"');
  await assert.rejects(source.getBytes(10, 4, undefined, '"v2"'), EtagMismatch);
  download.mock.mockImplementation(
    async () =>
      new Response("bad", { status: 206, headers: { "Content-Range": range } }),
  );
  await assert.rejects(source.getBytes(10, 4), /Incomplete/);
  download.mock.mockImplementation(
    async () =>
      new Response("tile", {
        status: 206,
        headers: { "Content-Range": "bytes 0-3/48" },
      }),
  );
  await assert.rejects(source.getBytes(10, 4), /Unexpected/);
});

test("a static server without Range support needs only one local archive download", async (t) => {
  const source = new StreetArchive("/map");
  const download = t.mock.method(
    globalThis,
    "fetch",
    async () => new Response("PMTilesHEADERcontents"),
  );
  const header = await source.getBytes(0, 7);
  assert.equal(new TextDecoder().decode(header.data), "PMTiles");
  const result = await source.getBytes(13, 8);
  assert.equal(new TextDecoder().decode(result.data), "contents");
  await assert.rejects(source.getBytes(17, 42), /Incomplete/);
  assert.equal(download.mock.callCount(), 1);
});

test("a static host returning an HTML shell does not poison a retry", async (t) => {
  const source = new StreetArchive("/map");
  const download = t.mock.method(
    globalThis,
    "fetch",
    async () => new Response("<!DOCTYPE html>"),
  );
  await assert.rejects(source.getBytes(0, 7), /Invalid/);
  download.mock.mockImplementation(async () => new Response("PMTilesHEADER"));
  assert.equal((await source.getBytes(0, 7)).data.byteLength, 7);
});
