import {
  useEffect,
  useLayoutEffect,
  useState,
  useRef,
  useMemo,
  Fragment,
  type CSSProperties,
} from "react";
import { createPortal } from "react-dom";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import {
  Check,
  Expand,
  Minimize,
  GraduationCap,
  Layers3,
  Plus,
  Minus,
  LocateFixed,
  Scan,
  House,
  Heart,
  MapPin,
  X,
  ChevronRight,
} from "lucide-react";
import { openMap, moveTo, camera, latLng, bounds } from "./base.ts";
import {
  drawings,
  districtColor,
  getRegions,
  layerGrades,
  neededFiles,
  overlappingLayers,
  styleFor,
  type Region,
} from "./areas.ts";
import {
  outlineEdges,
  positionLabels,
  positionPins,
  pinLabel,
  comparisonPins,
} from "./layout.ts";
import type { Compared } from "../lib/comparison.ts";
import {
  educationMap,
  matchesAreaOutline,
  type BoundarySource,
} from "../lib/geography.ts";
import { BoundaryChoice } from "../ui/BoundaryChoice.tsx";
import type { PinReviews } from "../ui/PinNotice.tsx";
import { pinWarning } from "./pinCheck.ts";
import type { Box } from "./packing.ts";
import {
  activeLevels,
  visibleAssignments,
  levels,
  span,
  type Assignment,
  type District,
  type DistrictView,
  type Level,
} from "../lib/districts.ts";
import {
  extentOf,
  type Detail,
  type Home,
  type View,
  type Target,
} from "../lib/homes.ts";

interface MapProps {
  source: BoundarySource;
  onSource: (source: BoundarySource) => void;
  list: boolean;
  overview: boolean;
  onOverview?: (active: boolean) => void;
  onDistrictView?: (view: DistrictView) => void;
  target: Target;
  fallback: Target;
  homes: Home[];
  levels: Level[];
  detail: Detail | null;
  comparison?: Compared[];
  pins?: PinReviews;
  reference?: Assignment[];
  onCenter?: (item: Compared) => void;
  hideDistrictFocus: boolean;
  district?: District;
  hover: string;
  hoverDistricts: string[];
  saved: string[];
  expanded: boolean;
  onExpand?: () => void;
  onLevels: (value: Level[]) => void;
  onView?: (value: View) => void;
  onHome?: (value: Home) => void;
  onDistrict: (district: District) => void;
  onHover: (id: string) => void;
  onKey?: () => void;
}

