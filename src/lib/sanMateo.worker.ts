import { countyRows } from "./sanMateo.ts";

// The county file expands to hundreds of MB. Decode and scan the DBF off
// the UI thread, discard other APNs, then end the worker after one check.
self.onmessage = async (event: MessageEvent<{ url: string; apn: string }>) => {
  try {
    const { url, apn } = event.data;
    const rows = await countyRows(url, new Set([apn]));
    self.postMessage(rows.get(apn) ?? []);
  } catch {
    self.postMessage(null);
  }
};
