import { useRef, useState } from "react";
import { CircleCheck, CircleAlert, RefreshCw } from "lucide-react";
import { compareRecords, type Outcome } from "../lib/verify.ts";
import type { Parcel } from "../lib/parcels.ts";

interface Check {
  pending?: boolean;
  outcome?: Outcome;
  checkedAt?: string;
  countyConflict?: boolean;
}
interface Ledger {
  parcels: Record<string, Check>;
  areas: Set<string>;
}

// Keep checks in memory. County conflicts affect only this APN. State
// conflicts suppress all parcels in the affected county/TRA for the session
// until a successful comparison. A network failure cannot restore a result.
export function useRecordChecks() {
  const [ledger, setLedger] = useState<Ledger>(() => ({
    parcels: {},
    areas: new Set(),
  }));
  const active = useRef(new Set<string>());
  async function check(p: Parcel) {
    if (active.current.has(p.id)) return;
    active.current.add(p.id);
    setLedger((previous) => ({
      ...previous,
      parcels: {
        ...previous.parcels,
        [p.id]: { ...previous.parcels[p.id], pending: true },
      },
    }));
    const outcome = await compareRecords(p);
    const checkedAt = new Date().toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
    });
    setLedger((previous) => {
      const areas = new Set(previous.areas);
      const key = p.county + ":" + p.area;
      if (outcome === "state") areas.add(key);
      if (outcome === "match") areas.delete(key);
      const countyConflict =
        outcome === "county" ||
        (outcome === "unavailable" && previous.parcels[p.id]?.countyConflict);
      return {
        parcels: {
          ...previous.parcels,
          [p.id]: { outcome, checkedAt, countyConflict },
        },
        areas,
      };
    });
    active.current.delete(p.id);
  }
  return { ledger, check };
}

export type Checks = ReturnType<typeof useRecordChecks>;
export function conflict(ledger: Ledger, p: Parcel) {
  if (ledger.parcels[p.id]?.countyConflict) return "county";
  if (ledger.areas.has(p.county + ":" + p.area)) return "state";
}

export function RecordCheck({
  parcel,
  checks,
}: {
  parcel: Parcel;
  checks: Checks;
}) {
  const row = checks.ledger.parcels[parcel.id];
  const problem = conflict(checks.ledger, parcel);
  const pending = row?.pending;
  const matched = !problem && row?.outcome === "match";
  const unavailable = row?.outcome === "unavailable";
  const warning = problem || unavailable;
  return (
    <div className={"record-check" + (warning ? " caution" : "")}>
      <div role="status">
        {problem ? (
          <p>
            <CircleAlert size={17} />
            <span>
              <strong>
                {problem === "county"
                  ? "Parcel record differs"
                  : "State district records differ"}
              </strong>
              We’ve hidden the districts. Check the parcel and tax area with the
              county.
            </span>
          </p>
        ) : matched ? (
          <p>
            <CircleCheck size={17} />
            <span>
              <strong>Tax records matched at {row.checkedAt}</strong>
              The agency records agree with this snapshot for the roll shown.
            </span>
          </p>
        ) : unavailable ? (
          <p>
            <CircleAlert size={17} />
            <span>
              <strong>Couldn’t reach all records</strong>
              Showing the saved snapshot. Try again or use the source links
              below.
            </span>
          </p>
        ) : parcel.county === "41" ? (
          <p>
            Check the county table on this device (about 13 MB). Only the tax
            rate area goes to the state.
          </p>
        ) : (
          <p>
            Send the parcel number to the county service and tax area to the
            state to compare records.
          </p>
        )}
        {unavailable && problem && <p>Recheck unavailable. Try again later.</p>}
      </div>
      <button
        className="outline"
        disabled={pending}
        onClick={() => checks.check(parcel)}
      >
        <RefreshCw size={15} className={pending ? "rotating" : ""} />
        {pending
          ? "Checking…"
          : row || problem
            ? "Check again"
            : "Check tax records"}
      </button>
    </div>
  );
}