export function DistrictMap(props: MapProps) {
  const container = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<L.Map | null>(null);
  const [view, setView] = useState<View>();
  const fitting = useRef(false);
  const fitted = view?.fitted;
  const [regions, setRegions] = useState<Record<string, Region[]>>({});
  const [errors, setErrors] = useState<string[]>([]);
  const [attempt, setAttempt] = useState(0);
  const [cluster, setCluster] = useState<Home[]>([]);
  const [occluded, setOccluded] = useState<Box[]>([]);
  const paths = useRef(
    new Map<Region["feature"], { line: L.GeoJSON; casing?: L.GeoJSON }>(),
  );
  const change = useRef(props.onView);
  const start = useRef(props.target);
  const applied = useRef(props.target);
  const wasOverview = useRef(props.overview);
  change.current = props.onView;
  const { detail, comparison, source } = props;
  const detailWarning = detail && pinWarning(props.pins?.get(detail.parcel));
  function position(m: L.Map, target: Target) {
    // Non-animated moves finish synchronously. Subsequent navigation by
    // the visitor releases the fit until another explicit map action.
    fitting.current = "bounds" in target && !!target.frame;
    moveTo(m, target);
    fitting.current = false;
  }
  // Controls change size with fonts, grade selections and available width.
  // Keep a precise exclusion for each button group instead of reserving a
  // full strip across the map.
  useLayoutEffect(() => {
    const node = container.current!.parentElement!;
    const controls = Array.from(
      node.querySelectorAll<HTMLElement>(
        ":scope > .float:not(.cluster), :scope > .map-zoom, :scope > .attribution",
      ),
    );
    const preview = node.parentElement?.querySelector<HTMLElement>(
      ".mobile-preview .solid",
    );
    if (preview) controls.push(preview);
    const measure = () => {
      const rect = node.getBoundingClientRect();
      const areas: Box[] = [];
      for (const el of controls) {
        const r = el.getBoundingClientRect();
        if (r.width && r.height && r.top < rect.bottom)
          areas.push({
            left: r.left - rect.left,
            top: r.top - rect.top,
            right: r.right - rect.left,
            bottom: r.bottom - rect.top,
          });
      }
      setOccluded((prev) =>
        JSON.stringify(prev) === JSON.stringify(areas) ? prev : areas,
      );
    };
    const observer = new ResizeObserver(measure);
    controls.forEach((el) => observer.observe(el));
    observer.observe(node);
    measure();
    return () => observer.disconnect();
  }, [
    detail,
    comparison,
    props.expanded,
    props.list,
    props.overview,
    props.onOverview,
    errors,
    props.levels,
  ]);
  useLayoutEffect(() => {
    const node = container.current!;
    const m = openMap(node);
    const pane = m.createPane("nestline");
    pane.style.zIndex = "560";
    L.DomEvent.disableClickPropagation(pane);
    const update = () => {
      const state = { ...camera(m), fitted: fitting.current };
      setView(state);
      change.current?.(state);
      setCluster([]);
    };
    m.on("moveend", update);
    m.on("click", () => setCluster([]));
    position(m, start.current);
    applied.current = start.current;
    setMap(m);
    const cache = paths.current;
    return () => {
      m.off();
      m.remove();
      cache.clear();
    };
  }, []);
  useLayoutEffect(() => {
    if (!map) return;
    const node = map.getContainer();
    const observer = new ResizeObserver(() => {
      const size = map.getSize();
      if (
        !node.clientWidth ||
        (size.x === node.clientWidth && size.y === node.clientHeight)
      )
        return;
      map.invalidateSize({ pan: true, animate: false });
      if (fitted && (props.district || props.overview))
        position(map, props.overview ? props.target : props.fallback);
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [
    map,
    fitted,
    props.district,
    props.overview,
    props.target,
    props.fallback,
  ]);
  useLayoutEffect(() => {
    const compareInPlace = props.overview && wasOverview.current;
    wasOverview.current = props.overview;
    if (map && props.target !== applied.current) {
      applied.current = props.target;
      // Keep a stable frame while comparing grades or map editions. Avoid
      // rebuilding the street tiles for an outline already fully visible.
      if (
        compareInPlace &&
        "bounds" in props.target &&
        map.getBounds().pad(-0.05).contains(bounds(props.target.bounds))
      )
        return;
      position(map, props.target);
    }
  }, [map, props.target, props.overview]);

  const needed = useMemo(
    () => (view ? neededFiles(source, view.bounds) : []),
    [view, source],
  );
  useEffect(() => {
    if (!props.levels.length) return;
    let mounted = true;
    for (const code of needed) {
      if (regions[code]) continue;
      getRegions(code)
        .then((items) => {
          if (mounted) setRegions((old) => ({ ...old, [code]: items }));
        })
        .catch(() => {
          if (mounted) setErrors((prev) => [...new Set([...prev, code])]);
        });
    }
    return () => {
      mounted = false;
    };
  }, [needed, props.levels, attempt, regions]);
  const referenceRows = useMemo(
    () => props.reference && visibleAssignments(props.reference, props.levels),
    [props.reference, props.levels],
  );
  const visible = useMemo(
    () =>
      view
        ? drawings(
            needed
              .flatMap((c) => regions[c] || [])
              .filter(
                (r) => !referenceRows || matchesAreaOutline(r, referenceRows),
              ),
            props.levels,
            view.bounds,
          )
        : [],
    [view, needed, regions, props.levels, referenceRows],
  );
  const { onDistrictView } = props;
  useEffect(() => {
    if (!onDistrictView || !view) return;
    const rows = new Map(visible.map((r) => [r.district.code, r.district]));
    const missing = props.levels.length
      ? needed.filter((c) => !regions[c])
      : [];
    onDistrictView({
      districts: [...rows.values()].sort((a, b) =>
        a.name.localeCompare(b.name),
      ),
      pending: missing.some((c) => !errors.includes(c)),
      incomplete: missing.some((c) => errors.includes(c)),
    });
  }, [visible, view, props.levels, needed, regions, errors, onDistrictView]);
  const assignments = useMemo(
    () =>
      comparison
        ? comparison.flatMap((item) =>
            item.withheld ? [] : item.detail.parcel.assignments,
          )
        : props.hideDistrictFocus
          ? []
          : (detail?.parcel.assignments ?? props.reference ?? []),
    [detail, comparison, props.hideDistrictFocus, props.reference],
  );
  const focus = useMemo(() => {
    if (referenceRows || detail || comparison) {
      const rows =
        referenceRows ?? visibleAssignments(assignments, props.levels);
      return [...new Set(rows.map((a) => a.district.cds))];
    }
    return props.district &&
      activeLevels(props.district.ranges, props.levels).length
      ? [props.district.cds]
      : [];
  }, [
    detail,
    comparison,
    assignments,
    props.district,
    props.levels,
    referenceRows,
  ]);

  const companions = useMemo(
    () =>
      props.district && focus.length && !detail && !comparison && !referenceRows
        ? overlappingLayers(source, props.district.cds, visible)
        : [],
    [props.district, focus, detail, comparison, referenceRows, source, visible],
  );
  const emphasis = useMemo(() => {
    if (props.hoverDistricts.length) return props.hoverDistricts;
    if (props.hover.startsWith("district:") && !detail) {
      const id = props.hover.slice(9);
      // Keep a mixed-grade search legible even when a source menu closes
      // over a neighboring district or the pointer crosses its label.
      if (!companions.length) return [id];
      return [...new Set([...focus, ...companions, id])];
    }
    const active = comparison?.find(
      (item) => props.hover === "home:" + item.label,
    );
    if (active && !active.withheld)
      return active.detail.parcel.assignments
        .filter((a) => activeLevels([a.range], props.levels).length)
        .map((a) => a.district.cds);
    return [...focus, ...companions];
  }, [
    props.hover,
    props.hoverDistricts,
    detail,
    comparison,
    props.levels,
    focus,
    companions,
  ]);
  useLayoutEffect(() => {
    if (!map || !view) return;
    const cache = paths.current;
    const present = new Set(visible.map((r) => r.feature));
    for (const [f, path] of cache) {
      if (!present.has(f)) {
        path.line.remove();
        path.casing?.remove();
        cache.delete(f);
      }
    }
    // Within each group drawings are solid first, dashed second. A dimmed
    // neighbor must never paint over a highlighted shared border.
    const priority = (r: Region) => Number(emphasis.includes(r.district.cds));
    for (const region of [...visible].sort(
      (a, b) => priority(a) - priority(b),
    )) {
      const add = () =>
        L.geoJSON(region.feature, { interactive: false }).addTo(map);
      let path = cache.get(region.feature);
      if (!path) {
        path = { line: add() };
        cache.set(region.feature, path);
      }
      const { line, casing } = styleFor(region, emphasis, view.zoom);
      if (casing) {
        path.casing ??= add();
        path.casing.setStyle(casing).bringToFront();
      } else if (path.casing) {
        path.casing.remove();
        delete path.casing;
      }
      path.line.setStyle(line);
      if (region.dashed || emphasis.includes(region.district.cds))
        path.line.bringToFront();
    }
  }, [visible, map, view, emphasis]);

  const layout = useMemo(() => {
    if (!map || !view) return;
    const blocked: Box[] = [...occluded];
    const location = detail
      ? map.latLngToLayerPoint(latLng(detail.parcel.point))
      : null;
    if (location) {
      const { x, y } = map.layerPointToContainerPoint(location);
      blocked.push({
        left: x - 25,
        top: y - 52,
        right: x + 25,
        bottom: y + 10,
      });
    }
    const selected = [...focus, ...companions];
    const framing = fitted && (companions.length > 0 || props.overview);
    const labelRegions = framing
      ? visible.filter(({ district }) => selected.includes(district.cds))
      : visible;
    const edges =
      framing && selected.length >= 2 && selected.length <= 3
        ? outlineEdges(map, labelRegions)
        : [];
    const pins = positionPins(
      map,
      props.homes.filter((h) => h.parcel.id !== detail?.parcel.id),
      blocked,
      edges,
    );
    const letters = comparisonPins(map, comparison ?? [], blocked);
    const labelGrades: Record<string, string> = {};
    for (const { district, range } of assignments) {
      const previous = labelGrades[district.cds];
      labelGrades[district.cds] =
        previous !== undefined && previous !== span(range) ? "" : span(range);
    }
    if (companions.length) {
      for (const { district } of visible) {
        if (focus.includes(district.cds) || companions.includes(district.cds))
          labelGrades[district.cds] = layerGrades(district, props.levels) ?? "";
      }
    }
    const labels = positionLabels(
      map,
      labelRegions,
      blocked,
      focus,
      props.overview || !!comparison,
      !!onDistrictView,
      labelGrades,
      companions,
      edges,
    );
    return { pins, labels, location, letters };
  }, [
    map,
    view,
    visible,
    fitted,
    props.homes,
    detail,
    comparison,
    assignments,
    focus,
    companions,
    props.levels,
    occluded,
    props.hideDistrictFocus,
    props.overview,
    onDistrictView,
  ]);

  function openPin(items: Home[]) {
    if (items.length === 1) {
      props.onHome?.(items[0]);
      return;
    }
    const bounds = extentOf(items.map((h) => h.point));
    if (
      bounds[2] - bounds[0] + bounds[3] - bounds[1] < 0.0002 ||
      (view?.zoom ?? 0) >= 17
    ) {
      setCluster(items);
    } else if (map) moveTo(map, { bounds, maxZoom: 17 });
  }
  const recenter = () => {
    if (!map) return;
    if (props.overview && props.onOverview) {
      props.onOverview(false);
      return;
    }
    if (detail) moveTo(map, { center: detail.parcel.point, zoom: 15.5 });
    else position(map, props.fallback);
  };

  return (
    <section className="map" aria-label="Interactive school district map">
      {props.reference ? (
        <h3 className="sr map-title">Districts in this tax area</h3>
      ) : (
        <h1 className="sr map-title">
          {detail
            ? detail.parcel.street
            : "Bay Area rentals and school districts"}
        </h1>
      )}
      <div
        ref={container}
        className="map-canvas"
        aria-label={
          props.reference
            ? "School districts in this tax area"
            : "Bay Area property map"
        }
      />
      {map &&
        layout &&
        createPortal(
          <>
            {layout.labels.map(
              ({ x, y, r, lines, width, grades, anchor, paired }) => (
                <Fragment key={r.district.code}>
                  {anchor && (
                    <span
                      className="pin-leader"
                      aria-hidden="true"
                      style={{
                        background: districtColor(r.district).text,
                        left: anchor.x,
                        top: anchor.y,
                        width: Math.hypot(x - anchor.x, y - anchor.y),
                        transform:
                          "rotate(" +
                          Math.atan2(y - anchor.y, x - anchor.x) +
                          "rad)",
                      }}
                    />
                  )}
                  <button
                    data-district={r.district.cds}
                    aria-description={
                      paired
                        ? (r.dashed ? "Dashed" : "Solid") +
                          " boundary. Open district records and sources."
                        : undefined
                    }
                    title={
                      paired
                        ? undefined
                        : r.district.name +
                          " · district records and boundary sources"
                    }
                    className={
                      "map-label" +
                      (props.overview || comparison ? " overview" : "") +
                      (paired ? " paired" : "") +
                      (anchor ? " callout" : "") +
                      (r.dashed ? " upper" : "") +
                      (emphasis.length && !emphasis.includes(r.district.cds)
                        ? " dim"
                        : "")
                    }
                    style={{
                      left: x,
                      top: y,
                      width,
                      color: districtColor(r.district).text,
                    }}
                    onMouseEnter={() =>
                      props.onHover("district:" + r.district.cds)
                    }
                    onMouseLeave={() => props.onHover("")}
                    onFocus={() => props.onHover("district:" + r.district.cds)}
                    onBlur={() => props.onHover("")}
                    onClick={() => props.onDistrict(r.district)}
                  >
                    <GraduationCap size={17} strokeWidth={2.5} />
                    <span>
                      {lines.map((line) => (
                        <span key={line}>{line}</span>
                      ))}
                      {grades && <small>{grades}</small>}
                    </span>
                  </button>
                </Fragment>
              ),
            )}
            {layout.pins.map(({ items, x, y, offset, below, leader, tip }) => {
              const first = items[0];
              const active = items.some((h) => h.id === props.hover);
              const liked = items.some((h) => props.saved.includes(h.id));
              const single = items.length === 1;
              const label = single ? pinLabel(first) : items.length + " homes";
              return (
                <Fragment key={first.id}>
                  {leader && (
                    <span
                      className={"pin-leader" + (active ? " active" : "")}
                      aria-hidden="true"
                      style={{
                        left: tip[0],
                        top: tip[1],
                        width: Math.hypot(x - tip[0], y - tip[1]),
                        transform:
                          "rotate(" +
                          Math.atan2(y - tip[1], x - tip[0]) +
                          "rad)",
                      }}
                    />
                  )}
                  <button
                    style={
                      {
                        left: x,
                        top: y,
                        "--tip": -offset + "px",
                      } as CSSProperties
                    }
                    className={
                      "price-pin" +
                      (leader ? " led" : "") +
                      (active ? " active" : "") +
                      (below ? " flipped" : "") +
                      (!single ? " many" : "")
                    }
                    aria-label={
                      single
                        ? label + " at " + first.street
                        : "Explore " + label
                    }
                    data-home={first.id}
                    data-count={items.length}
                    onMouseEnter={() => props.onHover(single ? first.id : "")}
                    onMouseLeave={() => props.onHover("")}
                    onFocus={() => props.onHover(single ? first.id : "")}
                    onBlur={() => props.onHover("")}
                    onClick={() => openPin(items)}
                  >
                    {liked && (
                      <Heart size={12} fill="currentColor" strokeWidth={2.6} />
                    )}
                    {label}
                  </button>
                </Fragment>
              );
            })}
            {layout.letters.map(({ x, y, item, tip }) => {
              const key = "home:" + item.label;
              const active = props.hover === key;
              const warning = pinWarning(props.pins?.get(item.detail.parcel));
              return (
                <Fragment key={key}>
                  <span
                    className={"pin-leader" + (active ? " active" : "")}
                    aria-hidden="true"
                    style={{
                      left: tip[0],
                      top: tip[1],
                      width: Math.hypot(x - tip[0], y - tip[1]),
                      transform:
                        "rotate(" + Math.atan2(y - tip[1], x - tip[0]) + "rad)",
                    }}
                  />
                  <button
                    className={"compare-marker" + (active ? " active" : "")}
                    style={{ left: x, top: y }}
                    aria-label={
                      "Center on home " + item.label + ", " + item.street
                    }
                    title={
                      warning ? item.street + " · " + warning : item.street
                    }
                    aria-description={warning}
                    data-review={warning ? true : undefined}
                    onMouseEnter={() => props.onHover(key)}
                    onMouseLeave={() => props.onHover("")}
                    onFocus={() => props.onHover(key)}
                    onBlur={() => props.onHover("")}
                    onClick={() => props.onCenter?.(item)}
                  >
                    {item.label}
                  </button>
                </Fragment>
              );
            })}
            {layout.location && detail && (
              <button
                className="property-pin"
                aria-label={"Center on " + detail.parcel.street}
                aria-description={detailWarning || undefined}
                title={detailWarning || undefined}
                data-review={detailWarning ? true : undefined}
                style={{ left: layout.location.x, top: layout.location.y }}
                onClick={recenter}
              >
                <MapPin fill="currentColor" size={48} />
                <i aria-hidden="true">{detailWarning ? "!" : null}</i>
              </button>
            )}
          </>,
          map.getPane("nestline")!,
        )}
      <div
        className="layer-control float"
        role="group"
        aria-label="School district layers"
      >
        <BoundaryChoice source={source} onSource={props.onSource} />
        {levels.map((level) => {
          const active = props.levels.includes(level.id);
          return (
            <button
              key={level.id}
              aria-pressed={active}
              className="level-toggle"
              aria-label={
                level.name + " school districts, grades " + level.grades
              }
              title={level.name + " · Grades " + level.grades}
              onClick={() =>
                props.onLevels(
                  active
                    ? props.levels.filter((l) => l !== level.id)
                    : [...props.levels, level.id],
                )
              }
            >
              {active && <Check size={14} strokeWidth={3} />}
              {level.grades}
            </button>
          );
        })}
      </div>
      {props.onExpand && (
        <button
          aria-label={props.expanded ? "Exit expanded map" : "Expand map"}
          title={props.expanded ? "Restore split view" : "Expand map"}
          className="float expand icon-control"
          onClick={props.onExpand}
        >
          {props.expanded ? <Minimize /> : <Expand />}
        </button>
      )}
      <div className="map-zoom">
        <button
          aria-label="Recenter map"
          title="Recenter map"
          className="icon-control float"
          onClick={recenter}
        >
          <LocateFixed />
        </button>
        <div className="float zoom-steps">
          <button
            className="icon-control"
            aria-label="Zoom in"
            disabled={view?.zoom === 18}
            onClick={() => map?.zoomIn()}
          >
            <Plus />
          </button>
          <button
            className="icon-control"
            aria-label="Zoom out"
            disabled={(view?.zoom ?? 18) <= 7.5}
            onClick={() => map?.zoomOut()}
          >
            <Minus />
          </button>
        </div>
      </div>
      {props.onKey && (
        <div className="float map-utilities">
          <button className="map-key" onClick={props.onKey}>
            <Layers3 size={17} />
            Map key
          </button>
          {props.onOverview && (
            <button
              className="map-key"
              onClick={() => props.onOverview?.(!props.overview)}
              title={
                props.overview
                  ? comparison
                    ? "Show both homes"
                    : "Center the map on this property"
                  : "Fit the districts in this property's records to the map"
              }
            >
              {props.overview ? <House size={17} /> : <Scan size={17} />}
              {props.overview
                ? comparison
                  ? "Both homes"
                  : "Home"
                : "Fit districts"}
            </button>
          )}
        </div>
      )}
      <div className="attribution">
        <a href="https://protomaps.com" target="_blank" rel="noreferrer">
          Protomaps
        </a>{" "}
        ·{" "}
        <a
          href="https://www.openstreetmap.org/copyright"
          target="_blank"
          rel="noreferrer"
        >
          © OpenStreetMap
        </a>{" "}
        ·{" "}
        {source === "education" ? (
          <a href={educationMap.source} target="_blank" rel="noreferrer">
            CA Dept. of Education
          </a>
        ) : (
          <a
            href="https://www.boe.ca.gov/maps/"
            target="_blank"
            rel="noreferrer"
          >
            CA BOE tax areas
          </a>
        )}
      </div>
      {props.levels.length > 0 &&
        errors.some((c) => needed.includes(c) && !regions[c]) && (
          <button
            className="map-error float"
            onClick={() => {
              setErrors([]);
              setAttempt((x) => x + 1);
            }}
          >
            Some boundaries didn’t load. Retry
          </button>
        )}
      {cluster.length > 0 && (
        <div className="cluster float">
          <div>
            <strong>{cluster.length} rentals here</strong>
            <button aria-label="Close group" onClick={() => setCluster([])}>
              <X size={18} />
            </button>
          </div>
          {cluster.map((h) => (
            <button
              key={h.id}
              onClick={() => {
                setCluster([]);
                props.onHome?.(h);
              }}
            >
              <span>
                {pinLabel(h)} · {h.street}
              </span>
              <ChevronRight size={16} />
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
