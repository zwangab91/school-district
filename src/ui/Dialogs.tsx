import { useLayoutEffect, useRef, useState } from "react";
import {
  ArrowRight,
  Bookmark,
  ChevronLeft,
  ChevronRight,
  GraduationCap,
  Layers,
  X,
} from "lucide-react";
import { levels, type District, type Level } from "../lib/districts.ts";
import { type Modal, type SavedSearch, type Home } from "../lib/homes.ts";
import { Photo, usePhotoSwipe, type HomeActions } from "./Results.tsx";
import {
  AreaLookup,
  DistrictProfile,
  Record,
  ResidenceCheck,
  Sources,
} from "./Records.tsx";
import { officials } from "../lib/sources.ts";
import type { Pair } from "../lib/comparison.ts";
import { Saved } from "./Saved.tsx";
import { educationMap, type BoundarySource } from "../lib/geography.ts";
import { BoundaryOptions } from "./BoundaryChoice.tsx";

export interface DialogProps {
  source: BoundarySource;
  onSource: (source: BoundarySource) => void;
  modal: Modal;
  close: () => void;
  actions: HomeActions;
  searches: SavedSearch[];
  name: string;
  onRestore: (s: SavedSearch) => void;
  onRemove: (id: string) => void;
  saveSearch: (name: string) => void;
  onDistrict: (d: District) => void;
  levels: Level[];
  onAllLevels: () => void;
  onCompare: (homes: Pair) => void;
}
export function Dialogs(props: DialogProps) {
  const { modal: m, close, actions, onDistrict } = props;
  const ref = useRef<HTMLDialogElement>(null);
  const down = useRef(false);
  useLayoutEffect(() => {
    const node = ref.current!;
    node.showModal();
    return () => node.close();
  }, []);
  useLayoutEffect(() => {
    ref.current!.scrollTop = 0;
    if (m.kind !== "save")
      ref.current
        ?.querySelector<HTMLElement>("button.close")
        ?.focus({ preventScroll: true });
  }, [m]);
  return (
    <dialog
      ref={ref}
      className={"dialog " + m.kind}
      aria-labelledby="dialog-title"
      onPointerDown={(e) => (down.current = e.target === e.currentTarget)}
      onClick={(e) => {
        if (e.target === e.currentTarget && down.current) close();
      }}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <div className="dialog-inner">
        <button
          className="icon-control close"
          aria-label="Close dialog"
          onClick={close}
        >
          <X />
        </button>
        {m.kind === "record" && (
          <Record
            parcel={m.parcel}
            pins={actions.pins}
            checks={actions.checks}
            manual={() =>
              actions.modal({ kind: "area", county: m.parcel.county })
            }
          />
        )}
        {m.kind === "residence" && (
          <ResidenceCheck
            parcel={m.parcel}
            checks={actions.checks}
            pins={actions.pins}
          />
        )}
        {m.kind === "district" && (
          <DistrictProfile
            d={m.district}
            source={props.source}
            onChoose={() => onDistrict(m.district)}
          />
        )}
        {m.kind === "sources" && (
          <Sources
            initial={m.county}
            manual={(county) => actions.modal({ kind: "area", county })}
          />
        )}
        {m.kind === "area" && (
          <AreaLookup
            initial={m.county}
            source={props.source}
            onDistrict={onDistrict}
            conflicts={actions.checks.ledger.areas}
          />
        )}
        {m.kind === "saved" && <Saved {...props} />}
        {m.kind === "save" && (
          <SaveSearch name={props.name} save={props.saveSearch} />
        )}
        {m.kind === "key" && <MapKey {...props} />}
        {m.kind === "gallery" && <Gallery home={m.home} first={m.index} />}
      </div>
    </dialog>
  );
}

