import { useMemo, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { DistrictMap } from "../map/DistrictMap.tsx";
import {
  allLevels,
  counties,
  formatArea,
  type Assignment,
  type District,
  type Level,
} from "../lib/districts.ts";
import { assignmentFrame } from "../lib/homes.ts";
import type { BoundarySource } from "../lib/geography.ts";

interface Props {
  county: string;
  area: string;
  rows: Assignment[];
  levels: Level[];
  changeLevels: (levels: Level[]) => void;
  source: BoundarySource;
  changeSource: (source: BoundarySource) => void;
  back: () => void;
  profile: (d: District) => void;
}
const empty: never[] = [];

// Keep this state separate from property search. A TRA can be entered
// while reviewing another county's parcel or a comparison.
export function AreaMap({
  county,
  area,
  rows,
  levels,
  changeLevels,
  source,
  changeSource,
  back,
  profile,
}: Props) {
  const [hover, setHover] = useState("");
  const target = useMemo(
    () => assignmentFrame(rows, levels, source),
    [rows, levels, source],
  );
  const all = useMemo(
    () => assignmentFrame(rows, allLevels, source)!,
    [rows, source],
  );
  return (
    <div className="area-preview">
      <header>
        <button className="text-link" onClick={back}>
          <ArrowLeft size={16} />
          Back to tax records
        </button>
        <h2 id="dialog-title">
          {counties[county].name} County · TRA {formatArea(area)}
        </h2>
      </header>
      <div className="area-canvas">
        <DistrictMap
          reference={rows}
          source={source}
          onSource={changeSource}
          list={false}
          detail={null}
          overview
          hideDistrictFocus={false}
          levels={levels}
          onLevels={changeLevels}
          target={target ?? all}
          fallback={target ?? all}
          homes={empty}
          saved={empty}
          hover={hover}
          onHover={setHover}
          hoverDistricts={empty}
          onDistrict={profile}
          expanded={false}
        />
        {!target && (
          <div className="area-empty" role="status">
            {levels.length
              ? "No district listed for these grades"
              : "All grades hidden"}
            <button
              className="text-link"
              onClick={() => changeLevels(allLevels)}
            >
              Show all grades
            </button>
          </div>
        )}
      </div>
      <p>
        This map shows full districts listed for the tax area. It cannot verify
        a property.
      </p>
    </div>
  );
}
