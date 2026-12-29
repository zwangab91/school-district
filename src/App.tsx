import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, List, Map as MapIcon, X } from "lucide-react";
import { DistrictMap } from "./map/DistrictMap.tsx";
import { Header, type Navigation } from "./ui/Header.tsx";
import { FiltersBar } from "./ui/Filters.tsx";
import { Results, Photo, Price, type HomeActions } from "./ui/Results.tsx";
import { Property } from "./ui/Property.tsx";
import { Dialogs } from "./ui/Dialogs.tsx";
import { conflict, useRecordChecks } from "./ui/RecordCheck.tsx";
import {
  activeLevels,
  allLevels,
  districts,
  type District,
  type DistrictView,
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
  type SearchArea,
  type Detail,
  type Modal,
  type SearchState,
  type View,
  type Target,
} from "./lib/homes.ts";
import {
  readSavedIds,
  readSavedSearches,
  resolveDetail,
  stored,
  store,
} from "./lib/saved.ts";
import "./styles/layout.css";
import "./styles/records.css";
import "./styles/mobile.css";

function locationURL(detail: Detail | null) {
  const url = new URL(window.location.href);
  url.search = "";
  if (detail?.home) url.searchParams.set("home", detail.home.id);
  else if (detail) {
    url.searchParams.set("county", detail.parcel.county);
    url.searchParams.set("apn", detail.parcel.apn);
  }
  return url;
}
const empty: never[] = [];

