import {
  useMemo,
  useRef,
  useState,
  useEffect,
  useLayoutEffect,
  type ReactNode,
  type CSSProperties,
} from "react";
import {
  Check,
  ChevronDown,
  GraduationCap,
  Search,
  House,
  X,
  Layers,
  MapPin,
  SlidersHorizontal,
} from "lucide-react";
import {
  districtOptions,
  districts,
  span,
  type District,
} from "../lib/districts.ts";
import {
  homeTypes,
  initialFilters,
  type Filters,
  type Mode,
  type SearchState,
} from "../lib/homes.ts";
import { key } from "../lib/parcels.ts";
import { SaveButton } from "./Header.tsx";

type Kind = "mode" | "price" | "rooms" | "type" | "district" | "all";
interface Props {
  search: SearchState;
  counts: ReadonlyMap<string, number>;
  onSave: () => void;
  onChange: (value: Filters) => void;
  onDistrict: (d: District) => void;
  onMode: (m: Mode) => void;
  onArea: () => void;
  mapButton: ReactNode;
}

export function choiceLabel(kind: Kind, f: Filters, mode: Mode) {
  if (kind === "all") {
    const total =
      Number(f.min !== null || f.max !== null) +
      Number(f.beds !== null || f.baths !== null) +
      Number(f.types.length > 0);
    return total ? "Filters (" + total + ")" : "Filters";
  }
  const dollars = (n: number) => "$" + n.toLocaleString("en-US");
  if (kind === "mode") return mode === "rent" ? "For rent" : "Districts only";
  if (kind === "price")
    return f.min !== null && f.max !== null
      ? dollars(f.min) + " – " + dollars(f.max)
      : f.min !== null
        ? dollars(f.min) + "+"
        : f.max !== null
          ? "Up to " + dollars(f.max)
          : "Price";
  if (kind === "rooms")
    return (
      [
        f.beds === 0
          ? "Studio"
          : f.beds !== null
            ? f.beds + (f.exact ? "" : "+") + " bd"
            : "",
        f.baths !== null ? f.baths + "+ ba" : "",
      ]
        .filter(Boolean)
        .join(", ") || "Beds & baths"
    );
  if (kind === "type")
    return f.types.length === 1
      ? f.types[0]
      : f.types.length > 1
        ? f.types.length + " home types"
        : "Home type";
  return f.district ? districts[f.district].name : "School district";
}

function Numeric({
  label,
  value,
  hint,
  change,
}: {
  label: string;
  value: number | null;
  hint: string;
  change: (n: number | null) => void;
}) {
  return (
    <label className="money-field">
      {label}
      <span>
        $
        <input
          inputMode="numeric"
          placeholder={hint}
          value={value?.toLocaleString("en-US") ?? ""}
          onChange={(e) => {
            const v = e.target.value.replace(/\D/g, "").slice(0, 6);
            change(v.length ? Number(v) : null);
          }}
        />
      </span>
    </label>
  );
}

function Stepper({
  values,
  label,
  value,
  onChange,
}: {
  values: (number | null)[];
  label: string;
  value: number | null;
  onChange: (n: number | null) => void;
}) {
  return (
    <div role="group" aria-label={label}>
      <h3>{label}</h3>
      <div className="steps">
        {values.map((v) => (
          <button
            key={String(v)}
            className={v === 0 ? "studio" : undefined}
            aria-pressed={value === v}
            onClick={() => onChange(value === v ? null : v)}
          >
            {v === null
              ? "Any"
              : v === 0
                ? "Studio"
                : v === values.at(-1)
                  ? v + "+"
                  : v}
          </button>
        ))}
      </div>
    </div>
  );
}

