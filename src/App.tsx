import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, List, Map as MapIcon, X } from "lucide-react";
import { DistrictMap } from "./map/DistrictMap.tsx";
import { Header, type Navigation } from "./ui/Header.tsx";
import { FiltersBar } from "./ui/Filters.tsx";
import { Results, Photo, Price, type HomeActions } from "./ui/Results.tsx";
import { Property } from "./ui/Property.tsx";
import { Dialogs } from "./ui/Dialogs.tsx";
import { checkedParcel, conflict, useRecordChecks } from "./ui/RecordCheck.tsx";
import { usePinReviews } from "./ui/PinNotice.tsx";
import { pinWarning } from "./map/pinCheck.ts";
import {
  activeLevels,
  allLevels,
  visibleAssignments,
  districtGroup,
  districts,
  type District,
  type DistrictView,
  type Level,
} from "./lib/districts.ts";
import {
  homes,
  hasFilters,
  initialState,
  initialFilters,
  inside,
  matches,
  sorted,
  bayArea,
  districtArea,
  districtFrame,
  type Filters,
  type SearchArea,
  type Modal,
  type SearchState,
  type View,
  type Target,
} from "./lib/homes.ts";
import { readSavedIds, readSavedSearches, stored, store } from "./lib/saved.ts";
import {
  districtLink,
  openingSearch,
  propertyRequested,
} from "./lib/mapLink.ts";
import type { BoundarySource } from "./lib/geography.ts";
import {
  comparisonFrame,
  homesTarget,
  resolveSelection,
  selectionURL,
  type Selection,
  type Compared,
} from "./lib/comparison.ts";
import { Comparison, ComparisonBar } from "./ui/Comparison.tsx";
import "./styles/layout.css";
import "./styles/compare.css";
import "./styles/records.css";
import "./styles/mobile.css";

const empty: never[] = [];

