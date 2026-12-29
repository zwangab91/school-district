import {
  useEffect,
  useState,
  useRef,
  type ReactNode,
  type TouchEvent,
} from "react";
import {
  ArrowDownUp,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Check,
  Heart,
  GraduationCap,
  House,
  Info,
  SearchX,
  MapPin,
  ShieldCheck,
  Building2,
  Maximize2,
} from "lucide-react";
import {
  type District,
  type DistrictView,
  type Level,
  visibleAssignments,
  counties,
  districtGroup,
  span,
  districts,
} from "../lib/districts.ts";
import {
  money,
  count,
  rentalDate,
  snapshot,
  sorts,
  hasFilters,
  type SearchState,
  type Sort,
  type Home,
  type Detail,
  type Modal,
} from "../lib/homes.ts";
import { districtColor } from "../map/areas.ts";
import { conflict, type Checks } from "./RecordCheck.tsx";
import { education } from "../lib/sources.ts";
import { rolls } from "../lib/parcels.ts";
import { Link } from "./Records.tsx";
import type { PinReviews } from "./PinNotice.tsx";

export interface HomeActions {
  checks: Checks;
  pins: PinReviews;
  deferRentalPhotos: boolean;
  saved: string[];
  toggle: (id: string) => void;
  inspect: (d: Detail) => void;
  modal: (m: Modal) => void;
  onHover: (id: string) => void;
  hover: string;
}
export function Photo({
  home,
  index = 0,
  eager = false,
}: {
  home: Home;
  index?: number;
  eager?: boolean;
}) {
  const [failed, setFailed] = useState(0);
  const source = home.photos[index];
  const local = import.meta.env.DEV && failed === 0;
  if (!source || failed > 1 || (!import.meta.env.DEV && failed > 0))
    return (
      <div className="photo-unavailable">
        <House size={26} />
        <span>Photo unavailable</span>
      </div>
    );
  return (
    <img
      src={
        local
          ? import.meta.env.BASE_URL + "listing-image/" + home.id + "/" + index
          : source
      }
      alt={home.street + ", " + home.city + " · property photo " + (index + 1)}
      loading={eager ? "eager" : "lazy"}
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailed((n) => n + 1)}
    />
  );
}
export function SaveHeart({
  home,
  actions,
}: {
  home: Pick<Home, "id" | "street">;
  actions: HomeActions;
}) {
  const active = actions.saved.includes(home.id);
  return (
    <button
      className="save-heart icon-control"
      aria-label={(active ? "Unsave " : "Save ") + home.street}
      aria-pressed={active}
      onClick={() => actions.toggle(home.id)}
    >
      <Heart fill={active ? "currentColor" : "none"} />
    </button>
  );
}
export function usePhotoSwipe(step: (delta: number) => void) {
  const start = useRef<{ x: number; y: number } | null>(null);
  return {
    onTouchStart(e: TouchEvent) {
      const first = e.touches[0];
      start.current =
        e.touches.length === 1 ? { x: first.clientX, y: first.clientY } : null;
    },
    onTouchCancel() {
      start.current = null;
    },
    onTouchEnd(e: TouchEvent) {
      const first = start.current;
      start.current = null;
      if (!first || e.touches.length || !e.changedTouches.length) return;
      const end = e.changedTouches[0];
      const distance = end.clientX - first.x;
      if (
        Math.abs(distance) > Math.max(45, Math.abs(end.clientY - first.y) * 1.4)
      ) {
        step(distance > 0 ? -1 : 1);
      }
    },
  };
}
export function Carousel({
  home,
  actions,
  detail = false,
  eager = false,
}: {
  home: Home;
  actions: HomeActions;
  detail?: boolean;
  eager?: boolean;
}) {
  const [index, setIndex] = useState(0);
  const n = home.photos.length;
  const step = (delta: number) => setIndex((i) => (i + delta + n) % n);
  const swipe = usePhotoSwipe(step);
  return (
    <div className={"carousel" + (detail ? " detailed" : "")} {...swipe}>
      {detail || !actions.deferRentalPhotos ? (
        <Photo home={home} key={index} index={index} eager={detail || eager} />
      ) : (
        <div className="photo-unavailable" aria-hidden="true">
          <House size={26} />
        </div>
      )}
      {detail ? (
        <button
          className="view-gallery"
          aria-label={"Open photo gallery, " + (index + 1) + " / " + n}
          onClick={() => actions.modal({ kind: "gallery", home, index })}
        >
          <span>
            <Maximize2 size={14} />
            {index + 1} / {n}
          </span>
        </button>
      ) : (
        <>
          <button
            className="photo-open"
            tabIndex={-1}
            aria-label={"Open rental at " + home.street}
            onClick={() => actions.inspect({ home, parcel: home.parcel })}
          />
          <SaveHeart home={home} actions={actions} />
        </>
      )}
      {home.availableFrom && (
        <time className="rental-date" dateTime={home.availableFrom}>
          From {rentalDate(home.availableFrom)}
        </time>
      )}
      {n > 1 && (detail || !actions.deferRentalPhotos) && (
        <>
          <button
            className="photo-nav previous"
            aria-label="Previous photo"
            onClick={() => step(-1)}
          >
            <ChevronLeft />
          </button>
          <button
            className="photo-nav next"
            aria-label="Next photo"
            onClick={() => step(1)}
          >
            <ChevronRight />
          </button>
          <div className="photo-dots" aria-hidden>
            {Array.from({ length: Math.min(n, 5) }, (_, j) => (
              <i
                key={j}
                className={j === Math.min(4, index) ? "current" : ""}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
export function Price({ home: h }: { home: Home }) {
  return (
    <span className="price">
      {money(h.price)}
      {h.starting ? "+" : ""}
      <small> /mo</small>
    </span>
  );
}
export function Stats({ home: h }: { home: Home }) {
  return (
    <div className="stats">
      <span>
        {h.beds === 0 ? (
          "Studio"
        ) : (
          <>
            <b>{h.beds}</b> {h.beds === 1 ? "bed" : "beds"}
          </>
        )}
      </span>
      <span>
        <b>{h.baths}</b> {h.baths === 1 ? "bath" : "baths"}
      </span>
      <span>
        <b>{h.sqft.toLocaleString("en-US")}</b> sqft
      </span>
    </div>
  );
}
export function HomeCard({
  home: h,
  actions,
  eager,
  levels,
  priority,
}: {
  home: Home;
  actions: HomeActions;
  eager: boolean;
  levels: Level[];
  priority?: District;
}) {
  const rows = conflict(actions.checks.ledger, h.parcel)
    ? []
    : visibleAssignments(h.parcel.assignments, levels, priority);
  const first = rows[0]?.district;
  const caption =
    first?.name ??
    (h.parcel.county === "21"
      ? "County records"
      : h.parcel.county === "07" && !h.parcel.area
        ? "Check county bill"
        : levels.length
          ? "Check records"
          : "School tax records");
  const description = rows
    .map((r) => span(r.range) + " · " + r.district.name)
    .join(" / ");
  return (
    <article
      data-listing={h.id}
      className={"home-card" + (actions.hover === h.id ? " hovered" : "")}
      onMouseEnter={() => actions.onHover(h.id)}
      onMouseLeave={() => actions.onHover("")}
      onFocus={() => actions.onHover(h.id)}
      onBlur={() => actions.onHover("")}
    >
      <Carousel home={h} actions={actions} eager={eager} />
      <div className="card-copy">
        <button
          className="card-open"
          aria-label={
            "View " +
            h.street +
            ", " +
            h.city +
            ", " +
            money(h.price) +
            (h.starting ? "+" : "") +
            " /mo"
          }
          onClick={() => actions.inspect({ home: h, parcel: h.parcel })}
        >
          <Price home={h} />
        </button>
        <Stats home={h} />
        <div className="address" title={h.street + ", " + h.location}>
          {h.street}, {h.city}, CA
        </div>
        <button
          className="card-district"
          onClick={() => actions.modal({ kind: "record", parcel: h.parcel })}
          aria-label={
            caption +
            (rows.length > 1 ? " +" + (rows.length - 1) : "") +
            (h.parcel.county === "21"
              ? ", check property records for "
              : ", verify school tax districts for ") +
            h.street
          }
          aria-description={description || undefined}
          title={
            description
              ? "Tax records · " + description
              : h.parcel.county === "21"
                ? "Verify county records"
                : "Verify school tax records"
          }
          style={{ color: first ? districtColor(first).text : undefined }}
        >
          <GraduationCap size={17} />
          <span>{caption}</span>
          {rows.length > 1 && <small>+{rows.length - 1}</small>}
        </button>
      </div>
    </article>
  );
}

function SortMenu({ sort, choose }: { sort: Sort; choose: (s: Sort) => void }) {
  const [open, toggle] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    function outside(e: Event) {
      if (!ref.current?.contains(e.target as Node)) toggle(false);
    }
    function esc(e: KeyboardEvent) {
      if (e.key === "Escape") {
        toggle(false);
        ref.current?.querySelector<HTMLButtonElement>(".sort-toggle")?.focus();
      }
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);
  return (
    <div className="sort" ref={ref}>
      <button
        className="sort-toggle"
        aria-expanded={open}
        aria-label={"Sort by " + sort}
        onClick={() => toggle(!open)}
      >
        <ArrowDownUp size={15} />
        <span>{sort}</span>
        <ChevronDown size={15} />
      </button>
      {open && (
        <div className="sort-menu panel">
          {sorts.map((s) => (
            <button
              key={s}
              onClick={() => {
                choose(s);
                toggle(false);
                ref.current
                  ?.querySelector<HTMLButtonElement>(".sort-toggle")
                  ?.focus();
              }}
            >
              {s}
              {s === sort && <Check size={16} />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

interface ResultsProps {
  search: SearchState;
  homes: Home[];
  unconfirmed: number;
  onMapRentals: () => void;
  districtView?: DistrictView;
  actions: HomeActions;
  onSort: (s: Sort) => void;
  onReset: () => void;
  onShowAll: () => void;
  onShowDistricts: () => void;
  onAllLevels: () => void;
}
export function Empty({
  icon,
  title,
  message,
  children,
}: {
  icon: ReactNode;
  title: string;
  message: string;
  children: ReactNode;
}) {
  return (
    <div className="empty-state">
      <div>{icon}</div>
      <h2>{title}</h2>
      <p>{message}</p>
      {children}
    </div>
  );
}
export function Results({
  search,
  homes,
  unconfirmed,
  onMapRentals,
  districtView,
  actions,
  onSort,
  onReset,
  onShowAll,
  onShowDistricts,
  onAllLevels,
}: ResultsProps) {
  const { county } = search.area;
  const resource = county && !rolls[county] ? education[county] : undefined;
  const authority = county ? education[county] : undefined;
  const office = authority && (resource || authority.tool) && (
    <Link url={authority.tool?.url ?? authority.url}>
      {authority.tool?.label ?? authority.office}
    </Link>
  );
  if (search.mode === "districts") {
    const visible = (districtView?.districts ?? []).filter(
      (d) =>
        !search.filters.district ||
        d.cds === districts[search.filters.district]?.cds,
    );
    return (
      <div className="results district-list">
        <h1 tabIndex={-1}>School districts</h1>
        <p className="muted">
          {search.outlines === "tax"
            ? "School tax areas in view. "
            : "Education boundaries in view. "}
          {county === "07"
            ? "Search an address to check the county bill."
            : resource
              ? "Verify an address with the county."
              : "Search an address to check its parcel."}
        </p>
        {office && (
          <div className="area-help">
            {office}
            <button
              className="text-link"
              onClick={() => actions.modal({ kind: "area", county })}
            >
              Look up a tax rate area
            </button>
          </div>
        )}
        {(!districtView || districtView.pending) && (
          <p role="status">Loading district boundaries…</p>
        )}
        {districtView?.incomplete && (
          <p role="alert">Some boundaries are unavailable. Retry on the map.</p>
        )}
        {!visible.length &&
          districtView &&
          !districtView.pending &&
          !districtView.incomplete && (
            <Empty
              icon={<GraduationCap />}
              title={
                search.levels.length
                  ? "No nearby districts"
                  : "All grade levels hidden"
              }
              message={
                search.levels.length
                  ? "Move the map or clear the district filter."
                  : "Select grade levels on the map to see district boundaries."
              }
            >
              <button
                className="solid"
                onClick={search.levels.length ? onShowAll : onAllLevels}
              >
                {search.levels.length ? "Explore Bay Area" : "Show all levels"}
              </button>
            </Empty>
          )}
        {visible.map((d) => (
          <DistrictRow
            d={d}
            location={
              search.outlines === "education"
                ? districtGroup(d).countyNames
                : counties[d.county].name + " County"
            }
            hover={actions.hover}
            onHover={actions.onHover}
            onClick={() => actions.modal({ kind: "district", district: d })}
            key={d.code}
          />
        ))}
        {!office && (
          <button
            className="text-link"
            onClick={() => actions.modal({ kind: "area", county })}
          >
            Look up a tax rate area
            <ChevronRight size={16} />
          </button>
        )}
      </div>
    );
  }
  const filtered = hasFilters(search.filters);
  const byDistrict = !!search.filters.district;
  function noRentals() {
    if (unconfirmed)
      return {
        title: count(unconfirmed, "home") + " to check",
        message:
          "The district filter excludes homes with unconfirmed records. Remove it to check nearby rentals with the county.",
        action: "Remove district filter",
        run: onMapRentals,
      };
    if (filtered)
      return {
        title: byDistrict
          ? "No district matches in view"
          : "No matching rentals",
        message: byDistrict
          ? "No rentals in this view match the selected district in county and state tax records. Try moving the map or adjusting your filters."
          : "Try removing filters or moving the map.",
        action: "Clear filters",
        run: onReset,
      };
    return {
      title: "No rentals in this view",
      message:
        county === "07"
          ? "Search for a street address or parcel number to check its tax bill. You can also explore the school districts here."
          : resource
            ? "Explore the district outlines here. For a property, check the local authority or enter a county tax rate area."
            : "This snapshot covers selected rentals. You can still check a property by address or explore districts on the map.",
      action: "Explore school districts",
      run: onShowDistricts,
    };
  }
  const fallback = noRentals();
  // On phones the grid is initially hidden. The visible map preview
  // loads its own photo and lazy grid images follow when the list opens.
  const eagerCards = window.matchMedia("(max-width: 880px)").matches ? 0 : 4;
  const hasDistricts = homes.some(
    ({ parcel }) =>
      !conflict(actions.checks.ledger, parcel) &&
      visibleAssignments(parcel.assignments, search.levels).length > 0,
  );
  return (
    <div className="results">
      <div className="results-top">
        {actions.deferRentalPhotos && (
          <p role="status" className="muted">
            Opening property…
          </p>
        )}
        <h1 tabIndex={-1}>{search.area.title}</h1>
        <div className="results-info">
          <div aria-live="polite">
            <b>
              {byDistrict
                ? count(homes.length, "match", "matches")
                : count(homes.length, "home")}
            </b>
            <span className="as-of"> · {snapshot}</span>
          </div>
          {hasDistricts && (
            <button
              className="results-sources"
              onClick={() => actions.modal({ kind: "sources", county })}
            >
              Districts from tax records <Info size={14} />
            </button>
          )}
          {homes.length > 0 && <SortMenu sort={search.sort} choose={onSort} />}
        </div>
      </div>
      {homes.length ? (
        <div className="grid">
          {homes.map((h, i) => (
            <HomeCard
              key={h.id}
              home={h}
              actions={actions}
              eager={i < eagerCards}
              levels={search.levels}
              priority={districts[search.filters.district]}
            />
          ))}
        </div>
      ) : (
        <Empty
          icon={filtered ? <SearchX /> : <MapPin />}
          title={fallback.title}
          message={fallback.message}
        >
          <button className="solid" onClick={fallback.run}>
            {fallback.action}
          </button>
          {byDistrict && (
            <button
              className="text-link"
              onClick={() =>
                actions.modal({
                  kind: "district",
                  district: districts[search.filters.district],
                })
              }
            >
              View district sources
            </button>
          )}
          {!byDistrict && office}
          <button
            className="text-link"
            onClick={() => actions.modal({ kind: "area", county })}
          >
            Look up a tax rate area
          </button>
          {!filtered && (
            <button className="text-link" onClick={onShowAll}>
              View Bay Area rentals
            </button>
          )}
        </Empty>
      )}
      {homes.length > 0 && unconfirmed > 0 && (
        <div className="rental-coverage">
          <p>
            {count(unconfirmed, "other home")} in this view{" "}
            {unconfirmed === 1 ? "needs" : "need"} a district check.
          </p>
          <button className="text-link" onClick={onMapRentals}>
            Remove district filter
          </button>
        </div>
      )}
      <div className="results-note">
        <p>
          Rental snapshot from {snapshot}. Check prices, fees and availability
          with the property manager.
        </p>
        <button
          className="text-link"
          onClick={() => actions.modal({ kind: "sources", county })}
        >
          <ShieldCheck size={16} />
          District sources and coverage
        </button>
      </div>
    </div>
  );
}
function DistrictRow({
  d,
  location,
  onClick,
  hover,
  onHover,
}: {
  d: District;
  location: string;
  onClick: () => void;
  hover: string;
  onHover: (value: string) => void;
}) {
  const color = districtColor(d);
  const id = "district:" + d.cds;
  return (
    <button
      className={"district-option" + (hover === id ? " hovered" : "")}
      onClick={onClick}
      data-district={d.cds}
      onMouseEnter={() => onHover(id)}
      onMouseLeave={() => onHover("")}
      onFocus={() => onHover(id)}
      onBlur={() => onHover("")}
    >
      <span
        className="district-icon"
        style={{ background: color.light, color: color.text }}
      >
        {d.kind === "unified" ? (
          <Building2 size={20} />
        ) : (
          <GraduationCap size={22} />
        )}
      </span>
      <span>
        <strong>{d.name}</strong>
        <small>
          {location} · Grades {d.ranges.map(span).join(" / ")}
        </small>
      </span>
      <ChevronRight size={18} />
    </button>
  );
}
