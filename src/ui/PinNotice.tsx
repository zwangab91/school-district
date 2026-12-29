import { useEffect, useMemo, useState, type ReactNode } from "react";
import { TriangleAlert } from "lucide-react";
import type { Parcel } from "../lib/parcels.ts";
import type { Modal, Detail } from "../lib/homes.ts";
import type { Compared } from "../lib/comparison.ts";
import { getRegions } from "../map/areas.ts";
import { checkPin, pinWarning, type PinReport } from "../map/pinCheck.ts";
import { conflict, checkedParcel, type Checks } from "./RecordCheck.tsx";

function key(p: Parcel) {
  return [p.id, p.area, ...p.point].join("/");
}

// Only selected parcels with recorded tax areas need the comparison.
// The geometry files are the same local files already used by the map.
// Never put positions in a request or write the results to the check ledger.
export function usePinReviews(
  detail: Detail | null,
  compared: Compared[] | undefined,
  popup: Modal | null,
  ledger: Checks["ledger"],
) {
  const parcels = useMemo(() => {
    const candidates: Parcel[] = [];
    if (detail) candidates.push(detail.parcel);
    for (const home of compared ?? []) candidates.push(home.detail.parcel);
    if (popup?.kind === "record" || popup?.kind === "residence")
      candidates.push(checkedParcel(ledger, popup.parcel));
    const unique = new Map<string, Parcel>();
    for (const p of candidates)
      if (p.area && p.assignments.length && !conflict(ledger, p))
        unique.set(key(p), p);
    return unique;
  }, [detail, compared, popup, ledger]);
  const [reports, setReports] = useState<Map<string, PinReport>>(
    () => new Map(),
  );
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let current = true;
    for (const [id, p] of parcels) {
      checkPin(p, getRegions).then((report) => {
        if (current)
          setReports((previous) => {
            const next = new Map(previous);
            for (const old of next.keys())
              if (!parcels.has(old)) next.delete(old);
            next.set(id, report);
            return next;
          });
      });
    }
    return () => {
      current = false;
    };
  }, [parcels, retry]);
  return {
    get(p: Parcel) {
      const id = key(p);
      return parcels.has(id) ? reports.get(id) : undefined;
    },
    retry() {
      setRetry((n) => n + 1);
    },
  };
}

export type PinReviews = ReturnType<typeof usePinReviews>;

export function PinNotice({
  parcel,
  reviews,
  label,
  children,
}: {
  parcel: Parcel;
  reviews: PinReviews;
  label?: string;
  children?: ReactNode;
}) {
  const report = reviews.get(parcel);
  const warning = pinWarning(report);
  const unavailable = report?.education.unavailable || report?.tax.unavailable;
  if (!warning && !unavailable) return null;
  return (
    <div className="pin-notice" aria-live="polite">
      <TriangleAlert size={17} />
      <div>
        <strong>
          {label && "Home " + label + " · "}
          {warning ? "Check the district boundary" : "Map check unavailable"}
        </strong>
        {warning && <p>{warning} Confirm the district with the county.</p>}
        {unavailable && (
          <p>
            Couldn’t check both outlines.{" "}
            <button className="text-link" onClick={reviews.retry}>
              Retry map check
            </button>
          </p>
        )}
        {children}
      </div>
    </div>
  );
}
