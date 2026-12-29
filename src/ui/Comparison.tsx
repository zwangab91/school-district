import type { RefObject } from "react";
import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  Columns2,
  GraduationCap,
  Link2,
  LocateFixed,
  Map as MapIcon,
  MapPinned,
  ShieldCheck,
  Shuffle,
} from "lucide-react";
import { bandComparison, type Compared } from "../lib/comparison.ts";
import { counties, levels, span, formatArea, year } from "../lib/districts.ts";
import { directoryRecord, education } from "../lib/sources.ts";
import { rolls } from "../lib/parcels.ts";
import { snapshot } from "../lib/homes.ts";
import { districtColor } from "../map/areas.ts";
import { Photo, Price, type HomeActions } from "./Results.tsx";
import { Link } from "./Records.tsx";
import { PinNotice } from "./PinNotice.tsx";

export function ComparisonBar({
  back,
  copy,
  copied,
  swap,
  list,
  flip,
}: {
  back: () => void;
  copy: () => void;
  copied: boolean;
  swap?: () => void;
  list: boolean;
  flip: () => void;
}) {
  return (
    <div className="compare-bar">
      <button onClick={back}>
        <ArrowLeft size={17} />
        Back<span> to results</span>
      </button>
      <div>
        {swap && (
          <button aria-label="Change homes" onClick={swap}>
            <Shuffle size={17} />
            <span>Change homes</span>
          </button>
        )}
        <button
          aria-label={
            copied ? "Copied comparison link" : "Copy link to comparison"
          }
          onClick={copy}
        >
          {copied ? <Check size={17} /> : <Link2 size={17} />}
          <span>{copied ? "Copied" : "Copy link"}</span>
        </button>
        <button className="outline pair-toggle" onClick={flip}>
          {list ? <MapIcon size={16} /> : <Columns2 size={16} />}
          {list ? "Map" : "Compare"}
        </button>
      </div>
    </div>
  );
}

const outcomes = {
  same: "Same",
  different: "Different",
  overlap: "Partly shared",
  incomplete: "Check records",
};

export function Comparison({
  items,
  actions,
  heading,
  center,
}: {
  items: Compared[];
  actions: HomeActions;
  heading: RefObject<HTMLHeadingElement | null>;
  center: (home: Compared) => void;
}) {
  const oneParcel = items[0].detail.parcel.id === items[1].detail.parcel.id;
  return (
    <div className="scroll comparison">
      <h1 ref={heading} tabIndex={-1}>
        Compare homes
      </h1>
      <p className="pair-subtitle">
        {oneParcel
          ? "These homes share one county parcel."
          : "School tax districts by grade"}
      </p>
      <div className="pair-grid pair-homes">
        {items.map((item) => {
          const { label, detail, street } = item;
          const { home, parcel } = detail;
          const key = "home:" + label;
          return (
            <div
              key={label}
              className={actions.hover === key ? "highlight" : ""}
              onMouseEnter={() => actions.onHover(key)}
              onMouseLeave={() => actions.onHover("")}
              onFocus={() => actions.onHover(key)}
              onBlur={() => actions.onHover("")}
            >
              <button
                className="pair-open"
                onClick={() => actions.inspect(detail)}
              >
                <span className="sr">View home </span>
                <span className="pair-photo">
                  {home ? <Photo home={home} /> : <MapPinned size={34} />}
                  <b>{label}</b>
                </span>
                {home ? (
                  <Price home={home} />
                ) : (
                  <span className="parcel-label">County parcel</span>
                )}
                <strong>{street}</strong>
                <small>
                  {parcel.city}, CA {home?.zip || parcel.zip}
                </small>
              </button>
              <button
                className="text-link"
                aria-label={"Show on map, " + street}
                onClick={() => center(item)}
              >
                <LocateFixed size={14} />
                Show on map
              </button>
            </div>
          );
        })}
      </div>
      {items.slice(0, oneParcel ? 1 : 2).map(({ detail, label }) => (
        <PinNotice
          key={label}
          parcel={detail.parcel}
          reviews={actions.pins}
          label={oneParcel ? undefined : label}
        />
      ))}
      {levels.map((level) => {
        const { cells, outcome } = bandComparison(items, level.id);
        return (
          <section className="pair-level" key={level.id}>
            <div className="section-title">
              <h2>
                {level.name} <span>· {level.grades}</span>
              </h2>
              <span className={"result-type " + outcome}>
                {outcome === "same" && <Check size={14} />}
                {outcomes[outcome]}
              </span>
            </div>
            <div className="pair-grid">
              {cells.map((cell, i) => (
                <div className="pair-value" key={i}>
                  <span className="sr">Home {items[i].label}</span>
                  {!cell.length && <small>Records differ</small>}
                  {cell.map(({ range, district: d }) => {
                    const prefix =
                      span(range) !== level.grades ? span(range) + " · " : "";
                    if (!d)
                      return (
                        <small key={range[0]}>{prefix}No confirmed entry</small>
                      );
                    const key = "district:" + d.cds;
                    return (
                      <a
                        key={range[0]}
                        target="_blank"
                        rel="noreferrer"
                        className="pair-district"
                        style={{ color: districtColor(d).text }}
                        href={directoryRecord(d)}
                        title={d.name + " · California School Directory"}
                        onMouseEnter={() => actions.onHover(key)}
                        onMouseLeave={() => actions.onHover("")}
                        onFocus={() => actions.onHover(key)}
                        onBlur={() => actions.onHover("")}
                      >
                        <GraduationCap size={17} />
                        <span>
                          {prefix}
                          {d.name}
                          {"\u00a0"}
                          <ArrowUpRight size={13} />
                        </span>
                      </a>
                    );
                  })}
                </div>
              ))}
            </div>
          </section>
        );
      })}
      <section className="pair-evidence">
        <h2>Official records</h2>
        <div className="pair-grid">
          {items.map(({ detail: { parcel: p }, label, street }) => (
            <div key={label}>
              <b>
                {label} · {counties[p.county].name} County
              </b>
              <span>APN {p.apn}</span>
              <span>
                {p.area
                  ? "TRA " +
                    formatArea(p.area) +
                    " · " +
                    (rolls[p.county]?.year ?? year)
                  : "Check the county bill"}
              </span>
              <button
                className="outline"
                aria-label={"Verify " + label + ", " + street}
                onClick={() => actions.modal({ kind: "record", parcel: p })}
              >
                <ShieldCheck size={16} />
                Verify {label}
              </button>
            </div>
          ))}
        </div>
        <p>
          Confirm the district of residence with the county education office.
          Tax areas can differ from legal boundaries.
        </p>
        <div className="record-links">
          {[...new Set(items.map((i) => i.detail.parcel.county))].map((c) => (
            <Link key={c} url={education[c].url}>
              {education[c].office}
            </Link>
          ))}
        </div>
        {items.some((i) => i.detail.home) && (
          <p>
            Rental snapshot from {snapshot}. Open a rental to check pricing,
            fees and availability with the manager.
          </p>
        )}
      </section>
    </div>
  );
}
