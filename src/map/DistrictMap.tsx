import {
  useEffect,
  useLayoutEffect,
  useState,
  useRef,
  useMemo,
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
  Heart,
  MapPin,
  X,
  Info,
  ChevronRight,
} from "lucide-react";
import { openMap, moveTo, camera, latLng } from "./base.ts";
import {
  addBoundary,
  drawings,
  districtColor,
  getRegions,
  styleFor,
  type Region,
} from "./areas.ts";
import { positionLabels, positionPins, pinLabel, type Box } from "./layout.ts";
import { levels, type District, type Level } from "../lib/districts.ts";
import {
  countyExtents,
  extentOf,
  overlaps,
  type Detail,
  type Home,
  type View,
  type Target,
} from "../lib/homes.ts";

interface MapProps {
  target: Target;
  fallback: Target;
  homes: Home[];
  levels: Level[];
  detail: Detail | null;
  hideDistrictFocus: boolean;
  district?: District;
  hover: string;
  saved: string[];
  expanded: boolean;
  onExpand: () => void;
  onLevels: (value: Level[]) => void;
  onView: (value: View) => void;
  onHome: (value: Home) => void;
  onDistrict: (district: District) => void;
  onHover: (id: string) => void;
  onKey: () => void;
}

export function DistrictMap(props: MapProps) {
  const container = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<L.Map | null>(null);
  const [view, setView] = useState<View>();
  const [regions, setRegions] = useState<Record<string, Region[]>>({});
  const [errors, setErrors] = useState<string[]>([]);
  const [attempt, setAttempt] = useState(0);
  const [cluster, setCluster] = useState<Home[]>([]);
  const paths = useRef(new Map<Region["feature"], L.GeoJSON>());
  const change = useRef(props.onView);
  const start = useRef(props.target);
  const applied = useRef(props.target);
  change.current = props.onView;
  const { detail } = props;
  useLayoutEffect(() => {
    const node = container.current!;
    const m = openMap(node);
    const pane = m.createPane("nestline");
    pane.style.zIndex = "560";
    L.DomEvent.disableClickPropagation(pane);
    const update = () => {
      const state = camera(m);
      setView(state);
      change.current(state);
      setCluster([]);
    };
    m.on("moveend", update);
    m.on("click", () => setCluster([]));
    moveTo(m, start.current);
    applied.current = start.current;
    setMap(m);
    const observer = new ResizeObserver(() => {
      if (node.clientWidth > 0) m.invalidateSize({ pan: true, animate: false });
    });
    observer.observe(node);
    const cache = paths.current;
    return () => {
      observer.disconnect();
      m.off();
      m.remove();
      cache.clear();
    };
  }, []);
  useLayoutEffect(() => {
    if (map && props.target !== applied.current) {
      applied.current = props.target;
      moveTo(map, props.target);
    }
  }, [map, props.target]);

  const needed = useMemo(
    () =>
      view
        ? Object.keys(countyExtents).filter((c) =>
            overlaps(countyExtents[c], view.bounds),
          )
        : [],
    [view],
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
  const visible = useMemo(
    () =>
      view
        ? drawings(
            needed.flatMap((c) => regions[c] || []),
            props.levels,
            view.bounds,
          )
        : [],
    [view, needed, regions, props.levels],
  );
  const focus = useMemo(
    () =>
      props.hideDistrictFocus
        ? []
        : detail
          ? detail.parcel.assignments.map((a) => a.district.cds)
          : props.district
            ? [props.district.cds]
            : [],
    [detail, props.district, props.hideDistrictFocus],
  );

  useLayoutEffect(() => {
    if (!map || !view) return;
    const cache = paths.current;
    const present = new Set(visible.map((r) => r.feature));
    for (const [f, path] of cache) {
      if (!present.has(f)) {
        path.remove();
        cache.delete(f);
      }
    }
    for (const region of visible) {
      let path = cache.get(region.feature);
      if (!path) {
        path = addBoundary(region);
        cache.set(region.feature, path);
        path.addTo(map);
      }
      path.setStyle(styleFor(region, focus, view.zoom));
      if (region.dashed || focus.includes(region.district.cds))
        path.bringToFront();
    }
  }, [visible, map, view, focus]);

  const layout = useMemo(() => {
    if (!map || !view) return;
    const size = map.getSize();
    const blocked: Box[] = [
      {
        left: 0,
        top: 0,
        right: size.x < 500 ? size.x : 405,
        bottom: size.x < 500 ? 65 : 80,
      },
      { left: size.x - 65, top: 0, right: size.x, bottom: 65 },
      { left: size.x - 72, top: size.y - 170, right: size.x, bottom: size.y },
      { left: 0, top: size.y - 82, right: 132, bottom: size.y },
    ];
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
    const pins = positionPins(
      map,
      props.homes.filter((h) => h.parcel.id !== detail?.parcel.id),
      blocked,
    );
    const labels = positionLabels(map, visible, blocked, focus);
    return { pins, labels, location };
  }, [map, view, visible, props.homes, detail, focus]);

  function openPin(items: Home[]) {
    if (items.length === 1) {
      props.onHome(items[0]);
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
    if (detail) moveTo(map, { center: detail.parcel.point, zoom: 15.5 });
    else moveTo(map, props.fallback);
  };

  return (
    <section className="map" aria-label="Interactive school district map">
      <h1 className="sr map-title">
        {detail
          ? detail.parcel.street
          : "Bay Area rentals and school districts"}
      </h1>
      <div
        ref={container}
        className="map-canvas"
        aria-label="Bay Area property map"
      />
      {map &&
        layout &&
        createPortal(
          <>
            {layout.labels.map(({ x, y, r, lines, width }) => (
              <button
                key={r.district.code}
                title={r.district.name + " district information"}
                className={
                  "map-label" +
                  (r.dashed ? " upper" : "") +
                  (focus.length && !focus.includes(r.district.cds)
                    ? " dim"
                    : "")
                }
                style={{
                  left: x,
                  top: y,
                  width,
                  color: districtColor(r.district).text,
                }}
                onClick={() => props.onDistrict(r.district)}
              >
                <GraduationCap size={17} strokeWidth={2.5} />
                <span>
                  {lines.map((line) => (
                    <span key={line}>{line}</span>
                  ))}
                </span>
              </button>
            ))}
            {layout.pins.map(({ items, x, y, offset, below }) => {
              const first = items[0];
              const active = items.some((h) => h.id === props.hover);
              const liked = items.some((h) => props.saved.includes(h.id));
              const single = items.length === 1;
              const label = single ? pinLabel(first) : items.length + " homes";
              return (
                <button
                  key={first.id}
                  style={
                    {
                      left: x,
                      top: y,
                      "--tip": -offset + "px",
                    } as CSSProperties
                  }
                  className={
                    "price-pin" +
                    (active ? " active" : "") +
                    (below ? " flipped" : "") +
                    (!single ? " many" : "")
                  }
                  aria-label={
                    single ? label + " at " + first.street : "Explore " + label
                  }
                  data-home={first.id}
                  onMouseEnter={() => props.onHover(first.id)}
                  onMouseLeave={() => props.onHover("")}
                  onClick={() => openPin(items)}
                >
                  {liked && (
                    <Heart size={12} fill="currentColor" strokeWidth={2.6} />
                  )}
                  {label}
                </button>
              );
            })}
            {layout.location && detail && (
              <button
                className="property-pin"
                aria-label={"Center on " + detail.parcel.street}
                style={{ left: layout.location.x, top: layout.location.y }}
                onClick={recenter}
              >
                <MapPin fill="currentColor" size={48} />
                <i />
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
        <button
          className="layer-name"
          aria-label="Districts and grade layers explained"
          onClick={props.onKey}
        >
          <GraduationCap size={20} />
          <span>Districts</span>
          <Info size={14} />
        </button>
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
      <button
        aria-label={props.expanded ? "Exit expanded map" : "Expand map"}
        title={props.expanded ? "Restore split view" : "Expand map"}
        className="float expand icon-control"
        onClick={props.onExpand}
      >
        {props.expanded ? <Minimize /> : <Expand />}
      </button>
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
      <button className="float map-key" onClick={props.onKey}>
        <Layers3 size={17} />
        Map key
      </button>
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
        <a href="https://www.boe.ca.gov/maps/" target="_blank" rel="noreferrer">
          CA BOE tax areas
        </a>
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
                props.onHome(h);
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