export function App() {
  const checks = useRecordChecks();
  const [search, setSearch] = useState<SearchState>(initialState);
  const [view, setView] = useState<View>();
  const [districtView, setDistrictView] = useState<DistrictView>();
  const [target, setTarget] = useState<Target>(initialState.area.target);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [popup, setPopup] = useState<Modal | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [overview, setOverview] = useState(false);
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
    camera: initialState.area.target,
    list: false,
  });
  const scroller = useRef<HTMLDivElement>(null);
  const noticeTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const detailsHeading = useRef<HTMLHeadingElement>(null);
  const [copied, setCopied] = useState(false);
  const { area, levels, mode, filters } = search;
  const disputed = !!detail && !!conflict(checks.ledger, detail.parcel);
  const frame = useMemo(
    () =>
      detail && !disputed ? districtFrame(detail.parcel, levels) : undefined,
    [detail, disputed, levels],
  );

  const notify = useCallback((message: string) => {
    setToast(message);
    clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => setToast(""), 3000);
  }, []);
  useEffect(() => () => clearTimeout(noticeTimer.current), []);

  function resetUI() {
    routeRevision.current++;
    setOverview(false);
    setExpanded(false);
    setList(false);
    setDetail(null);
    setPopup(null);
    setHover("");
    returnTo.current = { camera: area.target, list: false };
    if (detail || window.location.search)
      history.replaceState(null, "", locationURL(null));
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
  function goDistrict(d: District) {
    start({
      ...search,
      area: districtArea(d),
      filters: { ...filters, district: d.code },
      levels: activeLevels(d.ranges, levels).length ? levels : allLevels,
    });
  }
  function clear() {
    start(
      {
        ...search,
        filters: initialFilters,
        area: filters.district ? bayArea : area,
      },
      filters.district ? undefined : view,
    );
  }
  function inspect(d: Detail) {
    routeRevision.current++;
    setOverview(false);
    if (!detail) {
      const focus = document.activeElement;
      returnTo.current = {
        camera: view ?? area.target,
        list,
        focus:
          focus instanceof HTMLElement && focus.matches(":focus-visible")
            ? focus
            : undefined,
      };
    }
    setDetail(d);
    setExpanded(false);
    setHover("");
    setList(true);
    setPopup(null);
    setCopied(false);
    setTarget({
      center: d.parcel.point,
      zoom: Math.min(15.8, Math.max(14.1, view?.zoom ?? 14.1)),
    });
    history[detail ? "replaceState" : "pushState"](
      { fromSearch: true },
      "",
      locationURL(d),
    );
  }
  function closeDetail() {
    setOverview(false);
    setDetail(null);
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
      const county = params.get("county"),
        apn = params.get("apn"),
        home = params.get("home");
      const single = ["home", "county", "apn"].every(
        (k) => params.getAll(k).length <= 1,
      );
      const requested = home !== null || apn !== null || county !== null;
      let d: Detail | undefined;
      try {
        if (
          single &&
          home &&
          county === null &&
          apn === null &&
          !home.includes(":")
        )
          d = await resolveDetail(home);
        else if (
          single &&
          county &&
          apn &&
          !county.includes(":") &&
          home === null
        )
          d = await resolveDetail(county + ":" + apn);
      } catch {
        if (ticket === routeRevision.current) {
          closeDetail();
          notify("Could not load this parcel. Please try again.");
        }
        return;
      }
      if (ticket !== routeRevision.current) return;
      if (d) {
        setOverview(false);
        setDetail(d);
        setTarget({ center: d.parcel.point, zoom: 14.5 });
        setList(true);
        setCopied(false);
      } else {
        if (requested) notify("This property is outside the current snapshot.");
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
    document.title = detail
      ? detail.parcel.street + " · Nestline"
      : "Nestline · Bay Area rentals and school districts";
    if (detail) detailsHeading.current?.focus({ preventScroll: true });
  }, [detail]);

  function back() {
    if (history.state?.fromSearch) history.back();
    else {
      history.replaceState(null, "", locationURL(null));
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
      else if (detail) back();
    }
    document.addEventListener("keydown", escape);
    return () => document.removeEventListener("keydown", escape);
  });
  async function copy() {
    try {
      await navigator.clipboard.writeText(locationURL(detail).href);
      setCopied(true);
      notify("Property link copied");
    } catch {
      notify("Copy the property link from your address bar.");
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
        camera: detail ? undefined : view,
      },
      ...searches,
    ];
    setSearches(next);
    notify(
      store("searches", next)
        ? "Search saved"
        : "Saved for this session only",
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
      if (detail) return;
      setView(v);
      setHover("");
    },
    [detail],
  );
  const counts = useMemo(() => {
    const byAgency = new Map<string, number>();
    const other = { ...filters, district: "" };
    for (const h of homes) {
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
  }, [checks.ledger, filters, mode]);
  const filtered = useMemo(
    () =>
      mode === "rent"
        ? homes.filter(
            (h) =>
              matches(h, filters) &&
              (!filters.district || !conflict(checks.ledger, h.parcel)),
          )
        : empty,
    [filters, mode, checks.ledger],
  );
  const visible = useMemo(
    () =>
      sorted(
        view ? filtered.filter((h) => inside(h.point, view.bounds)) : filtered,
        search.sort,
      ),
    [view, filtered, search.sort],
  );
  const actions: HomeActions = {
    checks,
    saved,
    toggle,
    inspect,
    modal: setPopup,
    onHover: setHover,
    hover,
  };
  function showAll() {
    start({ ...initialState, mode, area: bayArea });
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
  const emptyMap = !detail && mode === "rent" && !first && !hasFilters(filters);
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
  const displayName = detail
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
  const suggestedCounty = detail?.parcel.county ?? current.area.county;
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
        {detail ? "Skip to property details" : "Skip to results"}
      </button>
      <Header
        name={displayName}
        go={go}
        count={saved.length}
        reset={() => start(initialState)}
      />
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
          if (!f.district && filters.district)
            start({ ...search, area: bayArea, filters: f });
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
      <main
        className={
          "workspace" +
          (expanded ? " expanded" : "") +
          (list ? " list-view" : "")
        }
      >
        <DistrictMap
          list={list}
          overview={!!frame && overview}
          onOverview={frame ? setOverview : undefined}
          onDistrictView={
            mode === "districts" && !detail ? setDistrictView : undefined
          }
          target={overview && frame ? frame : target}
          fallback={area.target}
          onView={onView}
          homes={detail ? empty : filtered}
          levels={levels}
          onLevels={(levels) => setSearch({ ...search, levels })}
          detail={detail}
          hideDistrictFocus={disputed}
          district={districts[filters.district]}
          onHome={(h) => inspect({ home: h, parcel: h.parcel })}
          hover={hover}
          saved={saved}
          onHover={setHover}
          expanded={expanded}
          onExpand={() => setExpanded(!expanded)}
          onDistrict={(district) => setPopup({ kind: "district", district })}
          onKey={() => setPopup({ kind: "key" })}
        />
        <section
          className="side"
          aria-label={detail ? "Property details" : "Search results"}
        >
          <div className="scroll" ref={scroller} hidden={!!detail}>
            <Results
              search={current}
              homes={visible}
              districtView={districtView}
              actions={actions}
              onReset={clear}
              onShowAll={showAll}
              onShowDistricts={showDistricts}
              onAllLevels={() => setSearch({ ...search, levels: allLevels })}
              onSort={(sort) => setSearch({ ...search, sort })}
            />
          </div>
          {detail && (
            <Property
              key={detail.home?.id ?? detail.parcel.id}
              detail={detail}
              onShowDistricts={
                disputed
                  ? undefined
                  : () => {
                      if (!frame) setSearch({ ...search, levels: allLevels });
                      setOverview(true);
                      setList(false);
                    }
              }
              onBack={back}
              actions={actions}
              onCopy={copy}
              copied={copied}
              heading={detailsHeading}
            />
          )}
        </section>
        {!list && (
          <div className="mobile-preview">
            {detail ? (
              <button className="preview-card" onClick={() => setList(true)}>
                {detail.home && <Photo home={detail.home} />}
                <span>
                  <strong>{detail.parcel.street}</strong>
                  <small>View property details</small>
                </span>
              </button>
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
            ) : (
              <span>
                {mode === "rent" ? "No rentals here" : "School districts"}
              </span>
            )}
            <button
              className="solid"
              onClick={emptyMap ? showDistricts : () => setList(true)}
            >
              <List size={17} />
              {detail
                ? "Details"
                : mode === "rent" && !emptyMap
                  ? "List (" + visible.length + ")"
                  : "Districts"}
            </button>
          </div>
        )}
      </main>
      {popup && (
        <Dialogs
          modal={popup}
          close={() => setPopup(null)}
          actions={actions}
          searches={searches}
          saveSearch={saveSearch}
          onRestore={(s) => start({ ...s }, s.camera)}
          name={detail ? area.label : current.area.label}
          onRemove={removeSearch}
          onDistrict={goDistrict}
          levels={levels}
          onAllLevels={() => setSearch({ ...search, levels: allLevels })}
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
