import { useRef, useState } from "react";
import { CircleCheck, CircleAlert, RefreshCw } from "lucide-react";
import {
  checkBill,
  checkMarinAddress,
  compareRecords,
  type Outcome,
} from "../lib/verify.ts";
import { assignments, year } from "../lib/districts.ts";
import type { Parcel } from "../lib/parcels.ts";

interface Check {
  pending?: boolean;
  outcome?: Outcome;
  checkedAt?: string;
  countyConflict?: boolean;
  billArea?: string;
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
    const bill = p.county === "07" ? await checkBill(p) : undefined;
    const outcome =
      p.county === "21"
        ? await checkMarinAddress(p)
        : (bill?.outcome ?? (await compareRecords(p)));
    const checkedAt = new Date().toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
    });
    setLedger((previous) => {
      const areas = new Set(previous.areas);
      const key = p.county + ":" + (bill?.area ?? p.area);
      if (outcome === "state") areas.add(key);
      if (outcome === "match") areas.delete(key);
      const countyConflict =
        outcome === "county" ||
        (outcome === "unavailable" && previous.parcels[p.id]?.countyConflict);
      return {
        parcels: {
          ...previous.parcels,
          [p.id]: { outcome, checkedAt, countyConflict, billArea: bill?.area },
        },
        areas,
      };
    });
    active.current.delete(p.id);
  }
  return { ledger, check };
}

export type Checks = ReturnType<typeof useRecordChecks>;
export function checkedParcel(ledger: Ledger, p: Parcel): Parcel {
  if (p.county !== "07") return p;
  const check = ledger.parcels[p.id];
  const area = check?.outcome === "match" ? (check.billArea ?? "") : "";
  if (p.area === area) return p;
  return { ...p, area, assignments: assignments(p.county, area) };
}
export function conflict(ledger: Ledger, p: Parcel) {
  if (ledger.parcels[p.id]?.countyConflict) return "county";
  const check = ledger.parcels[p.id];
  if (check?.outcome === "state" && p.county === "07") return "state";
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
  const bill = parcel.county === "07";
  const marin = parcel.county === "21";
  return (
    <div className={"record-check" + (warning ? " caution" : "")}>
      <div role="status">
        {problem ? (
          <p>
            <CircleAlert size={17} />
            <span>
              <strong>
                {problem === "county"
                  ? bill
                    ? "Couldn’t match the county bill"
                    : "Parcel record differs"
                  : "State district records differ"}
              </strong>
              {marin
                ? "Check the two county records below. The address or parcel identifier differs from this snapshot."
                : bill
                  ? "Check the address, APN, bill year and tax rate area with the county."
                  : "We’ve hidden the districts. Check the parcel and tax area with the county."}
            </span>
          </p>
        ) : matched ? (
          <p>
            <CircleCheck size={17} />
            <span>
              <strong>
                {marin ? "Address and parcel" : "Tax records"} matched at{" "}
                {row.checkedAt}
              </strong>
              {marin
                ? "Both Marin County files agree. The school district still needs confirmation."
                : bill
                  ? "The county bill and state records agree for " + year + "."
                  : "The agency records agree with this snapshot for the roll shown."}
            </span>
          </p>
        ) : unavailable ? (
          <p>
            <CircleAlert size={17} />
            <span>
              <strong>Couldn’t reach all records</strong>
              {bill
                ? "No district result. Try again or check the bill directly."
                : "Showing the saved snapshot. Try again or use the source links below."}
            </span>
          </p>
        ) : marin ? (
          <p>
            Send the APN to Marin County to check the primary address and parcel
            number. Neither file lists school districts.
          </p>
        ) : bill ? (
          <p>
            Check the {year} bill for this address. Only the parcel number goes
            to the county and the tax rate area to the state.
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
            : marin
              ? "Check address records"
              : bill
                ? "Check county bill"
                : "Check tax records"}
      </button>
    </div>
  );
}
