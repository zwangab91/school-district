import { roads, streetLabels } from "./roads.ts";
import {
  overviewBounds,
  regionalBounds,
  RegionalStreets,
  StreetArchive,
} from "./archive.ts";
import L from "leaflet";
import {
  leafletLayer,
  paintRules,
  labelRules,
  type Labelers,
} from "protomaps-leaflet";
import { namedFlavor } from "@protomaps/basemaps";
import type { Extent, Point } from "../lib/districts.ts";
import type { Target, View } from "../lib/homes.ts";

export const latLng = ([lng, lat]: Point): L.LatLngTuple => [lat, lng];
export const bounds = ([w, s, e, n]: Extent): L.LatLngBounds =>
  L.latLngBounds([s, w], [n, e]);
const streetFile = (name: string) =>
  new StreetArchive(
    new URL(
      import.meta.env.BASE_URL + "maps/" + name + ".pmtiles",
      document.baseURI,
    ).href,
  );
const archive = new RegionalStreets(streetFile("bay"), streetFile("context"));

export function openMap(node: HTMLElement) {
  // The Leaflet adapter of protomaps-leaflet extends the browser's L.GridLayer.
  Object.assign(window, { L });
  const map = L.map(node, {
    zoomControl: false,
    // DistrictMap observes the actual map pane, including split-view changes.
    trackResize: false,
    attributionControl: false,
    preferCanvas: true,
    minZoom: 7.5,
    maxZoom: 18,
    zoomSnap: 0.1,
    zoomDelta: 1,
    zoomAnimation: false,
    fadeAnimation: false,
    markerZoomAnimation: false,
    maxBounds: bounds(regionalBounds),
    maxBoundsViscosity: 0.88,
    wheelPxPerZoomLevel: 100,
    keyboardPanDelta: 110,
  });
  const color = {
    ...namedFlavor("light"),
    background: "#f4f3f0",
    earth: "#f8f7f5",
    industrial: "#eaebed",
    hospital: "#ffe9e6",
    school: "#efe9df",
    park_a: "#b2e4c2",
    park_b: "#aae2bb",
    wood_a: "#cae8d1",
    wood_b: "#c6e6cd",
    scrub_a: "#deefdf",
    scrub_b: "#d8efd9",
    water: "#9fd8f7",
    minor_casing: "#dcdedc",
    minor_a: "#ffffff",
    minor_b: "#fff",
    major_casing_late: "#d7d8d6",
    major_casing_early: "#dadcda",
    highway_casing_late: "#e5c78a",
    highway_casing_early: "#e8ca8a",
    highway: "#ffe6a6",
    bridges_highway: "#ffe6a6",
    bridges_highway_casing: "#e5c78a",
    bridges_major: "#ffffff",
    roads_label_major: "#656971",
    roads_label_minor: "#787d85",
    city_label: "#333e4e",
    city_label_halo: "#fff",
    subplace_label: "#75818c",
    subplace_label_halo: "#fff",
    buildings: "#e6e4df",
  };
  const labels = [
    ...labelRules(color, "en").filter((r) => r.dataLayer !== "roads"),
    ...streetLabels,
  ];
  const layer = leafletLayer({
    url: archive,
    paintRules: [
      ...paintRules(color).filter(
        (r) => !["roads", "boundaries"].includes(r.dataLayer),
      ),
      ...roads,
    ],
    labelRules: labels,
    backgroundColor: color.background,
    maxDataZoom: 13,
    ...{ levelDiff: 0 },
    devicePixelRatio: Math.max(1.5, window.devicePixelRatio),
    tileDelay: 0,
    noWrap: true,
    bounds: bounds(overviewBounds),
  }) as unknown as L.GridLayer & { labelers: Labelers };
  // At the archive's native detail, every visible 256px tile has its own
  // label index entry. If a visible tile is evicted, adjacent road labels
  // can keep invalidating each other. Cover the fractional zoom viewport,
  // both partial edges and Leaflet's two-tile buffer on each side.
  const resizeLabels = () => {
    const size = map.getSize();
    const across = (px: number) => Math.ceil((px * Math.SQRT2) / 256) + 6;
    const count = across(size.x) * across(size.y);
    const cache = layer.labelers;
    cache.maxLabeledTiles = count;
    for (const z of cache.labelers.values()) z.index.maxLabeledTiles = count;
  };
  resizeLabels();
  map.on("resize", resizeLabels);
  layer.addTo(map);
  return map;
}

export function moveTo(map: L.Map, target: Target) {
  map.stop();
  if ("center" in target)
    map.setView(latLng(target.center), target.zoom, { animate: false });
  else {
    const b = bounds(target.bounds);
    if (target.frame) {
      const size = map.getSize();
      const side = Math.min(32, size.x * 0.055);
      map.fitBounds(b, {
        animate: false,
        maxZoom: 15,
        paddingTopLeft: [side, Math.min(86, size.y * 0.24)],
        paddingBottomRight: [
          Math.min(size.x * 0.2, 73),
          Math.min(87, size.y * 0.23),
        ],
      });
      return;
    }
    if (
      target.phoneZoom &&
      map.getSize().x <= 520 &&
      map.getSize().y > map.getSize().x
    ) {
      // Keep adjacent districts in view above the preview strip on small phones.
      const adjustment = Math.min(0, Math.log2(map.getSize().y / 540));
      map.setView(b.getCenter(), target.phoneZoom + adjustment, {
        animate: false,
      });
      return;
    }
    map.fitBounds(b, {
      animate: false,
      maxZoom: target.maxZoom ?? 15,
      padding: [Math.min(32, map.getSize().x * 0.06), 34],
    });
  }
}
export function camera(map: L.Map): View {
  const b = map.getBounds(),
    c = map.getCenter();
  return {
    center: [c.lng, c.lat],
    zoom: map.getZoom(),
    bounds: [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()],
  };
}