export function App() {
  const checks = useRecordChecks();
  const [search, setSearch] = useState(() =>
    openingSearch(new URLSearchParams(location.search)),
  );
  const [view, setView] = useState<View>();
  const [districtView, setDistrictView] = useState<DistrictView>();
  const [target, setTarget] = useState<Target>(search.area.target);
  const [selection, setSelection] = useState<Selection | null>(null);
  // The results pane stays mounted for keyboard focus and scroll restoration.
  // On a direct property link, it hasn't been visited yet. Don't load any
  // of its third-party images until the visitor actually opens the results.
  const [deferRentalPhotos, setDeferRentalPhotos] = useState(() =>
    propertyRequested(new URLSearchParams(location.search)),
  );
  const pair = Array.isArray(selection) ? selection : null;
  const detail = useMemo(() => {
    if (!selection || Array.isArray(selection)) return null;
    const parcel = checkedParcel(checks.ledger, selection.parcel);
    return parcel === selection.parcel ? selection : { ...selection, parcel };
  }, [selection, checks.ledger]);
  const compared = useMemo(
    () =>
      pair?.map((d, i): Compared => {
        const parcel = checkedParcel(checks.ledger, d.parcel);
        return {
          label: i ? "B" : "A",
          detail: { ...d, parcel },
          street: d.home?.street ?? d.parcel.street,
          withheld: !!conflict(checks.ledger, parcel),
        };
      }),
    [pair, checks.ledger],
  );
  const pairTarget = useMemo(
    () => (pair ? homesTarget(pair) : undefined),
    [pair],
  );
  const [popup, setPopup] = useState<Modal | null>(null);
  const pins = usePinReviews(detail, compared, popup, checks.ledger);
  const [expanded, setExpanded] = useState(false);
  const [overview, setOverview] = useState(false);
  const toggleOverview = useCallback(
    (active: boolean) => {
      setOverview(active);
      // After an individual close-up, "Both homes" must still frame both pins.
      if (pairTarget && !active) setTarget({ ...pairTarget });
    },
    [pairTarget],
  );
  const [list, setList] = useState(false);
  const [hover, setHover] = useState("");
  const [saved, setSaved] = useState(() => readSavedIds(stored("homes")));
  const [searches, setSearches] = useState(() =>
    readSavedSearches(stored("searches")),
  );
  const routeRevision = useRef(0);
  useEffect(() => {
    function refresh(event: StorageEvent) {
      if (event.key === null || event.key === "nestline.homes")
        setSaved(readSavedIds(stored("homes")));
      if (event.key === null || event.key === "nestline.searches")
        setSearches(readSavedSearches(stored("searches")));
    }
    window.addEventListener("storage", refresh);
    return () => window.removeEventListener("storage", refresh);
  }, []);
  const [toast, setToast] = useState("");
  const returnTo = useRef<{
    camera: Target;
    list: boolean;
    focus?: HTMLElement;
  }>({
    camera: search.area.target,
    list: false,
  });
  const scroller = useRef<HTMLDivElement>(null);
  const noticeTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const detailsHeading = useRef<HTMLHeadingElement>(null);
  const [copied, setCopied] = useState(false);
  const { area, levels, mode, filters, outlines } = search;
  useEffect(() => {
    if (selection) return;
    const url = districtLink(window.location.href, search);
    if (url.href !== window.location.href)
      history.replaceState(history.state, "", url);
  }, [search, selection]);
  const disputed = !!detail && !!conflict(checks.ledger, detail.parcel);
  const frame = useMemo(
    () =>
      compared
        ? comparisonFrame(compared, levels, outlines)
        : detail && !disputed
          ? districtFrame(detail.parcel, levels, outlines)
          : undefined,
    [detail, compared, disputed, levels, outlines],
  );

  const notify = useCallback((message: string) => {
    setToast(message);
    clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => setToast(""), 3000);
  }, []);
  useEffect(() => () => clearTimeout(noticeTimer.current), []);

  function resetUI() {
    routeRevision.current++;
    setDeferRentalPhotos(false);
    setOverview(false);
    setExpanded(false);
    setList(false);
    setSelection(null);
    setPopup(null);
    setHover("");
    returnTo.current = { camera: area.target, list: false };
    if (selection || window.location.search)
      history.replaceState(null, "", selectionURL(window.location.href, null));
    scroller.current?.scrollTo(0, 0);
  }
  function start(s: SearchState, camera?: Target) {
    resetUI();
    setSearch(s);
    setTarget({ ...(camera ?? s.area.target) });
  }
  function goArea(a: SearchArea) {
    start({ ...search, area: a, filters: { ...filters, district: "" } });
  }
  function changeMap(bands: Level[], source: BoundarySource) {
    const district = districts[filters.district];
    const nextArea = district ? districtArea(district, source, bands) : area;
    setSearch({ ...search, area: nextArea, levels: bands, outlines: source });
    if (!district || !bands.length) return;
    if (!selection) setTarget(nextArea.target);
    else if (view?.fitted) returnTo.current.camera = nextArea.target;
  }
  function changeOutlines(next: BoundarySource) {
    if (next === outlines) return;
    changeMap(levels, next);
    setDistrictView(undefined);
    setCopied(false);
    if (selection)
      history.replaceState(
        history.state,
        "",
        selectionURL(window.location.href, selection, next),
      );
  }
  function goDistrict(d: District) {
    const bands = activeLevels(d.ranges, levels).length ? levels : allLevels;
    start({
      ...search,
      area: districtArea(d, outlines, bands),
      filters: { ...filters, district: d.code },
      levels: bands,
    });
  }
  function changeLevels(next: Level[]) {
    changeMap(next, outlines);
    // Keep the property close-up until the user enables another district.
    // Property fits come exclusively from the parcel's reviewed rows.
    if (detail && !disputed && !overview) {
      const count = (bands: Level[]) =>
        new Set(
          visibleAssignments(detail.parcel.assignments, bands).map(
            (r) => r.district.cds,
          ),
        ).size;
      if (count(next) > Math.max(1, count(levels))) setOverview(true);
    }
  }
  function clear() {
    if (filters.district) filterCurrentArea(initialFilters, true);
    else start({ ...search, filters: initialFilters }, view);
  }
  function inspect(d: Selection) {
    routeRevision.current++;
    setOverview(false);
    if (!selection) {
      const focus = document.activeElement;
      returnTo.current = {
        camera: view?.fitted ? area.target : (view ?? area.target),
        list,
        focus:
          focus instanceof HTMLElement && focus.matches(":focus-visible")
            ? focus
            : undefined,
      };
    }
    setSelection(d);
    setExpanded(false);
    setHover("");
    setList(true);
    setPopup(null);
    setCopied(false);
    setTarget(
      Array.isArray(d)
        ? homesTarget(d)
        : {
            center: d.parcel.point,
            zoom: Math.min(15.8, Math.max(14.1, view?.zoom ?? 14.1)),
          },
    );
    const fromComparison = !!pair && !Array.isArray(d);
    const replace = selection && !fromComparison;
    history[replace ? "replaceState" : "pushState"](
      {
        fromSearch: !replace || !!history.state?.fromSearch,
        fromComparison:
          fromComparison ||
          (!Array.isArray(d) && !!history.state?.fromComparison),
      },
      "",
      selectionURL(window.location.href, d, outlines),
    );
  }
  function centerOn(home: Compared) {
    setOverview(false);
    setList(false);
    setTarget({ center: home.detail.parcel.point, zoom: 14.5 });
  }
  function closeDetail() {
    setDeferRentalPhotos(false);
    setExpanded(false);
    setOverview(false);
    setSelection(null);
    setTarget({ ...returnTo.current.camera });
    setHover("");
    setList(returnTo.current.list);
    const focus = returnTo.current.focus;
    if (focus)
      requestAnimationFrame(() => {
        if (focus.isConnected) focus.focus({ preventScroll: true });
        else {
          const pin = focus.dataset.home;
          const replacement =
            pin &&
            document.querySelector<HTMLElement>(
              ".price-pin[data-home='" + CSS.escape(pin) + "']",
            );
          (
            replacement ||
            document.querySelector<HTMLElement>(
              ".side h1, .mobile-preview .solid",
            )
          )?.focus({ preventScroll: true });
        }
      });
  }

  useEffect(() => {
    async function route() {
      const ticket = ++routeRevision.current;
      setPopup(null);
      const params = new URLSearchParams(window.location.search);
      const requested = propertyRequested(params);
      let d: Selection | undefined;
      try {
        d = await resolveSelection(params);
      } catch {
        if (ticket === routeRevision.current) {
          closeDetail();
          notify("Could not load this parcel. Please try again.");
        }
        return;
      }
      if (ticket !== routeRevision.current) return;
      if (d) {
        setSearch((s) => ({
          ...s,
          outlines: params.get("map") === "tax" ? "tax" : "education",
        }));
        setOverview(false);
        setSelection(d);
        setTarget(
          Array.isArray(d)
            ? homesTarget(d)
            : { center: d.parcel.point, zoom: 14.5 },
        );
        setExpanded(false);
        setHover("");
        setList(true);
        setCopied(false);
      } else {
        if (requested)
          notify(
            params.has("compare")
              ? "Both homes must be in this snapshot."
              : "This property is outside the current snapshot.",
          );
        closeDetail();
      }
    }
    void route();
    window.addEventListener("popstate", route);
    return () => {
      routeRevision.current++;
      window.removeEventListener("popstate", route);
    };
  }, [notify]);
  useEffect(() => {
    document.title = pair
      ? "Compare homes · Nestline"
      : detail
        ? detail.parcel.street + " · Nestline"
        : "Nestline · Bay Area rentals and school districts";
    if (selection) detailsHeading.current?.focus({ preventScroll: true });
  }, [selection]);

  function back() {
    if (history.state?.fromSearch) history.back();
    else {
      history.replaceState(null, "", selectionURL(window.location.href, null));
      closeDetail();
    }
  }
  useEffect(() => {
    function escape(e: KeyboardEvent) {
      if (
        e.key !== "Escape" ||
        e.defaultPrevented ||
        popup ||
        document.querySelector(".filter-menu,.sort-menu,.search-panel")
      )
        return;
      if (expanded) setExpanded(false);
      else if (selection) back();
    }
    document.addEventListener("keydown", escape);
    return () => document.removeEventListener("keydown", escape);
  });
  async function copy() {
    try {
      await navigator.clipboard.writeText(
        selectionURL(window.location.href, selection, outlines).href,
      );
      setCopied(true);
      notify(pair ? "Comparison link copied" : "Property link copied");
    } catch {
      notify("Copy the link from your address bar.");
    }
  }
  function toggle(id: string) {
    const prev = saved.includes(id);
    const next = prev ? saved.filter((key) => key !== id) : [id, ...saved];
    setSaved(next);
    const ok = store("homes", next);
    notify(
      ok
        ? prev
          ? "Removed from saved homes"
          : "Home saved"
        : prev
          ? "Removed for this session only"
          : "Saved for this session only",
    );
  }
  function saveSearch(name: string) {
    const next = [
      {
        ...search,
        name,
        id: Date.now().toString(36),
        // Save a responsive district fit, or the exact camera after a pan.
        camera: selection || view?.fitted ? undefined : view,
      },
      ...searches,
    ];
    setSearches(next);
    notify(
      store("searches", next) ? "Search saved" : "Saved for this session only",
    );
    setPopup(null);
  }
  function removeSearch(id: string) {
    const next = searches.filter((s) => s.id !== id);
    setSearches(next);
    notify(
      store("searches", next)
        ? "Search removed"
        : "Removed for this session only",
    );
  }
  const onView = useCallback(
    (v: View) => {
      // Preserve the results and their scroll position while inspecting a home.
      if (selection) return;
      setView(v);
      setHover("");
    },
    [selection],
  );
  // A county bill check is session-only. It must update result cards,
  // highlight, filters and counts without mutating the rental snapshot.
  const checkedHomes = useMemo(
    () =>
      homes.map((h) => {
        const parcel = checkedParcel(checks.ledger, h.parcel);
        return parcel === h.parcel ? h : { ...h, parcel };
      }),
    [checks.ledger],
  );
  const counts = useMemo(() => {
    const byAgency = new Map<string, number>();
    const other = { ...filters, district: "" };
    for (const h of checkedHomes) {
      if (
        (mode === "rent" && !matches(h, other)) ||
        conflict(checks.ledger, h.parcel)
      )
        continue;
      for (const { district } of h.parcel.assignments) {
        byAgency.set(district.cds, (byAgency.get(district.cds) ?? 0) + 1);
      }
    }
    return byAgency;
  }, [checkedHomes, checks.ledger, filters, mode]);
  const filtered = useMemo(
    () =>
      mode === "rent"
        ? checkedHomes.filter(
            (h) =>
              matches(h, filters) &&
              (!filters.district || !conflict(checks.ledger, h.parcel)),
          )
        : empty,
    [checkedHomes, filters, mode, checks.ledger],
  );
  // Leaflet reports its initial bounds during layout, before first paint.
  // Mounting every Bay Area card in the meantime would create hundreds of
  // photo elements and queue requests for homes outside the opening view.
  const visible = useMemo(
    () =>
      view
        ? sorted(
            filtered.filter((h) => inside(h.point, view.bounds)),
            search.sort,
          )
        : empty,
    [view, filtered, search.sort],
  );
  // Count only missing records in this window and the relevant counties.
  // Do not intersect a property with a school outline to infer membership.
  const unconfirmed = useMemo(() => {
    const d = districts[filters.district];
    if (!view || !d || mode !== "rent") return 0;
    const counties = districtGroup(d).records.map((r) => r.county);
    const other = { ...filters, district: "" };
    return checkedHomes.filter(
      (h) =>
        counties.includes(h.parcel.county) &&
        inside(h.point, view.bounds) &&
        matches(h, other) &&
        (!h.parcel.assignments.length || conflict(checks.ledger, h.parcel)),
    ).length;
  }, [view, checkedHomes, checks.ledger, filters, mode]);
  function filterCurrentArea(next: Filters, focusResults = false) {
    const camera = selection ? returnTo.current.camera : (view ?? area.target);
    const nextSearch = {
      ...search,
      filters: next,
      area: {
        label: "Map area",
        title: "Rentals in map area",
        target: camera,
        county: area.county,
      },
    };
    if (selection) return start(nextSearch, camera);
    setHover("");
    setSearch(nextSearch);
    scroller.current?.scrollTo(0, 0);
    if (focusResults)
      requestAnimationFrame(() =>
        scroller.current?.querySelector("h1")?.focus({ preventScroll: true }),
      );
  }
  const actions: HomeActions = {
    checks,
    pins,
    deferRentalPhotos,
    saved,
    toggle,
    inspect,
    modal: setPopup,
    onHover: setHover,
    hover,
  };
  const hoverDistricts = useMemo(() => {
    if (!hover || selection || popup) return empty;
    const home = visible.find((h) => h.id === hover);
    if (!home || conflict(checks.ledger, home.parcel)) return empty;
    return visibleAssignments(home.parcel.assignments, levels).map(
      ({ district }) => district.cds,
    );
  }, [hover, selection, popup, visible, checks.ledger, levels]);
  function showAll() {
    start({ ...initialState, mode, outlines, area: bayArea });
  }
  function showDistricts() {
    setSearch({
      ...search,
      mode: "districts",
      levels: levels.length ? levels : allLevels,
    });
    setList(true);
    scroller.current?.scrollTo(0, 0);
  }
  const first = visible[0];
  const emptyMap =
    !selection && mode === "rent" && !first && !hasFilters(filters);
  const moved =
    view &&
    !filters.district &&
    !inside(
      "center" in area.target
        ? area.target.center
        : [
            (area.target.bounds[0] + area.target.bounds[2]) / 2,
            (area.target.bounds[1] + area.target.bounds[3]) / 2,
          ],
      view.bounds,
    );
  const displayName = pair
    ? "Compare homes"
    : detail
      ? detail.parcel.street + ", " + detail.parcel.city
      : moved
        ? "Map area"
        : area.label;
  const current = moved
    ? {
        ...search,
        area: {
          ...area,
          county: undefined,
          label: "Map area",
          title: "Rentals in map area",
        },
      }
    : search;
  const suggestedCounty = pair
    ? pair[0].parcel.county
    : (detail?.parcel.county ?? current.area.county);
  const go: Navigation = {
    area: goArea,
    inspect,
    district: goDistrict,
    modal: (m) =>
      setPopup(
        (m.kind === "area" || m.kind === "sources") && !m.county
          ? { ...m, county: suggestedCounty }
          : m,
      ),
  };
  return (
    <div className={"app" + (detail ? " inspecting" : "")}>
      <button
        className="skip-map"
        onClick={() => {
          setExpanded(false);
          if (window.matchMedia("(max-width: 880px)").matches) setList(true);
          requestAnimationFrame(() =>
            document.querySelector<HTMLElement>(".side h1")?.focus(),
          );
        }}
      >
        {pair
          ? "Skip to comparison"
          : detail
            ? "Skip to property details"
            : "Skip to results"}
      </button>
      <Header
        name={displayName}
        go={go}
        count={saved.length}
        reset={() => start(initialState)}
      />
      {pair ? (
        <ComparisonBar
          back={back}
          copy={copy}
          copied={copied}
          list={list}
          flip={() => setList(!list)}
          swap={
            saved.length >= 2
              ? () => setPopup({ kind: "saved", picking: true })
              : undefined
          }
        />
      ) : (
        <FiltersBar
          search={search}
          counts={counts}
          onSave={() => setPopup({ kind: "save" })}
          mapButton={
            list && (
              <button className="view-switch" onClick={() => setList(false)}>
                <MapIcon size={17} />
                Map
              </button>
            )
          }
          onChange={(f) => {
            if (!f.district && filters.district) filterCurrentArea(f);
            else {
              if (detail)
                start({ ...search, filters: f }, returnTo.current.camera);
              else {
                setSearch({ ...search, filters: f });
                scroller.current?.scrollTo(0, 0);
              }
            }
          }}
          onMode={(m) => {
            const next = { ...search, mode: m };
            if (detail) start(next, returnTo.current.camera);
            else {
              setSearch(next);
              scroller.current?.scrollTo(0, 0);
            }
          }}
          onDistrict={goDistrict}
          onArea={() => setPopup({ kind: "area", county: suggestedCounty })}
        />
      )}
      <main
        className={
          "workspace" +
          (expanded ? " expanded" : "") +
          (list ? " list-view" : "")
        }
      >
        <DistrictMap
          source={outlines}
          onSource={changeOutlines}
          list={list}
          overview={!!frame && overview}
          onOverview={frame ? toggleOverview : undefined}
          onDistrictView={
            mode === "districts" && !selection ? setDistrictView : undefined
          }
          target={overview && frame ? frame : target}
          fallback={pairTarget ?? area.target}
          onView={onView}
          homes={selection ? empty : filtered}
          levels={levels}
          onLevels={changeLevels}
          detail={detail}
          comparison={compared}
          pins={pins}
          onCenter={centerOn}
          hideDistrictFocus={disputed}
          district={districts[filters.district]}
          onHome={(h) => inspect({ home: h, parcel: h.parcel })}
          hover={hover}
          hoverDistricts={hoverDistricts}
          saved={saved}
          onHover={setHover}
          expanded={expanded}
          onExpand={() => setExpanded(!expanded)}
          onDistrict={(district) => setPopup({ kind: "district", district })}
          onKey={() => setPopup({ kind: "key" })}
        />
        <section
          className="side"
          aria-label={
            pair
              ? "Compare homes"
              : detail
                ? "Property details"
                : "Search results"
          }
        >
          <div className="scroll" ref={scroller} hidden={!!selection}>
            {view && (
              <Results
                search={current}
                homes={visible}
                unconfirmed={unconfirmed}
                onMapRentals={() =>
                  filterCurrentArea({ ...filters, district: "" }, true)
                }
                districtView={districtView}
                actions={actions}
                onReset={clear}
                onShowAll={showAll}
                onShowDistricts={showDistricts}
                onAllLevels={() => changeLevels(allLevels)}
                onSort={(sort) => setSearch({ ...search, sort })}
              />
            )}
          </div>
          {compared && (
            <Comparison
              key={compared
                .map((item) => item.detail.home?.id ?? item.detail.parcel.id)
                .join(" ")}
              items={compared}
              actions={actions}
              heading={detailsHeading}
              center={centerOn}
            />
          )}
          {detail && (
            <Property
              key={detail.home?.id ?? detail.parcel.id}
              detail={detail}
              onShowDistricts={
                disputed
                  ? undefined
                  : () => {
                      if (!frame) changeLevels(allLevels);
                      setOverview(true);
                      setList(false);
                    }
              }
              onBack={back}
              fromComparison={!!history.state?.fromComparison}
              actions={actions}
              onCopy={copy}
              copied={copied}
              heading={detailsHeading}
            />
          )}
        </section>
        {!list && (
          <div className="mobile-preview">
            {compared ? (
              <div className="pair-caption">
                {compared.map((item) => (
                  <button key={item.label} onClick={() => centerOn(item)}>
                    <b>{item.label}</b>
                    <span>{item.street}</span>
                  </button>
                ))}
              </div>
            ) : detail ? (
              <button className="preview-card" onClick={() => setList(true)}>
                {detail.home && <Photo home={detail.home} />}
                <span>
                  <strong>{detail.parcel.street}</strong>
                  <small>
                    {pinWarning(pins.get(detail.parcel))
                      ? "Check district boundary"
                      : "View property details"}
                  </small>
                </span>
              </button>
            ) : deferRentalPhotos ? (
              <span>Opening property…</span>
            ) : !view ? (
              <span>Loading map…</span>
            ) : mode === "rent" && first ? (
              <button
                className="preview-card"
                onClick={() => inspect({ home: first, parcel: first.parcel })}
              >
                <Photo home={first} />
                <span>
                  <Price home={first} />
                  <small>
                    {first.street}, {first.city}
                  </small>
                </span>
              </button>
            ) : unconfirmed ? (
              <span>
                No district matches
                <small>
                  {unconfirmed} {unconfirmed === 1 ? "home" : "homes"} to check
                </small>
              </span>
            ) : (
              <span>
                {mode === "districts"
                  ? "School districts"
                  : filters.district
                    ? "No district matches"
                    : "No rentals here"}
              </span>
            )}
            <button
              className="solid"
              onClick={emptyMap ? showDistricts : () => setList(true)}
            >
              <List size={17} />
              {pair
                ? "Compare"
                : detail
                  ? "Details"
                  : unconfirmed && !first
                    ? "Review"
                    : mode === "rent" && !emptyMap
                      ? "List (" + visible.length + ")"
                      : "Districts"}
            </button>
          </div>
        )}
      </main>
      {popup && (
        <Dialogs
          source={outlines}
          onSource={changeOutlines}
          modal={popup}
          close={() => setPopup(null)}
          actions={actions}
          onCompare={inspect}
          searches={searches}
          saveSearch={saveSearch}
          onRestore={(s) => start({ ...s }, s.camera)}
          name={detail ? area.label : current.area.label}
          onRemove={removeSearch}
          onDistrict={goDistrict}
          levels={levels}
          onAllLevels={() => changeLevels(allLevels)}
        />
      )}
      {toast && (
        <div className="toast" role="status">
          <Check size={17} />
          {toast}
          <button aria-label="Dismiss" onClick={() => setToast("")}>
            <X size={16} />
          </button>
        </div>
      )}
    </div>
  );
}
