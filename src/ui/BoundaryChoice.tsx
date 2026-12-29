import { useEffect, useId, useRef, useState } from "react";
import { Check, ChevronDown, GraduationCap } from "lucide-react";
import { year } from "../lib/districts.ts";
import { educationMap, type BoundarySource } from "../lib/geography.ts";
import { officials } from "../lib/sources.ts";

interface Props {
  source: BoundarySource;
  onSource: (next: BoundarySource) => void;
}

export function BoundaryOptions({ source, onSource }: Props) {
  return (
    <div
      className="source-options"
      role="group"
      aria-label="Choose a boundary source"
    >
      <button
        aria-pressed={source === "education"}
        onClick={() => onSource("education")}
      >
        <div>
          School districts{" "}
          <small>Department of Education · {educationMap.edition}</small>
        </div>
        {source === "education" && <Check size={17} />}
      </button>
      <button aria-pressed={source === "tax"} onClick={() => onSource("tax")}>
        <div>
          School tax areas <small>Board of Equalization · {year}</small>
        </div>
        {source === "tax" && <Check size={17} />}
      </button>
    </div>
  );
}

export function BoundaryChoice({ source, onSource }: Props) {
  const popover = useId();
  const [open, setOpen] = useState(false);
  const el = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const education = source === "education";
  function close() {
    setOpen(false);
    button.current?.focus({ preventScroll: true });
  }
  useEffect(() => {
    if (!open) return;
    el.current
      ?.querySelector<HTMLElement>("[aria-pressed=true]")
      ?.focus({ preventScroll: true });
    function dismiss(e: Event) {
      if (!el.current?.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", dismiss, true);
    document.addEventListener("focusin", dismiss, true);
    return () => {
      document.removeEventListener("pointerdown", dismiss, true);
      document.removeEventListener("focusin", dismiss, true);
    };
  }, [open]);

  return (
    <div
      className="layer-source"
      ref={el}
      onKeyDown={(e) => {
        if (open && e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          close();
        }
      }}
    >
      <button
        ref={button}
        className="layer-name"
        aria-expanded={open}
        aria-controls={open ? popover : undefined}
        onClick={() => setOpen((v) => !v)}
        title="Change map boundary source"
      >
        <GraduationCap size={20} />
        <span>
          <strong>
            <em>School </em>
            {education ? "districts" : "tax areas"}
          </strong>
          <small>
            <em>{education ? "Education" : "Tax roll"} · </em>
            {education ? educationMap.edition : year}
          </small>
        </span>
        <ChevronDown size={15} />
      </button>
      {open && (
        <div className="source-popover float" id={popover}>
          <h2>Boundary source</h2>
          <BoundaryOptions
            source={source}
            onSource={(next) => {
              onSource(next);
              close();
            }}
          />
          <p>
            Changing the map leaves tax records unchanged. Confirm residence
            with the county education office.
          </p>
          <a
            className="external"
            href={education ? educationMap.source : officials.taxAreas}
            target="_blank"
            rel="noreferrer"
          >
            {education ? "Education map source" : "About state tax areas"}
            <span aria-label="Opens in a new tab">↗</span>
          </a>
        </div>
      )}
    </div>
  );
}