export function FiltersBar({
  search,
  counts,
  onSave,
  onChange,
  onDistrict,
  onMode,
  onArea,
  mapButton,
}: Props) {
  const { mode, filters: f } = search;
  const [open, setOpen] = useState<Kind | null>(null);
  const [compact, setCompact] = useState(
    () => window.matchMedia("(max-width: 640px)").matches,
  );
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 640px)");
    const resize = () => {
      setCompact(mq.matches);
      setOpen(null);
    };
    mq.addEventListener("change", resize);
    return () => mq.removeEventListener("change", resize);
  }, []);
  const [draft, setDraft] = useState(f);
  const [term, setTerm] = useState("");
  const [position, setPosition] = useState<CSSProperties>({});
  const root = useRef<HTMLDivElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const active = useRef<HTMLButtonElement | null>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const trigger = (kind: Kind, icon?: ReactNode) => {
    const label = choiceLabel(kind, f, mode);
    const short = compact && kind === "district";
    const filter = short && mode === "districts";
    const text = filter
      ? "Filter"
      : short
        ? "District"
        : compact && kind === "mode" && mode === "districts"
          ? "Districts"
          : label;
    return (
      <button
        className="filter-trigger"
        key={kind}
        aria-expanded={open === kind}
        aria-controls={open === kind ? "open-filter" : undefined}
        aria-label={
          short
            ? (filter ? "Filter by school district" : "School district") +
              (f.district ? ", " + label : "")
            : label
        }
        title={label}
        data-filter={kind}
        data-active={
          kind === "mode" || choiceLabel(kind, initialFilters, mode) !== label
        }
        onClick={(e) => {
          active.current = e.currentTarget;
          setTerm("");
          setDraft(f);
          setOpen(open === kind ? null : kind);
        }}
      >
        {icon}
        <span>{text}</span>
        {kind !== "all" && <ChevronDown size={16} />}
      </button>
    );
  };
  const close = () => {
    setOpen(null);
    active.current?.focus({ preventScroll: true });
  };
  useLayoutEffect(() => {
    if (!open) return;
    function place() {
      const rect = active.current?.getBoundingClientRect();
      if (rect && menu.current)
        setPosition({
          top: rect.bottom + 10,
          left: Math.min(
            rect.left,
            window.innerWidth - menu.current.offsetWidth - 14,
          ),
        });
    }
    place();
    window.addEventListener("resize", place);
    root.current?.querySelector(".filters")?.addEventListener("scroll", place);
    const scroller = root.current?.querySelector(".filters");
    if (compact) menu.current?.focus({ preventScroll: true });
    else if (open === "district") searchInput.current?.focus();
    else if (active.current?.matches(":focus-visible"))
      menu.current
        ?.querySelector<HTMLElement>("input, button:not(.menu-close)")
        ?.focus();
    return () => {
      window.removeEventListener("resize", place);
      scroller?.removeEventListener("scroll", place);
    };
  }, [compact, open]);
  useEffect(() => {
    if (!open) return;
    const dismiss = (e: Event) => {
      if (!root.current?.contains(e.target as Node)) setOpen(null);
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("focusin", dismiss);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("keydown", escape);
      document.removeEventListener("focusin", dismiss);
    };
  }, [open]);
  const apply = (next: Filters) => {
    onChange(next);
    close();
  };
  function cleared() {
    if (open === "all") return { ...initialFilters, district: f.district };
    if (open === "price") return { ...f, min: null, max: null };
    if (open === "rooms")
      return { ...f, beds: null, baths: null, exact: false };
    if (open === "type") return { ...f, types: [] };
    return { ...f, district: "" };
  }
  const invalid =
    draft.min !== null && draft.max !== null && draft.min > draft.max;
  const list = useMemo(
    () =>
      open === "district"
        ? districtOptions
            .filter(({ district: d, countyNames }) =>
              key(d.name + " " + countyNames).includes(key(term)),
            )
            .sort(
              ({ district: a }, { district: b }) =>
                (counts.get(b.cds) ?? 0) - (counts.get(a.cds) ?? 0) ||
                a.name.localeCompare(b.name),
            )
        : [],
    [open, counts, term],
  );
  return (
    <div
      className="filter-bar"
      role="search"
      aria-label="Search filters"
      ref={root}
    >
      {mapButton}
      <div className="filters">
        {trigger("mode")}
        {mode === "rent" && !compact && (
          <>
            {trigger("price")}
            {trigger("rooms")}
            {trigger("type")}
          </>
        )}
        {trigger("district", compact ? undefined : <GraduationCap size={18} />)}
        {mode === "rent" &&
          compact &&
          trigger("all", <SlidersHorizontal size={16} />)}
        {mode === "districts" && (
          <button
            className="filter-trigger"
            aria-label={compact ? "Tax area" : "Tax area lookup"}
            onClick={onArea}
          >
            <MapPin size={16} />
            {compact ? "Tax area" : "Tax area lookup"}
          </button>
        )}
      </div>
      <SaveButton
        onClick={() => {
          setOpen(null);
          onSave();
        }}
      />
      {open && (
        <>
          <div className="filter-backdrop" onClick={close} />
          <div
            className={
              "filter-menu panel " + (open === "price" ? "price-range" : open)
            }
            style={position}
            id="open-filter"
            role={compact ? "dialog" : "group"}
            tabIndex={-1}
            aria-modal={compact ? true : undefined}
            aria-label={choiceLabel(open, initialFilters, mode)}
            ref={menu}
            onKeyDown={(e) => {
              if (compact && e.key === "Tab") {
                const controls = e.currentTarget.querySelectorAll<HTMLElement>(
                  "input:enabled, button:enabled",
                );
                const start = controls[0];
                const end = controls[controls.length - 1];
                if (
                  e.shiftKey &&
                  (e.target === start || e.target === e.currentTarget)
                ) {
                  e.preventDefault();
                  end?.focus();
                } else if (!e.shiftKey && e.target === end) {
                  e.preventDefault();
                  start?.focus();
                }
              }
              if (
                e.key === "Enter" &&
                (open === "price" || open === "all") &&
                !invalid &&
                e.target instanceof HTMLInputElement &&
                e.target.inputMode === "numeric"
              )
                apply(draft);
            }}
          >
            <button
              className="menu-close icon-control"
              aria-label="Close filter"
              onClick={close}
            >
              <X />
            </button>
            {open === "mode" && (
              <div className="mode-options">
                <button
                  onClick={() => {
                    onMode("rent");
                    close();
                  }}
                >
                  <House />
                  <span>
                    For rent<small>Browse rental homes and districts</small>
                  </span>
                  {mode === "rent" && <Check />}
                </button>
                <button
                  onClick={() => {
                    onMode("districts");
                    close();
                  }}
                >
                  <Layers />
                  <span>
                    Districts only
                    <small>Explore boundaries without rental pins</small>
                  </span>
                  {mode === "districts" && <Check />}
                </button>
              </div>
            )}
            {(open === "price" || open === "all") && (
              <>
                <h3>Monthly rent</h3>
                <div className="money-range">
                  <Numeric
                    label="Minimum"
                    value={draft.min}
                    hint="No min"
                    change={(min) => setDraft({ ...draft, min })}
                  />
                  <span>–</span>
                  <Numeric
                    label="Maximum"
                    value={draft.max}
                    hint="No max"
                    change={(max) => setDraft({ ...draft, max })}
                  />
                </div>
                {invalid && (
                  <p role="alert">Maximum rent must be at least the minimum.</p>
                )}
              </>
            )}
            {(open === "rooms" || open === "all") && (
              <div className="room-options">
                <Stepper
                  values={[null, 0, 1, 2, 3, 4, 5]}
                  value={draft.beds}
                  label="Bedrooms"
                  onChange={(beds) =>
                    setDraft({
                      ...draft,
                      beds,
                      exact: !!beds && beds < 5 && draft.exact,
                    })
                  }
                />
                <label className="check-row">
                  <input
                    type="checkbox"
                    checked={draft.exact}
                    disabled={!draft.beds || draft.beds >= 5}
                    onChange={() => setDraft({ ...draft, exact: !draft.exact })}
                  />
                  Exact bedrooms
                </label>
                <Stepper
                  values={[null, 1, 1.5, 2, 3, 4]}
                  value={draft.baths}
                  label="Minimum bathrooms"
                  onChange={(baths) => setDraft({ ...draft, baths })}
                />
              </div>
            )}
            {(open === "type" || open === "all") && (
              <>
                <h3>Home type</h3>
                {homeTypes.map((t) => {
                  const active = draft.types.includes(t);
                  return (
                    <label key={t} className="check-row">
                      <input
                        type="checkbox"
                        checked={active}
                        onChange={() =>
                          setDraft({
                            ...draft,
                            types: active
                              ? draft.types.filter((s) => s !== t)
                              : [...draft.types, t],
                          })
                        }
                      />
                      {t}
                    </label>
                  );
                })}
              </>
            )}
            {open === "district" && (
              <>
                <h3>School tax district</h3>
                {mode === "rent" && (
                  <p className="filter-coverage">
                    Counts include only rentals matched to county and state tax
                    records.
                  </p>
                )}
                <label className="district-filter">
                  <Search size={17} />
                  <input
                    placeholder="Find a district or county"
                    aria-label="Find a district or county"
                    value={term}
                    ref={searchInput}
                    onChange={(e) => setTerm(e.target.value)}
                  />
                </label>
                <div className="district-menu">
                  {f.district && (
                    <button onClick={() => apply(cleared())}>
                      All districts
                    </button>
                  )}
                  {list.map(({ district: d, countyNames }) => (
                    <button
                      key={d.code}
                      data-district={d.cds}
                      onClick={() => {
                        onDistrict(d);
                        close();
                      }}
                    >
                      <span>
                        {d.name}
                        <small>
                          {countyNames} · {d.ranges.map(span).join(" / ")}
                        </small>
                      </span>
                      {d.cds === districts[f.district]?.cds ? (
                        <Check size={18} />
                      ) : (
                        mode === "rent" &&
                        counts.has(d.cds) && (
                          <span className="district-count">
                            {counts.get(d.cds)}
                          </span>
                        )
                      )}
                    </button>
                  ))}
                  {!list.length && (
                    <p className="muted">
                      No district found. Try another name.
                    </p>
                  )}
                </div>
              </>
            )}
            {open !== "mode" && open !== "district" && (
              <div className="filter-actions">
                <button className="text-link" onClick={() => apply(cleared())}>
                  Reset
                </button>
                <button
                  className="solid"
                  disabled={invalid}
                  onClick={() => apply(draft)}
                >
                  Apply
                </button>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
