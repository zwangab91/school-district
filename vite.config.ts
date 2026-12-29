import { defineConfig, type Connect } from "vite";
import react from "@vitejs/plugin-react";
import { billHandler } from "./scripts/county-bill.ts";
import inventory from "./src/data/rentals.json" with { type: "json" };

// In the local app, load only the public images referenced by this snapshot.
// The browser can use the original CDN URLs on a static deployment.
// No user-supplied URLs, forwarding of request headers, or disk cache.
const photos = new Map(
  inventory.items.flatMap((h) =>
    h.photos.map(
      (url, i) => ["/listing-image/" + h.id + "/" + i, url] as const,
    ),
  ),
);
const origins = new Set([
  "resource.rentcafe.com",
  "images.cdn.appfolio.com",
  "media.equityapartments.com",
  "medialibrarycfo.entrata.com",
  "capi.myleasestar.com",
]);
const servePhoto: Connect.NextHandleFunction = async (req, res, next) => {
  if (!req.url || !req.url.startsWith("/listing-image/")) return next();
  const src = photos.get(req.url);
  if (
    req.method !== "GET" ||
    !src ||
    !src.startsWith("https://") ||
    !origins.has(new URL(src).hostname)
  ) {
    res.writeHead(404).end();
    return;
  }
  try {
    const response = await fetch(src, {
      redirect: "error",
      signal: AbortSignal.timeout(9500),
      headers: { Accept: "image/webp,image/jpeg,image/png" },
    });
    const contentType = response.headers.get("content-type")?.split(";")[0];
    if (
      !response.ok ||
      !contentType ||
      !["image/jpeg", "image/webp", "image/png", "image/avif"].includes(
        contentType,
      )
    ) {
      await response.body?.cancel();
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, {
      "Content-Type": contentType,
      "Cache-Control": "private, max-age=43200",
      "X-Content-Type-Options": "nosniff",
    });
    res.end(new Uint8Array(await response.arrayBuffer()));
  } catch {
    if (!res.headersSent) res.statusCode = 502;
    res.end();
  }
};

export default defineConfig({
  base: "./",
  plugins: [
    react(),
    {
      name: "county-bill",
      configureServer({ middlewares }) {
        middlewares.use(billHandler());
      },
      configurePreviewServer({ middlewares }) {
        middlewares.use(billHandler());
      },
    },
    {
      name: "property-media",
      configureServer({ middlewares }) {
        middlewares.use(servePhoto);
      },
      configurePreviewServer({ middlewares }) {
        middlewares.use(servePhoto);
      },
    },
  ],
  build: {
    target: "es2022",
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: "cartography",
              test: /node_modules\/(leaflet|protomaps-leaflet|pmtiles|@protomaps)/,
            },
            // A new rental snapshot should not invalidate the much larger
            // county and district tables in the browser cache.
            {
              name: "rentals",
              test: /src\/data\/(?:rentals|listing-parcels)\.json/,
            },
            {
              name: "records",
              test: /src\/data\/(?!rentals\.json|listing-parcels\.json)/,
            },
          ],
        },
      },
    },
  },
});
