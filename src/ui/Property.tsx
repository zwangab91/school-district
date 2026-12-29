import { type RefObject } from "react";
import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  ChevronRight,
  Link2,
  MapPinned,
  ShieldCheck,
} from "lucide-react";
import { counties, formatArea, year } from "../lib/districts.ts";
import { money, snapshot, type Detail } from "../lib/homes.ts";
import { rolls } from "../lib/parcels.ts";
import {
  countyPortal,
  officials,
  marinAddress,
  parcelRecord,
} from "../lib/sources.ts";
import {
  Carousel,
  Price,
  SaveHeart,
  Stats,
  type HomeActions,
} from "./Results.tsx";
import { Contacts, GradeRows, Link, MarinGuide } from "./Records.tsx";
import { conflict, RecordCheck } from "./RecordCheck.tsx";
import { PinNotice } from "./PinNotice.tsx";

interface Props {
  detail: Detail;
  actions: HomeActions;
  onBack: () => void;
  fromComparison: boolean;
  onCopy: () => void;
  onShowDistricts?: () => void;
  copied: boolean;
  heading: RefObject<HTMLHeadingElement | null>;
}
export function Property({
  detail,
  actions,
  onBack,
  fromComparison,
  onCopy,
  onShowDistricts,
  copied,
  heading,
}: Props) {
  const { parcel: p, home: h } = detail;
  const problem = conflict(actions.checks.ledger, p);
  const record = () => actions.modal({ kind: "record", parcel: p });
  return (
    <div className="scroll detail">
      <div className="detail-nav">
        <button onClick={onBack}>
          <ArrowLeft size={18} />
          {fromComparison ? "Back to comparison" : "Back to results"}
        </button>
        <div>
          <button onClick={onCopy} className="copy">
            {copied ? <Check size={17} /> : <Link2 size={17} />}
            {copied ? "Copied" : "Copy link"}
          </button>
          <SaveHeart home={h ?? p} actions={actions} />
        </div>
      </div>
      <div className="detail-wrap">
        {h && <Carousel home={h} actions={actions} detail />}
        <div className="detail-head">
          {h ? (
            <div>
              <Price home={h} />
              <Stats home={h} />
            </div>
          ) : (
            <div className="property-kind">
              <MapPinned size={17} />
              County property record
            </div>
          )}
          <h1 ref={heading} tabIndex={-1}>
            {h ? h.street : p.street}
            <span>
              , {p.city}, CA {h?.zip || p.zip}
            </span>
          </h1>
          {h && (
            <p className="home-type">
              {h.name ? h.name + " · " : ""}
              {h.type} for rent
              {h.term && " · " + h.term}
            </p>
          )}
        </div>
        <section className="district-summary">
          <div className="section-title">
            <h2>School districts</h2>
            <button className="text-link" onClick={record}>
              <ShieldCheck size={17} />
              Verify records
            </button>
          </div>
          {p.area && (
            <p
              className="summary-note"
              role={p.county === "07" ? "status" : undefined}
            >
              {counties[p.county].name} County · {rolls[p.county]?.year ?? year}{" "}
              {p.county === "07" ? "tax bill matched" : "tax records"}
            </p>
          )}
          {h?.unit && (
            <p className="summary-note">
              The county record covers {p.street} and doesn’t list unit {h.unit}{" "}
              separately.
            </p>
          )}
          {h && h.zip && !p.zip && (
            <p className="summary-note">
              The ZIP code comes from the listing. The county file omits it.
            </p>
          )}
          <PinNotice parcel={p} reviews={actions.pins} />
          {p.county === "21" ? (
            <MarinGuide
              parcel={p}
              problem={!!problem}
              manual={() => actions.modal({ kind: "area", county: "21" })}
            />
          ) : !p.area ? (
            <RecordCheck parcel={p} checks={actions.checks} />
          ) : problem ? (
            <p className="conflict-note">
              The agency records differ. Confirm this parcel with the county.
            </p>
          ) : (
            <GradeRows rows={p.assignments} />
          )}
          {p.area && (
            <button className="trail" onClick={record}>
              <span>APN {p.apn}</span>
              <ChevronRight size={15} />
              <span>TRA {formatArea(p.area)}</span>
            </button>
          )}
          <div className="confirm-line">
            <button
              className="text-link"
              onClick={() => actions.modal({ kind: "residence", parcel: p })}
            >
              Confirm district of residence <ChevronRight size={15} />
            </button>
          </div>
          {onShowDistricts && p.area && (
            <button
              className="phone-boundaries text-link"
              onClick={onShowDistricts}
            >
              <MapPinned size={17} />
              Show district boundaries on map
            </button>
          )}
        </section>
        {h ? (
          <div className="manager">
            <a
              href={h.url}
              target="_blank"
              rel="noreferrer"
              className="solid wide"
            >
              Check availability
              <ArrowUpRight size={17} />
            </a>
            <p>
              Rental snapshot from {snapshot}. Prices and availability can
              change. Check fees, terms and photos with the property manager.
            </p>
          </div>
        ) : (
          <section className="parcel-info">
            <h3>Parcel details</h3>
            <dl>
              <dt>County</dt>
              <dd>{counties[p.county].name}</dd>
              <dt>Parcel number (APN)</dt>
              <dd>{p.apn}</dd>
              <dt>Tax rate area</dt>
              <dd>{p.area ? formatArea(p.area) : "Unconfirmed"}</dd>
              {p.assessed > 0 && (
                <>
                  <dt>Assessed land and improvements</dt>
                  <dd>{money(p.assessed)}</dd>
                </>
              )}
            </dl>
            <div className="record-links">
              <Link url={countyPortal(p)}>County lookup</Link>
              {p.county === "21" && (
                <Link url={marinAddress(p.apn)}>Address record</Link>
              )}
              {p.county === "07" ? (
                <Link url={parcelRecord(p)}>Public bill with tax details</Link>
              ) : p.county === "41" ? (
                <Link url={officials.sanMateoFiles}>
                  Active Parcels download page
                </Link>
              ) : (
                <Link url={parcelRecord(p)}>Parcel record</Link>
              )}
            </div>
            {p.assessed > 0 && (
              <p className="fine-print">
                Assessed values are for taxation. They do not estimate the
                current sale price.
              </p>
            )}
          </section>
        )}
        {p.area && !problem && <Contacts parcel={p} />}
        <p className="fine-print">
          {p.area && !problem
            ? "Tax districts come from records for the parcel at " +
              p.street +
              ", " +
              p.city +
              ". "
            : "District lines on the map are for reference. "}
          {h?.unit ? "The county lists the building under one parcel. " : ""}The
          map pin indicates the parcel’s approximate location.{" "}
          <button
            className="text-link"
            onClick={() => actions.modal({ kind: "sources", county: p.county })}
          >
            Data sources
          </button>
        </p>
      </div>
    </div>
  );
}
