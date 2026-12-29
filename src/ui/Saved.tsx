import { useEffect, useRef, useState } from "react";
import { Bookmark, Columns2, Heart, MapPinned, Trash2 } from "lucide-react";
import { counties, levels } from "../lib/districts.ts";
import type { Detail } from "../lib/homes.ts";
import { isParcelId, rentalDetail, resolveDetail } from "../lib/saved.ts";
import type { DialogProps } from "./Dialogs.tsx";
import {
  Photo,
  Stats,
  Price,
  SaveHeart,
  Empty,
  type HomeActions,
} from "./Results.tsx";

type Result = Detail | "missing" | "error";
function useSavedHomes(ids: string[], active: boolean) {
  const [entries, setEntries] = useState<Record<string, Result>>({});
  const loaded = useRef(new Set<string>());
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!active) return;
    let live = true;
    const queue = ids.filter((id) => isParcelId(id) && !loaded.current.has(id));
    async function next() {
      while (live && queue.length) {
        const id = queue.shift()!;
        let item: Result;
        try {
          item = (await resolveDetail(id)) ?? "missing";
        } catch {
          item = "error";
        }
        if (!live) return;
        loaded.current.add(id);
        setEntries((old) => ({ ...old, [id]: item }));
      }
    }
    // Bound concurrent reads from the compressed parcel index.
    for (let i = 0; i < 3; i++) void next();
    return () => {
      live = false;
    };
  }, [active, ids, attempt]);
  function retry(id: string) {
    loaded.current.delete(id);
    setEntries((old) => {
      const next = { ...old };
      delete next[id];
      return next;
    });
    setAttempt((v) => v + 1);
  }
  return { entries, retry };
}

function SavedHome({
  id,
  entry,
  actions,
  retry,
  pick,
  selected,
  full,
}: {
  id: string;
  entry?: Result;
  actions: HomeActions;
  retry: (id: string) => void;
  pick?: () => void;
  selected: number;
  full: boolean;
}) {
  if (!entry || typeof entry === "string") {
    const [county, apn] = id.split(":");
    const text = counties[county]?.name + " County · APN " + apn;
    return (
      <div className="saved-home unavailable">
        <div role="status">
          <b>{text}</b>
          <span>
            {entry === "missing"
              ? "Outside this snapshot"
              : entry === "error"
                ? "Couldn’t load this parcel"
                : "Loading parcel…"}
          </span>
        </div>
        {entry === "error" && (
          <button className="text-link" onClick={() => retry(id)}>
            Retry
          </button>
        )}
        <SaveHeart home={{ id, street: text }} actions={actions} />
      </div>
    );
  }
  const { home: h, parcel: p } = entry;
  return (
    <div className={"saved-home" + (pick ? " choosing" : "")}>
      <button
        onClick={pick ?? (() => actions.inspect(entry))}
        aria-pressed={pick ? selected !== -1 : undefined}
        disabled={!!pick && full && selected === -1}
      >
        {h ? (
          <>
            <Photo home={h} />
            <div>
              <Price home={h} />
              <Stats home={h} />
              <span>
                {h.street}, {h.city}
              </span>
            </div>
          </>
        ) : (
          <>
            <span className="parcel-icon">
              <MapPinned size={23} />
            </span>
            <div className="saved-place">
              <b>{p.street}</b>
              <small>
                {p.city}, CA {p.zip}
              </small>
              <span>APN {p.apn}</span>
            </div>
          </>
        )}
        {pick && (
          <span aria-hidden className="pick-indicator">
            {["A", "B"][selected]}
          </span>
        )}
      </button>
      {!pick && <SaveHeart home={h ?? p} actions={actions} />}
    </div>
  );
}