function MapKey({
  source,
  onSource,
  levels: selected,
  actions,
  onAllLevels,
  close,
}: DialogProps) {
  return (
    <div className="key-info">
      <span className="large-icon">
        <Layers />
      </span>
      <h2 id="dialog-title">Map key</h2>
      <p className="lead">
        Choose a boundary source and any combination of grades. Each district
        keeps its color across both maps.
      </p>
      <BoundaryOptions source={source} onSource={onSource} />
      <p className="fine-print">
        {source === "education" ? (
          <>
            The{" "}
            <a href={educationMap.source} target="_blank" rel="noreferrer">
              California Department of Education
            </a>{" "}
            publishes these outlines for {educationMap.edition}. Grades follow
            state and local school records.
          </>
        ) : (
          <>
            These{" "}
            <a href={officials.taxAreas} target="_blank" rel="noreferrer">
              state tax areas
            </a>{" "}
            can differ from legal district boundaries.
          </>
        )}{" "}
        Both maps use the same parcel records. Confirm residence with the
        county.
      </p>
      <div className="key-levels">
        {levels.map((l) => (
          <span key={l.id} data-on={selected.includes(l.id)}>
            <strong>{l.grades}</strong>
            {l.name}
          </span>
        ))}
      </div>
      <div className="legend">
        <span className="sample-line" />
        <div>
          <h3>District boundary</h3>
          <p>
            Levels served by the same district share one outline. An elementary
            district often includes middle school.
          </p>
        </div>
        <span className="sample-line dashed" />
        <div>
          <h3>Overlapping upper grades</h3>
          <p>
            Dashes mark a separate upper district. Where borders coincide, the
            lower district’s color shows between the dashes. Some upper
            districts start at grade 7.
          </p>
        </div>
        <GraduationCap size={23} />
        <div>
          <h3>District name</h3>
          <p>
            Select a name for district details. Choose a home for its
            grade-by-grade record.
          </p>
        </div>
      </div>
      <button
        className="solid wide"
        onClick={() => {
          onAllLevels();
          close();
        }}
      >
        Show all grade levels
      </button>
      <button
        className="text-link"
        onClick={() => actions.modal({ kind: "sources" })}
      >
        Boundary sources and coverage
        <ArrowRight size={15} />
      </button>
    </div>
  );
}

function Gallery({ home, first }: { home: Home; first: number }) {
  const [index, change] = useState(first);
  const total = home.photos.length;
  const prev = () => change((n) => (n - 1 + total) % total),
    next = () => change((n) => (n + 1) % total);
  const swipe = usePhotoSwipe((delta) => (delta > 0 ? next() : prev()));
  useLayoutEffect(() => {
    const handle = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") next();
      if (e.key === "ArrowLeft") prev();
    };
    window.addEventListener("keydown", handle);
    return () => window.removeEventListener("keydown", handle);
  });
  return (
    <div className="gallery-photos" {...swipe}>
      <Photo home={home} index={index} key={index} eager />
      {total > 1 && (
        <>
          <button
            className="previous photo-nav"
            aria-label="Previous photo"
            onClick={prev}
          >
            <ChevronLeft />
          </button>
          <button
            className="next photo-nav"
            aria-label="Next photo"
            onClick={next}
          >
            <ChevronRight />
          </button>
        </>
      )}
      <div>
        <h2 id="dialog-title">{home.street}</h2>
        <span aria-live="polite">
          {index + 1} of {total}
        </span>
      </div>
    </div>
  );
}

function SaveSearch({
  name,
  save,
}: {
  name: string;
  save: (name: string) => void;
}) {
  const [value, setValue] = useState(name || "My map area");
  const input = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => {
    input.current?.focus();
    input.current?.select();
  }, []);
  return (
    <form
      className="save-form"
      onSubmit={(event) => {
        event.preventDefault();
        if (value.trim()) save(value.trim());
      }}
    >
      <span className="large-icon">
        <Bookmark />
      </span>
      <h2 id="dialog-title">Save search</h2>
      <p className="lead">
        Keep this map view, your filters and grade levels on this device.
      </p>
      <label className="form-field">
        Search name
        <input
          ref={input}
          value={value}
          maxLength={55}
          onChange={(e) => setValue(e.target.value)}
        />
      </label>
      <button className="solid wide" type="submit" disabled={!value.trim()}>
        Save search
      </button>
    </form>
  );
}
