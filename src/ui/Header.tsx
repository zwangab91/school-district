import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  Search as Magnifier,
  X,
  Heart,
  ShieldCheck,
  MapPin,
  GraduationCap,
  Building2,
  Home as HomeIcon,
  Hash,
  ChevronRight,
  Compass,
  Bookmark,
  BookOpenText,
} from "lucide-react";
import { counties, districts, type District } from "../lib/districts.ts";
import {
  countyArea,
  extentOf,
  homes,
  places,
  type Modal,
  type SearchArea,
  type Detail,
} from "../lib/homes.ts";
import { key, findAddress, findAPN, type Parcel } from "../lib/parcels.ts";
import { authorityHint } from "../lib/enrollment.ts";
import { education } from "../lib/sources.ts";
import { Link } from "./Records.tsx";

export interface Navigation {
  area: (area: SearchArea) => void;
  district: (d: District) => void;
  inspect: (d: Detail) => void;
  modal: (m: Modal) => void;
}
interface Option {
  id: string;
  label: string;
  detail: string;
  icon: ReactNode;
  action: () => void;
}
function Search({ name, go }: { name: string; go: Navigation }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(-1);
  const [matches, setMatches] = useState<Parcel[]>([]);
  const [limit, setLimit] = useState(8);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("ready");
  const [retry, setRetry] = useState(0);
  const container = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const q = query.trim(),
    word = key(q);
  const byId =
    /^apn\b/i.test(q) ||
    (/^\d[0-9A-Za-z -]{4,}$/.test(q) &&
      !q.includes(" ") &&
      (/-/.test(q) || q.length >= 6));
  const byAddress = /^\d{1,7}\S*\s+\S/.test(q);
  const byZip = /^\d{5}$/.test(q);
  const hint = byAddress && !byId ? authorityHint(q) : undefined;

  function close() {
    setOpen(false);
    setQuery("");
    setIndex(-1);
    setMatches([]);
    setLimit(8);
  }
  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      if (!container.current?.contains(e.target as Node)) close();
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);
  useEffect(() => {
    setMatches([]);
    setLimit(8);
    if (!open || (!byId && !byAddress)) {
      setStatus("ready");
      return;
    }
    setStatus("loading");
    let current = true;
    const timer = setTimeout(() => {
      (byId ? findAPN(q) : findAddress(q))
        .then((rows) => {
          if (current) {
            setMatches(rows);
            setStatus("ready");
          }
        })
        .catch(() => {
          if (current) setStatus("error");
        });
    }, 160);
    return () => {
      clearTimeout(timer);
      current = false;
    };
  }, [q, byId, byAddress, open, retry]);
  useEffect(() => {
    if (index >= 0)
      document
        .getElementById("option-" + index)
        ?.scrollIntoView({ block: "nearest" });
  }, [index]);

  const options = useMemo(() => {
    if (!open) return [];
    const list: Option[] = [];
    function addArea(
      a: SearchArea,
      icon: ReactNode = <MapPin />,
      type = "City",
    ) {
      list.push({
        id: a.label,
        label: a.label,
        icon,
        detail: type,
        action: () => go.area(a),
      });
    }
    if (!q) {
      for (const a of places.slice(0, 5))
        addArea(
          a,
          <MapPin />,
          a.label.includes("Bay Area") ? "Region" : "City",
        );
      return list;
    }
    if (byZip) {
      const points = homes.filter((h) => h.zip === q).map((h) => h.point);
      if (points.length)
        addArea(
          {
            label: q,
            title: "Rentals near " + q,
            target: { bounds: extentOf(points), maxZoom: 14 },
          },
          <Hash />,
          "ZIP code · rental locations",
        );
    }
    if (!byId) {
      if (word && !/^\d/.test(q)) {
        const placesFound = places.filter((a) => key(a.label).includes(word));
        for (const a of placesFound.slice(0, 5))
          addArea(
            a,
            <MapPin />,
            a.label.includes("Bay Area") ? "Region" : "City",
          );
        for (const [c, v] of Object.entries(counties))
          if (key(v.name + " County").includes(word))
            addArea(countyArea(c), <Building2 />, "County");
        for (const d of Object.values(districts)) {
          if (!key(d.name + " school district").includes(word)) continue;
          list.push({
            id: d.code,
            label: d.name,
            detail: "School district · " + counties[d.county].name + " County",
            icon: <GraduationCap />,
            action: () => go.district(d),
          });
        }
      }
      if (word.length > 2) {
        for (const h of homes
          .filter(
            (h) =>
              key(h.street + " " + h.location).includes(word) ||
              key(h.name || "").includes(word),
          )
          .slice(0, 3)) {
          list.push({
            id: h.id,
            label: h.street,
            icon: <HomeIcon />,
            detail: "Rental · " + h.location,
            action: () => go.inspect({ home: h, parcel: h.parcel }),
          });
        }
      }
    }
    for (const p of matches) {
      list.push({
        id: p.id,
        label: p.street + ", " + p.city,
        icon: <MapPin />,
        detail: counties[p.county].name + " County · APN " + p.apn,
        action: () => go.inspect({ parcel: p }),
      });
    }
    return list;
  }, [go, open, q, word, byZip, byId, matches]);
  function select(option: Option) {
    option.action();
    close();
    input.current?.blur();
  }
  function manual() {
    close();
    go.modal({ kind: "area", county: hint?.county });
  }
  const visible = options.slice(0, limit);
  return (
    <div
      className={"search" + (open ? " searching" : "")}
      ref={container}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) close();
      }}
    >
      <div className="search-field">
        <Magnifier size={20} aria-hidden />
        <input
          ref={input}
          value={open ? query : name}
          type="text"
          role="combobox"
          aria-label="Search address, city, district or parcel number"
          spellCheck={false}
          autoComplete="off"
          aria-expanded={open}
          aria-controls="search-options"
          aria-autocomplete="list"
          aria-activedescendant={index >= 0 ? "option-" + index : undefined}
          placeholder="Address, city, district or APN"
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setIndex(-1);
            setOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.preventDefault();
              input.current?.blur();
              close();
            }
            if (e.key === "Enter") {
              const chosen =
                index >= 0
                  ? visible[index]
                  : visible.length === 1 || (!byId && !byAddress)
                    ? visible[0]
                    : null;
              if (chosen) {
                e.preventDefault();
                select(chosen);
              } else if (visible.length) setIndex(0);
            }
            if (
              (e.key === "ArrowDown" || e.key === "ArrowUp") &&
              visible.length
            ) {
              e.preventDefault();
              const count = visible.length;
              setIndex((i) =>
                e.key === "ArrowDown"
                  ? (i + 1) % count
                  : i <= 0
                    ? count - 1
                    : i - 1,
              );
            }
          }}
        />
        <button
          type="button"
          aria-label={open && !query ? "Close search" : "Clear search"}
          className="search-x icon-control"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            if (open && !query) {
              close();
              input.current?.blur();
            } else {
              setQuery("");
              setIndex(-1);
              setOpen(true);
              input.current?.focus();
            }
          }}
        >
          <X size={15} />
        </button>
      </div>
      {open && (
        <div
          className="search-panel panel"
          onMouseDown={(e) => e.preventDefault()}
        >
          <div className="suggest-heading">
            {q ? "Search results" : "Explore the Bay Area"}
          </div>
          <div
            id="search-options"
            role="listbox"
            aria-label="Search suggestions"
          >
            {visible.map((item, i) => (
              <button
                key={item.id}
                id={"option-" + i}
                role="option"
                aria-selected={index === i}
                tabIndex={-1}
                className="suggestion"
                onClick={() => select(item)}
              >
                <span className="suggest-icon">{item.icon}</span>
                <span>
                  <strong>{item.label}</strong>
                  <small>{item.detail}</small>
                </span>
              </button>
            ))}
          </div>
          {options.length > limit && (
            <button
              className="text-link more-results"
              onClick={() => setLimit((n) => n + 12)}
            >
              Show more results ({options.length - limit})
            </button>
          )}
          <div aria-live="polite">
            {status === "loading" && (
              <p className="search-note">Checking county records…</p>
            )}
            {status === "error" && (
              <p className="search-note">
                County records didn’t load.{" "}
                <button
                  className="text-link"
                  onClick={() => setRetry((n) => n + 1)}
                >
                  Try again
                </button>
              </p>
            )}
            {status === "ready" && !visible.length && (
              <div className="search-note">
                <b>No matching records</b>
                {hint ? (
                  <>
                    <p>
                      For {counties[hint.county].name} County, check the
                      official resources below or use a tax rate area from the
                      county.
                    </p>
                    <div className="link-stack">
                      {education[hint.county].tool && (
                        <Link url={education[hint.county].tool!.url}>
                          {education[hint.county].tool!.label}
                        </Link>
                      )}
                      <Link url={education[hint.county].url}>
                        {education[hint.county].office}
                      </Link>
                      {hint.guide && (
                        <Link url={hint.guide.url}>{hint.guide.label}</Link>
                      )}
                    </div>
                    {hint.guide && (
                      <p>
                        Street reference only. Check the number range and side
                        of the street.
                      </p>
                    )}
                  </>
                ) : (
                  <p>
                    Try a street number and street name, or an assessor’s parcel
                    number (APN). Some counties only support tax area lookups.
                  </p>
                )}
              </div>
            )}
          </div>
          <div className="manual-link">
            <button onClick={manual}>
              <BookOpenText size={18} />
              Look up a tax rate area
              <ChevronRight size={16} />
            </button>
            <button
              onClick={() => {
                close();
                go.modal({ kind: "sources", county: hint?.county });
              }}
            >
              Coverage &amp; sources
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export function Header({
  name,
  go,
  count,
  reset,
}: {
  name: string;
  go: Navigation;
  count: number;
  reset: () => void;
}) {
  return (
    <header className="header">
      <button onClick={reset} className="brand" aria-label="Nestline home">
        <img
          src={import.meta.env.BASE_URL + "mark.svg"}
          alt=""
          width="37"
          height="37"
        />
        <span>Nestline</span>
      </button>
      <Search name={name} go={go} />
      <nav aria-label="Main">
        <button className="explore" onClick={reset}>
          <Compass size={18} />
          Explore
        </button>
        <button
          aria-label={
            count
              ? "Saved " +
                count +
                (count === 1 ? " home" : " homes") +
                " and searches"
              : "Saved homes and searches"
          }
          onClick={() => go.modal({ kind: "saved" })}
        >
          <Heart size={19} />
          <span>Saved</span>{" "}
          {count > 0 && <b>{count}</b>}
        </button>
        <button
          className="nav-sources"
          aria-label="Data sources"
          onClick={() => go.modal({ kind: "sources" })}
        >
          <ShieldCheck size={19} />
          <span>Data sources</span>
        </button>
      </nav>
    </header>
  );
}

export function SaveButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      className="save-search solid"
      aria-label="Save search"
      onClick={onClick}
    >
      <Bookmark size={17} />
      <span>Save search</span>
    </button>
  );
}