export function Saved({
  searches,
  actions,
  onRestore,
  onRemove,
  close,
  onCompare,
  modal,
}: DialogProps) {
  const [tab, choose] = useState(
    actions.saved.length || !searches.length ? "homes" : "searches",
  );
  const [remove, ask] = useState("");
  const { entries, retry } = useSavedHomes(actions.saved, tab === "homes");
  const [picking, setPicking] = useState(
    modal.kind === "saved" && !!modal.picking,
  );
  const [choices, setChoices] = useState<string[]>([]);
  const ready = new Map<string, Detail>();
  for (const id of actions.saved) {
    const entry = entries[id] ?? rentalDetail(id);
    if (entry && typeof entry !== "string") ready.set(id, entry);
  }
  const picked = choices.filter((id) => ready.has(id));
  const selecting = picking && actions.saved.length >= 2;
  function compare() {
    if (!selecting && actions.saved.length > 2) {
      setPicking(true);
      return;
    }
    const [a, b] = selecting
      ? picked.map((id) => ready.get(id))
      : [...ready.values()];
    if (a && b) onCompare([a, b]);
  }
  return (
    <div className="saved-items">
      <h2 id="dialog-title">{selecting ? "Choose two homes" : "Saved"}</h2>
      {!selecting && (
        <div className="saved-tabs">
          <button
            aria-pressed={tab === "homes"}
            onClick={() => choose("homes")}
          >
            Homes ({actions.saved.length})
          </button>
          <button
            aria-pressed={tab === "searches"}
            onClick={() => choose("searches")}
          >
            Searches ({searches.length})
          </button>
        </div>
      )}
      {tab === "homes" && actions.saved.length >= 2 && (
        <div className="compare-cta">
          {selecting && (
            <button
              className="text-link"
              onClick={() => {
                setPicking(false);
                setChoices([]);
              }}
            >
              Cancel
            </button>
          )}
          <button
            className={selecting ? "solid" : "outline"}
            disabled={selecting ? picked.length !== 2 : ready.size < 2}
            onClick={compare}
          >
            <Columns2 size={17} />
            {selecting
              ? "Compare (" + picked.length + "/2)"
              : "Compare districts"}
          </button>
        </div>
      )}
      {tab === "homes" &&
        (actions.saved.length ? (
          actions.saved.map((id) => (
            <SavedHome
              key={id}
              id={id}
              entry={entries[id] ?? rentalDetail(id)}
              actions={actions}
              retry={retry}
              pick={
                selecting
                  ? () =>
                      setChoices(
                        picked.includes(id)
                          ? picked.filter((k) => k !== id)
                          : [...picked, id],
                      )
                  : undefined
              }
              full={picked.length === 2}
              selected={picked.indexOf(id)}
            />
          ))
        ) : (
          <Empty
            icon={<Heart />}
            title="No saved homes yet"
            message="Use the heart on a rental or county property record to save it here."
          >
            <button className="solid" onClick={close}>
              Explore homes
            </button>
          </Empty>
        ))}
      {tab === "searches" &&
        (searches.length ? (
          searches.map((s) => (
            <div className="saved-query" key={s.id}>
              <button onClick={() => onRestore(s)}>
                <span className="large-icon">
                  <Bookmark size={19} />
                </span>
                <span>
                  {s.name}
                  <small>
                    {s.area.label} ·{" "}
                    {s.levels.length
                      ? s.levels
                          .map((l) => levels.find((v) => v.id === l)?.grades)
                          .join(", ")
                      : "Boundaries off"}
                    {s.levels.length > 0 &&
                      (s.outlines === "education"
                        ? " · Education map"
                        : " · Tax areas")}
                  </small>
                </span>
              </button>
              {remove === s.id ? (
                <div>
                  <button className="text-link" onClick={() => ask("")}>
                    Keep
                  </button>
                  <button
                    className="remove"
                    onClick={() => {
                      onRemove(s.id);
                      ask("");
                    }}
                  >
                    Remove
                  </button>
                </div>
              ) : (
                <button
                  className="icon-control"
                  aria-label={"Remove " + s.name}
                  onClick={() => ask(s.id)}
                >
                  <Trash2 size={17} />
                </button>
              )}
            </div>
          ))
        ) : (
          <Empty
            icon={<Bookmark />}
            title="No saved searches"
            message="Save a search to come back to the same map area and filters."
          >
            <button className="solid" onClick={close}>
              Explore the map
            </button>
          </Empty>
        ))}
      <p className="fine-print">Saved on this device.</p>
    </div>
  );
}
