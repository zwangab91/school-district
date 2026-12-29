import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  ArrowLeft,
  ArrowUpRight,
  BookOpen,
  Building2,
  Check,
  ChevronRight,
  Copy,
  FileSearch,
  GraduationCap,
  LandPlot,
  Map as MapIcon,
  Phone,
  School,
  ShieldCheck,
} from "lucide-react";
import {
  districtLinks,
  districtResource,
  placementNote,
  schoolTools,
} from "../lib/enrollment.ts";
import {
  allLevels,
  assignments,
  byLevel,
  counties,
  districtGroup,
  levels,
  span,
  year,
  gradeSources,
  areaCode,
  formatArea,
  type Assignment,
  type District,
} from "../lib/districts.ts";
import {
  indexedCount,
  parcelCount,
  rolls,
  siteSources,
  type Parcel,
} from "../lib/parcels.ts";
import {
  agency,
  boardRecords,
  boundaryContacts,
  boundaryDocuments,
  boundaryRequest,
  countyMap,
  countyPortal,
  currentSchoolYearStart,
  directoryRecord,
  districtSite,
  education,
  lookupForms,
  marinAddress,
  officials,
  parcelRecord,
  schoolYearLabel,
  stateMap,
  stateRecord,
  taxField,
} from "../lib/sources.ts";
import { districtColor } from "../map/areas.ts";
import {
  educationMap,
  educationRecord,
  type BoundarySource,
} from "../lib/geography.ts";
import {
  checkedParcel,
  conflict,
  RecordCheck,
  type Checks,
} from "./RecordCheck.tsx";
import type { StreetExcerpt } from "../lib/streetGuides.ts";
import {
  larkspurGuidance,
  readResidencePage,
  tamalpais,
} from "../lib/residence.ts";
import { AreaMap } from "./AreaMap.tsx";
import { PinNotice, type PinReviews } from "./PinNotice.tsx";
import "../styles/area-map.css";

export function Link({
  url,
  children,
  context,
  className = "external",
}: {
  url: string;
  children: ReactNode;
  context?: string;
  className?: string;
}) {
  return (
    <a className={className} target="_blank" rel="noreferrer" href={url}>
      {children}
      {context && <span className="sr"> {context}</span>}
      <ArrowUpRight size={15} aria-label="Opens in a new tab" />
    </a>
  );
}
export function Stamp({
  className = "",
  label = "County & state tax records",
}: {
  className?: string;
  label?: string;
}) {
  return (
    <div className={"stamp " + className}>
      <ShieldCheck size={17} />
      {label}
    </div>
  );
}

export function EducationLinks({ county }: { county: string }) {
  const { office, url, tool } = education[county];
  return (
    <>
      <Link url={url}>{office}</Link>
      {tool && <Link url={tool.url}>{tool.label}</Link>}
    </>
  );
}

function BoardLink({ county }: { county: string }) {
  return (
    <Link url={boardRecords[county]}>
      {county === "01" ? "Board records request (PDF)" : "County board records"}
    </Link>
  );
}

function BoundaryLinks({ county }: { county: string }) {
  const { url, label, changes } = boundaryContacts[county];
  return (
    <>
      <Link url={url}>{label}</Link>
      {changes && <Link url={changes.url}>{changes.label}</Link>}
      {county === "28" && (
        <Link url={officials.napaHandbook}>Board’s boundary role (PDF)</Link>
      )}
    </>
  );
}

function BoundaryLaw() {
  return (
    <>
      <Link url={officials.educationCode}>Education Code § 2600</Link>
      <Link url={officials.boundaryOrders}>Board orders · § 35765</Link>
    </>
  );
}

function CountyDocuments({ districts }: { districts: District[] }) {
  const entries = districts.flatMap((d) => {
    const files = boundaryDocuments(d);
    return files ? [{ d, files }] : [];
  });
  if (!entries.length) return null;
  return (
    <section className="county-documents">
      <h3>Marin County boundary records</h3>
      <p>
        The county education office publishes these descriptions and maps. Ask
        the office about later changes.
      </p>
      {entries.map(({ d, files }) => (
        <div key={d.code}>
          <Link url={files.office}>{d.name}</Link>
          <div className="record-links">
            <Link url={files.description} context={"for " + d.name}>
              Boundary description (PDF)
            </Link>
            <Link url={files.map} context={"for " + d.name}>
              District map (PDF)
            </Link>
          </div>
          {d.cds === "2165318" && (
            <p>The county files use the former name Dixie School District.</p>
          )}
          {d.cds === "2165466" && (
            <p>
              Page 20a of the May 2003 scan names San Rafael and Dixie, now
              Miller Creek.
            </p>
          )}
          {d.cds === tamalpais.cds && (
            <p>
              Page 21a of the May 2003 scan lists ten elementary districts,
              including Ross Valley.
            </p>
          )}
          {d.cds === "2165367" && (
            <p>The description uses the name Larkspur School District.</p>
          )}
          {(d.cds === "2165342" || d.cds === "2173361") && (
            <p>Check the Marin County portion of this joint district here.</p>
          )}
        </div>
      ))}
    </section>
  );
}

function RequestText({ parcel }: { parcel: Parcel }) {
  const [current] = useState(() => currentSchoolYearStart());
  const [start, setStart] = useState(current);
  const request = boundaryRequest(parcel, start);
  return (
    <>
      <label className="form-field request-year">
        School year for this request
        <select
          value={start}
          onChange={(e) => setStart(Number(e.target.value))}
        >
          {[-1, 0, 1, 2].map((offset) => (
            <option key={offset} value={current + offset}>
              {schoolYearLabel(current + offset)}
              {offset === 0 && " · Current"}
            </option>
          ))}
        </select>
      </label>
      <p>Only the draft changes. The map and tax records keep their dates.</p>
      <RequestCopy key={request} request={request} />
    </>
  );
}

function RequestCopy({ request }: { request: string }) {
  const [copy, setCopy] = useState<"new" | "copied" | "manual">("new");
  return (
    <>
      <p className="request">{request}</p>
      <div className="record-links">
        <button
          className="text-link"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(request);
              setCopy("copied");
            } catch {
              setCopy("manual");
            }
          }}
        >
          {copy === "copied" ? <Check size={15} /> : <Copy size={15} />}
          <span aria-live="polite">
            {copy === "copied" ? "Copied" : "Copy request"}
          </span>
        </button>
        <Link url={officials.schoolYear}>School year dates · § 37200</Link>
      </div>
      {copy === "manual" && (
        <p role="status">Select the text above to copy the request.</p>
      )}
      <p>Leave out student details. Nestline doesn’t send the request.</p>
    </>
  );
}

function RequestContacts({ county }: { county: string }) {
  return (
    <>
      <div className="record-links">
        <BoundaryLinks county={county} />
      </div>
      <p>{boundaryContacts[county].hint}</p>
    </>
  );
}

function BoardRecords({ county }: { county: string }) {
  return (
    <>
      <p>
        Committee proposals can change. Check the final boundary order and
        effective date with the county board of supervisors.
      </p>
      <div className="record-links">
        <BoardLink county={county} />
        <BoundaryLaw />
      </div>
      <details>
        <summary>When does a boundary change take effect?</summary>
        <p>
          A reorganization generally takes effect on July 1 of the year after
          the board issues its order. Exceptions apply. Check the effective date
          for your address with the county.
        </p>
        <div className="record-links">
          <Link url={officials.completion}>Completion · § 35530</Link>
          <Link url={officials.effectiveDate}>Effective date · § 35534</Link>
          <Link url={officials.orderEvidence}>Legal effect · § 35766</Link>
        </div>
        <p>
          For changes that require a state filing, you can also ask the county
          assessor or the State Board of Equalization for the original filing,
          including the legal description and map.
        </p>
        <div className="record-links">
          <Link url={officials.filingContents}>Filing contents · § 54901</Link>
          <Link url={officials.filingOffices}>Where filed · § 54902</Link>
          <Link url={officials.boeRecords}>State records request</Link>
        </div>
      </details>
      <details>
        <summary>Residency and enrollment rules</summary>
        <p>
          California generally bases school attendance on where a parent or
          guardian lives. Exceptions apply. Ask the district which records it
          accepts for your situation.
        </p>
        <div className="record-links">
          <Link url={officials.residency}>Residence · § 48200</Link>
          <Link url={officials.residencyExceptions}>Exceptions · § 48204</Link>
          <Link url={officials.residencyEvidence}>Evidence · § 48204.1</Link>
        </div>
      </details>
    </>
  );
}

function BoundaryCheck({ parcel: p }: { parcel: Parcel }) {
  return (
    <div className="boundary-check">
      <h3>Confirm the district of residence</h3>
      <p>
        {p.area ? "These tax records don’t establish the legal boundary. " : ""}
        Ask the county superintendent to check this parcel against the boundary
        description on file.
      </p>
      {p.county === "43" && (
        <p>
          Santa Clara’s education office directs families to the Assessor for a
          parcel lookup and to the district for school placement.
        </p>
      )}
      <div className="record-links">
        <EducationLinks county={p.county} />
      </div>
      <details>
        <summary>What to ask the county</summary>
        <RequestText parcel={p} />
        <RequestContacts county={p.county} />
        <BoardRecords county={p.county} />
      </details>
    </div>
  );
}

// Keep the legal record route available for every county, even when
// the property has no TRA or a live check disagrees with the snapshot.
export function ResidenceCheck({
  parcel: p,
  checks,
  pins,
}: {
  parcel: Parcel;
  checks: Checks;
  pins: PinReviews;
}) {
  const county = p.county;
  const mismatch = conflict(checks.ledger, p);
  return (
    <div className="boundary-check residence-check">
      <Stamp label={counties[county].name + " County"} />
      <h2 id="dialog-title">Confirm district of residence</h2>
      <div className="residence-site">
        <strong>
          {p.street}, {p.city}, CA {p.zip}
        </strong>
        <div className="record-links">
          <span>APN {p.apn}</span>
          <CopyAPN parcel={p} />
          <Link url={countyPortal(p)}>
            {county === "43"
              ? "Assessor property search"
              : "County property records"}
          </Link>
        </div>
      </div>
      <PinNotice parcel={checkedParcel(checks.ledger, p)} reviews={pins} />
      {mismatch && (
        <p className="conflict-note">
          The agency records differ. Check the address and parcel number with
          the county before using them.
        </p>
      )}
      <section>
        <h3>Check the address</h3>
        <p>
          {county === "43"
            ? "Santa Clara’s education office directs families to the Assessor for parcel details and to the school district for placement."
            : "Check the full street address, unit and parcel number. For placement, contact the school district."}
        </p>
        <div className="record-links">
          <EducationLinks county={county} />
        </div>
      </section>
      <section>
        <h3>Request the official boundary</h3>
        <p>
          Tax records and maps can differ from legal boundaries. Ask the county
          superintendent to confirm the district for each grade at this address.
        </p>
        <RequestContacts county={county} />
        <details>
          <summary>Preview and copy a request</summary>
          <RequestText parcel={p} />
        </details>
      </section>
      <section>
        <h3>Review the legal record</h3>
        <BoardRecords county={county} />
      </section>
      {county === "21" && !mismatch && (
        <ResidenceReference key={p.id} parcel={p} details />
      )}
    </div>
  );
}

function PlacementNote({ d }: { d: District }) {
  const note = placementNote(d.cds);
  return note ? <p>{note}</p> : null;
}
function EnrollmentLink({ d }: { d: District }) {
  const tool = districtResource(d.cds);
  return (
    <Link url={tool?.url ?? districtSite(d)}>
      {tool?.label ?? "District website"}
    </Link>
  );
}
export function GuideLink({
  url,
  label,
  excerpt,
}: {
  url: string;
  label: string;
  excerpt?: StreetExcerpt;
}) {
  const link = <Link url={url}>{label}</Link>;
  if (!excerpt) return link;
  return (
    <div className={"guide-reference" + (excerpt.caution ? " caution" : "")}>
      {link}
      <span>
        {excerpt.caution ? "Guide exception" : "Printed range"} · {excerpt.zip}
      </span>
      <strong>{excerpt.text}</strong>
    </div>
  );
}
function SchoolLinks({
  district,
  parcel,
}: {
  district: District;
  parcel?: Parcel;
}) {
  return schoolTools(district, parcel).map((tool) => (
    <GuideLink key={tool.url} {...tool} />
  ));
}
export function GradeRows({ rows }: { rows: Assignment[] }) {
  const gap = levels.some((level) =>
    byLevel(rows, level.id).some((part) => !part.district),
  );
  return (
    <div className="grade-rows">
      {levels.map((level) => (
        <div className="grade-row" key={level.id}>
          <div>
            <strong>{level.name}</strong>
            <small>Grades {level.grades}</small>
          </div>
          <div className="grade-names">
            {byLevel(rows, level.id).map((part) => {
              const d = part.district;
              const split = span(part.range) !== level.grades;
              const prefix = split ? span(part.range) + " · " : "";
              if (!d)
                return (
                  <span key="missing" className="muted">
                    {prefix}No confirmed entry
                  </span>
                );
              const { text } = districtColor(d);
              return (
                <a
                  key={d.code}
                  className="grade-name"
                  style={{ color: text }}
                  href={directoryRecord(d)}
                  target="_blank"
                  rel="noreferrer"
                  title={d.name + " · California School Directory"}
                >
                  <GraduationCap size={18} />
                  <span>
                    {prefix}
                    {d.name}
                  </span>
                  <ArrowUpRight size={14} />
                </a>
              );
            })}
          </div>
        </div>
      ))}
      {gap && (
        <p className="grade-gap">
          This tax area doesn’t list an active district for every grade. Ask the
          county education office about the missing grades.
        </p>
      )}
    </div>
  );
}
function ContactRows({
  rows,
  parcel,
}: {
  rows: Assignment[];
  parcel?: Parcel;
}) {
  return rows.map(({ district: d, range }) => (
    <div key={d.code} className="contact-row">
      <span>
        {d.name} <small>· {span(range)}</small>
      </span>
      <PlacementNote d={d} />
      <div>
        <EnrollmentLink d={d} />
        <SchoolLinks district={d} parcel={parcel} />
        {d.phone && (
          <a
            className="phone"
            href={"tel:+1" + d.phone.replace(/\D/g, "").slice(0, 10)}
          >
            <Phone size={13} />
            {d.phone}
          </a>
        )}
      </div>
    </div>
  ));
}

export function Contacts({ parcel }: { parcel: Parcel }) {
  const rows = parcel.assignments;
  const [copied, setCopied] = useState<"initial" | "copied" | "manual">(
    "initial",
  );
  const address =
    parcel.street +
    ", " +
    parcel.city +
    ", CA" +
    (parcel.zip ? " " + parcel.zip : "");
  const hasGuide = rows.some(({ district }) =>
    schoolTools(district).some((t) => t.label === "Street guide"),
  );
  return (
    <div className="contacts">
      <div className="section-title">
        <h3>Confirm school placement</h3>
        <button
          className="text-link"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(address);
              setCopied("copied");
            } catch {
              setCopied("manual");
            }
          }}
        >
          {copied === "copied" ? <Check size={15} /> : <Copy size={15} />}
          <span aria-live="polite">
            {copied === "copied" ? "Address copied" : "Copy address"}
          </span>
        </button>
      </div>
      {copied === "manual" && (
        <p className="copy-address" role="status">
          Select to copy · <span>{address}</span>
        </p>
      )}
      <p>
        Use the district’s tools to check your address for the year you plan to
        enroll. Ask the district about school assignment and available seats.
        {hasGuide &&
          " In a street guide, check the number range and side of the street."}
      </p>
      <ContactRows rows={rows} parcel={parcel} />
    </div>
  );
}

function StateEntry({
  county,
  area,
  recordYear = year,
}: {
  county: string;
  area: string;
  recordYear?: number;
}) {
  const rows = assignments(county, area);
  return (
    <>
      <p>
        Find <strong>{area}</strong> in the California Board of Equalization’s{" "}
        {recordYear} table for {counties[county].name} County. Compare district
        codes as well as names.
      </p>
      <ul className="record-lines">
        {rows.map(({ district: d }) => (
          <li key={d.code}>
            <span>
              {d.code.slice(2)} · {d.raw}
            </span>
            <b>
              {d.kind === "high"
                ? "High"
                : d.kind === "unified"
                  ? "Unified"
                  : "Elementary"}
            </b>
          </li>
        ))}
      </ul>
      <div className="record-links">
        <Link url={stateRecord(county, area, recordYear)}>
          State district rows
        </Link>
        <Link url={countyMap(county)}>{year} tax area map</Link>
        {recordYear !== year && (
          <Link url={stateRecord(county, area, year)}>{year} cross-check</Link>
        )}
      </div>
    </>
  );
}

function GradeSources({ rows }: { rows: Assignment[] }) {
  const seen = new Set<string>();
  return (
    <>
      <p>
        The tax table identifies districts. Grade ranges come from the
        California School Directory and local agencies. The directory can
        include grades served by charter and alternative programs.
      </p>
      {rows.map(({ district: d }) => {
        const source = gradeSources[d.cds];
        const show = source && !seen.has(source);
        if (source) seen.add(source);
        return (
          <div className="record-links" key={d.code}>
            <Link url={directoryRecord(d)}>{d.name}</Link>
            <Link url={educationRecord(d.cds)} context={"for " + d.name}>
              {educationMap.edition} boundary record
            </Link>
            {show && <Link url={source}>Local grade information</Link>}
          </div>
        );
      })}
    </>
  );
}

function CopyAPN({ parcel }: { parcel: Parcel }) {
  // Keep the official string representation, including leading zeros and
  // suffixes. The Marin bill form asks for the eight digits without dashes.
  const marin = parcel.county === "21";
  const value = marin ? parcel.apn.replaceAll("-", "") : parcel.apn;
  const [result, setResult] = useState<{ value: string; copied: boolean }>();
  const current = result?.value === value ? result : undefined;
  return (
    <>
      <button
        className="text-link copy-apn"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(value);
            setResult({ value, copied: true });
          } catch {
            setResult({ value, copied: false });
          }
        }}
      >
        {current?.copied ? <Check size={15} /> : <Copy size={15} />}
        <span aria-live="polite">
          {current?.copied
            ? "APN copied"
            : "Copy APN" + (marin ? " " + parcel.apn : "")}
        </span>
      </button>
      {current && !current.copied && (
        <p className="manual-apn" role="status">
          Select and copy the APN · <strong>{value}</strong>
        </p>
      )}
    </>
  );
}

function ResidenceReference({
  parcel,
  details,
}: {
  parcel: Parcel;
  details?: boolean;
}) {
  const [match, setMatch] =
    useState<Awaited<ReturnType<typeof readResidencePage>>>();
  const exception = useMemo(() => larkspurGuidance(parcel), [parcel]);
  useEffect(() => {
    if (exception) return;
    let current = true;
    void readResidencePage(parcel).then((ref) => {
      if (current) setMatch(ref);
    });
    return () => {
      current = false;
    };
  }, [parcel, exception]);
  if (exception)
    return (
      <div className="residence-reference">
        <h3>
          <BookOpen size={17} />
          Check a boundary exception
        </h3>
        <p>
          Tamalpais Union High’s guide names {exception.name} in its Larkspur
          Landing and Drakes Cove exception.{" "}
          {exception.suffix && "The county adds “N” to the street name. "}
          Confirm the full address with San Rafael City Schools.
        </p>
        <div className="record-links">
          <Link url={exception.document}>District exception (PDF)</Link>
          <Link url={exception.contact}>San Rafael boundaries</Link>
        </div>
        {details && (
          <>
            <p>
              A street name alone cannot establish the district. Ask
              Larkspur–Corte Madera to check house numbers for elementary and
              middle grades.
            </p>
            <div className="record-links">
              <Link url={exception.publisher}>Tamalpais registration</Link>
              <Link url={exception.streetList}>
                Larkspur–Corte Madera street list
              </Link>
            </div>
          </>
        )}
      </div>
    );
  if (!match) return null;
  return (
    <>
      <div className="residence-reference">
        <h3>
          <BookOpen size={17} /> Ross Valley School District
        </h3>
        <p>
          The district’s October 2026 residence list includes {parcel.street},{" "}
          {parcel.city}. Confirm current boundaries with the county.
        </p>
        <div className="record-links">
          <Link url={match.url}>Residence list · p. {match.page}</Link>
          <Link url={match.source}>District boundary guidance</Link>
          <Link url={match.instructions}>Registration guidance</Link>
        </div>
        {!details && (
          <details className="residence-high">
            <summary>High school boundary records</summary>
            <p>
              Marin’s description for Tamalpais Union High names Ross Valley on
              page 21a. The county scan dates to May 2003. Ask about later
              changes.
            </p>
            <div className="record-links">
              <Link url={boundaryDocuments(tamalpais)!.description}>
                County description (PDF)
              </Link>
              <Link url={districtLinks[tamalpais.cds]}>
                Tamalpais registration
              </Link>
            </div>
          </details>
        )}
      </div>
      {details && <CountyDocuments districts={[match.issuer, tamalpais]} />}
    </>
  );
}

export function MarinGuide({
  parcel,
  manual,
  problem,
}: {
  parcel: Parcel;
  manual: () => void;
  problem: boolean;
}) {
  return (
    <>
      {problem ? (
        <p className="conflict-note">
          The county records differ. Check the address and APN with Marin
          County.
        </p>
      ) : (
        <ResidenceReference key={parcel.id} parcel={parcel} />
      )}
      <MarinTaxLookup parcel={parcel} manual={manual} />
    </>
  );
}

function MarinTaxLookup({
  parcel,
  manual,
}: {
  parcel: Parcel;
  manual: () => void;
}) {
  return (
    <div className="marin-guide">
      <p>
        Marin’s address file doesn’t include tax areas. Find the six-digit tax
        rate area in section 3 of your county bill.
      </p>
      <div className="record-links">
        <CopyAPN parcel={parcel} />
        <Link url={officials.marinBill}>Open county bill lookup</Link>
      </div>
      <button className="outline wide" onClick={manual}>
        <FileSearch size={16} />
        Look up a tax rate area
      </button>
    </div>
  );
}

function MarinProof({
  parcel: p,
  manual,
  checks,
}: {
  parcel: Parcel;
  manual: () => void;
  checks: Checks;
}) {
  return (
    <div className="evidence">
      <Stamp label="County property records" />
      <h2 id="dialog-title">Verify Marin County records</h2>
      <p className="lead">
        {p.street}, {p.city}, CA {p.zip}
      </p>
      <RecordCheck parcel={p} checks={checks} />
      {!conflict(checks.ledger, p) && (
        <ResidenceReference key={p.id} parcel={p} details />
      )}
      <BoundaryCheck parcel={p} />
      <h3 className="proof-heading">Trace the tax records</h3>
      <ol className="proof">
        <li>
          <h4>Check the address and parcel</h4>
          <p>
            Compare <strong>{p.apn}</strong> in the two county records. Look for{" "}
            <code>PropID</code> on the primary address row and{" "}
            <code>Prop_ID</code> on the parcel.
          </p>
          <div className="record-links">
            <Link url={marinAddress(p.apn)}>Address row</Link>
            <Link url={parcelRecord(p)}>Parcel row</Link>
          </div>
        </li>
        <li>
          <h4>Check the county bill</h4>
          <p>
            Use your current secured bill. Check the APN in section 1 and
            property address in section 4. The county asks you to review its
            terms before viewing a bill.
          </p>
          <div className="record-links">
            <Link url={officials.marinGuide}>Bill guide</Link>
            <Link url={officials.marinAssessor}>Ask the Assessor</Link>
          </div>
          <MarinTaxLookup parcel={p} manual={manual} />
        </li>
      </ol>
      <p className="fine-print">
        County records retrieved {siteSources["21"].fetched}. Entering a tax
        area shows its state records and boundary documents. It cannot confirm
        this property’s district.
      </p>
    </div>
  );
}

export function Record({
  parcel,
  checks,
  pins,
  manual,
}: {
  parcel: Parcel;
  checks: Checks;
  pins: PinReviews;
  manual: () => void;
}) {
  if (parcel.county === "21")
    return <MarinProof parcel={parcel} manual={manual} checks={checks} />;
  const p = checkedParcel(checks.ledger, parcel);
  const site = siteSources[p.county];
  const roll = rolls[p.county] ?? { ...site, year };
  const problem = conflict(checks.ledger, p);
  return (
    <div className="evidence">
      <Stamp />
      <h2 id="dialog-title">Verify school districts</h2>
      <p className="lead">
        {p.street}, {p.city}, CA {p.zip}
      </p>
      <PinNotice parcel={p} reviews={pins}>
        <div className="record-links">
          <Link url={educationMap.source}>
            Education map · {educationMap.edition}
          </Link>
          <Link url={stateMap(p.county)}>Tax map · {year}</Link>
        </div>
      </PinNotice>
      {p.area && !problem && <GradeRows rows={p.assignments} />}
      <RecordCheck parcel={p} checks={checks} />
      <BoundaryCheck parcel={p} />
      <h3 className="proof-heading">
        {problem && !site
          ? "Check the saved snapshot"
          : "Trace the tax records"}
      </h3>
      <ol className="proof">
        {p.county === "07" ? (
          <li>
            <h4>Contra Costa County Treasurer-Tax Collector</h4>
            <p>
              Find <strong>{p.apn}</strong> under “Property and bill
              identification”. Compare the address, bill year and tax rate area
              {p.area ? " " + String(Number(p.area)) : ""}. The public bill
              includes financial details.
            </p>
            <div className="record-links">
              <Link url={parcelRecord(p)}>Open county bill</Link>
              <Link url={officials.contraCostaGuide}>How to read the bill</Link>
              {!p.area && (
                <button className="text-link" onClick={manual}>
                  Look up a tax rate area
                </button>
              )}
            </div>
            <p>
              The Assessor’s November file identifies the address and APN. Only
              the bill supplies a tax rate area for this check.
            </p>
            <div className="record-links">
              <Link url={site.directory}>Assessor parcel files</Link>
              <Link url={countyPortal(p)}>County property records</Link>
              <CopyAPN parcel={p} />
            </div>
          </li>
        ) : (
          <li>
            <h4>{p.county === "41" ? roll.name : agency[p.county].name}</h4>
            <p>
              Match parcel <strong>{p.apn}</strong> to tax rate area{" "}
              <strong>{formatArea(p.area)}</strong>. The county lists it under{" "}
              <code>{taxField[p.county]}</code>.
            </p>
            {p.county === "01" && (
              <p>Pad both parts to three digits, then join them in order.</p>
            )}
            {p.county === "38" && (
              <p>
                This parcel comes from San Francisco’s closed 2025 roll. Its tax
                area has the same district in both state tables.
              </p>
            )}
            {p.county === "41" && (
              <p>
                Open the Active Parcels ZIP and find this APN in the DBF table.
                Compare <code>SITUS_ADDR</code> and <code>TRA</code>. The county
                updates the file daily and omits ZIP codes.
              </p>
            )}
            <div className="record-links">
              <Link url={parcelRecord(p)}>
                {p.county === "41"
                  ? "Active Parcels ZIP (≈46 MB)"
                  : "County parcel row"}
              </Link>
              {p.county === "41" && (
                <Link url={officials.sanMateoFiles}>County download page</Link>
              )}
              <Link url={countyPortal(p)}>County lookup</Link>
              <CopyAPN parcel={p} />
            </div>
          </li>
        )}
        {p.area && (
          <li>
            <h4>Tax rate area {p.area}</h4>
            {problem ? (
              <div className="record-links">
                <Link url={stateRecord(p.county, p.area, roll.year)}>
                  State district rows
                </Link>
                {roll.year !== year && (
                  <Link url={stateRecord(p.county, p.area, year)}>
                    {year} cross-check
                  </Link>
                )}
              </div>
            ) : (
              <StateEntry
                county={p.county}
                area={p.area}
                recordYear={roll.year}
              />
            )}
            <div className="record-links">
              <Link url={officials.taxAreas}>How the state uses tax areas</Link>
            </div>
          </li>
        )}
        {p.area && !problem && (
          <li>
            <h4>District names and grades</h4>
            <GradeSources rows={p.assignments} />
          </li>
        )}
      </ol>
      {p.area && !problem && <Contacts parcel={p} />}
      <p className="fine-print">
        {site ? "Assessor addresses" : "County records"} retrieved{" "}
        {roll.fetched}. If the property has changed or a source differs, confirm
        with the county before relying on this result.
      </p>
      {p.county === "49" && <SonomaNotice />}
    </div>
  );
}

export function DistrictProfile({
  d: selected,
  source,
  onChoose,
}: {
  d: District;
  source: BoundarySource;
  onChoose: () => void;
}) {
  const { records, countyNames } = districtGroup(selected);
  const [code, setCode] = useState(selected.code);
  const d = records.find((r) => r.code === code) ?? selected;
  const color = districtColor(d);
  const outside = !Object.hasOwn(counties, d.cds.slice(0, 2));
  return (
    <div className="district-profile">
      <span
        className="large-icon"
        style={{ background: color.light, color: color.text }}
      >
        <GraduationCap />
      </span>
      <h2 id="dialog-title">{d.name}</h2>
      <p className="lead">
        {countyNames} ·{" "}
        {d.kind === "high"
          ? "High school"
          : d.kind === "unified"
            ? "Unified"
            : "Elementary"}{" "}
        district
      </p>
      <div className="pill-row">
        {d.ranges.map((range) => (
          <span key={range.join("-")}>Grades {span(range)}</span>
        ))}
      </div>
      <p>
        {d.ranges.length > 1 ? "Grade coverage varies by tax rate area. " : ""}
        {outside &&
          "Grades and records are for the " +
            counties[d.county].name +
            " County portion. "}
        {source === "education"
          ? "The map shows California’s " +
            educationMap.edition +
            " education boundaries. "
          : "The map follows school tax areas. "}
        Check the district of residence with the county education office before
        relying on a boundary.
      </p>
      <button className="solid wide" onClick={onChoose}>
        Show district on map
        <ChevronRight size={17} />
      </button>
      <h3>District and enrollment</h3>
      <PlacementNote d={d} />
      <div className="link-stack">
        <EnrollmentLink d={d} />
        <SchoolLinks district={d} />
        {gradeSources[d.cds] &&
          gradeSources[d.cds] !== districtLinks[d.cds] &&
          !schoolTools(d).some((t) => t.url === gradeSources[d.cds]) &&
          gradeSources[d.cds] !== boundaryDocuments(d)?.office && (
            <Link url={gradeSources[d.cds]}>Local grade information</Link>
          )}
        <Link url={directoryRecord(d)}>California School Directory</Link>
        {d.phone && (
          <a
            className="phone"
            href={"tel:+1" + d.phone.replace(/\D/g, "").slice(0, 10)}
          >
            <Phone size={15} />
            {d.phone}
          </a>
        )}
      </div>
      <h3>County and state records</h3>
      {records.length > 1 && (
        <label className="form-field">
          County of the property
          <select value={d.code} onChange={(e) => setCode(e.target.value)}>
            {records.map((r) => (
              <option value={r.code} key={r.code}>
                {counties[r.county].name} County
              </option>
            ))}
          </select>
        </label>
      )}
      <CountyDocuments districts={[d]} />
      <div className="link-stack">
        <div className="record-links">
          <Link url={educationMap.source}>
            Education map · {educationMap.edition}
          </Link>
          <Link url={educationRecord(d.cds)}>District boundary record</Link>
        </div>
        <EducationLinks county={d.county} />
        <BoundaryLinks county={d.county} />
        <BoardLink county={d.county} />
        <div className="record-links">
          <Link url={countyMap(d.county)}>State tax area map</Link>
          <Link url={stateMap(d.county)}>State tax area data</Link>
        </div>
      </div>
      <p className="fine-print">
        BOE district {d.code.slice(2)} · {d.raw}
        <br />
        State education directory code {d.cds}
      </p>
    </div>
  );
}

function CountySelect({
  value,
  choose,
}: {
  value: string;
  choose: (n: string) => void;
}) {
  return (
    <label className="form-field">
      County
      <select value={value} onChange={(e) => choose(e.target.value)}>
        {Object.entries(counties)
          .sort((a, b) => a[1].name.localeCompare(b[1].name))
          .map(([c, d]) => (
            <option key={c} value={c}>
              {d.name}
            </option>
          ))}
      </select>
    </label>
  );
}
function SonomaNotice() {
  return (
    <p className="fine-print">
      © County of Sonoma. Selected, reformatted and indexed records include
      derived display points. No warranties or endorsement.{" "}
      <Link url={officials.sonomaTerms}>County terms</Link>{" "}
      <Link url={officials.sonomaLicense}>CC BY-SA 3.0 US</Link>
    </p>
  );
}
export function Sources({
  initial = "43",
  manual,
}: {
  initial?: string;
  manual: (c: string) => void;
}) {
  const [c, setCounty] = useState(initial);
  const roll = rolls[c];
  const site = siteSources[c];
  return (
    <div className="sources">
      <span className="large-icon">
        <ShieldCheck />
      </span>
      <h2 id="dialog-title">Data sources</h2>
      <p className="lead">
        Explore district boundaries and school tax records. Confirm legal
        boundaries with the county and school placement with the district.
      </p>
      <div className="source-grid">
        <div>
          <GraduationCap />
          <div>
            <h3>California Department of Education</h3>
            <p>
              The education map shows boundaries for {educationMap.edition}.
              Grade ranges use state and local records. Changing the map never
              changes a property’s tax record.
            </p>
            <div className="record-links">
              <Link url={educationMap.source}>School district areas</Link>
            </div>
          </div>
        </div>
        <div>
          <Building2 />
          <div>
            <h3>County parcel records</h3>
            <p>
              We match the parcel’s ID and tax rate area (TRA). An address pin,
              ZIP code or listing can’t establish the district.
            </p>
          </div>
        </div>
        <div>
          <LandPlot />
          <div>
            <h3>California Board of Equalization</h3>
            <p>
              The state lists school districts for each TRA. We combine those
              areas on the map as a guide. The state says these lines are for
              tax assessment and can differ from legal district boundaries.
            </p>
            <div className="record-links">
              <Link url={officials.taxAreas}>State guidance on tax areas</Link>
            </div>
          </div>
        </div>
        <div>
          <School />
          <div>
            <h3>Legal boundaries and enrollment</h3>
            <p>
              The county superintendent keeps the boundary descriptions recorded
              by the board of supervisors. For a school assignment, contact the
              district’s enrollment office.
            </p>
            <div className="record-links">
              <BoundaryLaw />
              <Link url={officials.directory}>State directory</Link>
            </div>
          </div>
        </div>
      </div>
      <section className="source-coverage">
        <h3>Bay Area coverage</h3>
        <p>
          Search {indexedCount.toLocaleString("en-US")} records across all nine
          counties. Seven counties have {parcelCount.toLocaleString("en-US")}{" "}
          parcels with a tax area. Contra Costa offers an on-demand bill check.
          Marin requires a manual check.
        </p>
        <CountySelect value={c} choose={setCounty} />
        <div className="roll-info">
          {roll ? (
            <>
              <h4>{c === "41" ? roll.name : agency[c].name}</h4>
              <p>
                {roll.accepted.toLocaleString("en-US")} parcels · Retrieved{" "}
                {roll.fetched}
              </p>
            </>
          ) : site ? (
            <>
              <h4>{site.name}</h4>
              <p>
                {site.accepted.toLocaleString("en-US")} addresses · Retrieved{" "}
                {site.fetched}
              </p>
              <p>
                {c === "21"
                  ? "Marin’s files identify the address and parcel only. Use section 3 of the county bill to look up the tax area."
                  : "The Assessor file omits tax areas. Choose a property to check its current county bill against the " +
                    year +
                    " state table."}
              </p>
            </>
          ) : (
            <p>
              Address search is unavailable in {counties[c].name} County. Get
              the tax rate area from the county or a tax bill, then check it
              here.
            </p>
          )}
          <div className="link-stack">
            <EducationLinks county={c} />
            <BoundaryLinks county={c} />
            <BoardLink county={c} />
            <Link url={countyPortal({ county: c })}>
              County property records
            </Link>
            {lookupForms[c].referral && (
              <Link url={lookupForms[c].referral}>
                County lookup instructions
              </Link>
            )}
            {site && c === "07" && (
              <Link url={site.directory}>Assessor parcel files</Link>
            )}
            {c === "21" && (
              <>
                <Link url={site.directory}>County addresses and terms</Link>
                <Link url={site.parcelDirectory!}>
                  County parcels and terms
                </Link>
                <Link url={officials.marinBill}>Bill lookup</Link>
                <Link url={officials.marinGuide}>How to read the bill</Link>
                <Link url={officials.marinAssessor}>
                  Ask the Assessor about a tax rate area
                </Link>
              </>
            )}
            {c === "07" && (
              <>
                <Link url={officials.contraCostaGuide}>
                  How to read the bill
                </Link>
                <Link url={officials.contraCostaTerms}>
                  County data disclaimer
                </Link>
              </>
            )}
            {roll && (
              <Link url={c === "41" ? officials.sanMateoFiles : roll.url}>
                County data source
              </Link>
            )}
            <Link url={countyMap(c)}>{year} state tax area map</Link>
            <Link url={stateMap(c)}>Tax area data and tables</Link>
          </div>
          {c === "38" && (
            <p>
              San Francisco uses the closed 2025 roll. A district appears only
              when the 2025 and 2026 state entries agree.
            </p>
          )}
          {(c === "01" || c === "28" || c === "41") && (
            <p>
              The county publishes a current snapshot without a year on each
              parcel. We match the December 2026 snapshot to the 2026 state
              table.
            </p>
          )}
          {c === "49" && <SonomaNotice />}
          <button className="outline wide" onClick={() => manual(c)}>
            <FileSearch size={16} />
            Look up a tax rate area
          </button>
        </div>
      </section>
      <p className="fine-print">
        We leave gaps where a record is missing or ambiguous. Rental details
        come separately from property managers.
      </p>
      <p className="fine-print">
        Street map from <Link url="https://protomaps.com">Protomaps</Link> and{" "}
        <Link url="https://www.openstreetmap.org/copyright">
          © OpenStreetMap contributors
        </Link>
        . Place names and ZIP areas from the{" "}
        <Link url={officials.gazetteer}>Census Gazetteer</Link> help position
        the map only. <Link url={officials.sonomaTerms}>County of Sonoma</Link>{" "}
        records adapted under{" "}
        <Link url={officials.sonomaLicense}>CC BY-SA 3.0 US</Link>.
      </p>
    </div>
  );
}

export function AreaLookup({
  initial = "43",
  source,
  onDistrict,
  conflicts,
}: {
  initial?: string;
  source: BoundarySource;
  onDistrict: (d: District) => void;
  conflicts: Set<string>;
}) {
  const [c, choose] = useState(initial);
  const [area, setArea] = useState("");
  const [done, submit] = useState(false);
  const [preview, showMap] = useState(false);
  const [profile, setProfile] = useState<District>();
  const [mapSource, changeSource] = useState(source);
  const [bands, changeLevels] = useState(allLevels);
  const mapPage = useRef<HTMLDivElement>(null);
  const outcome = useRef<HTMLElement>(null);
  const code = areaCode(area);
  const problem = conflicts.has(c + ":" + code);
  const rows = useMemo(
    () => (problem ? [] : assignments(c, code)),
    [problem, c, code],
  );
  const mapped = preview && done && rows.length > 0;
  useEffect(() => {
    if (mapped) {
      mapPage.current?.closest("dialog")?.scrollTo(0, 0);
      mapPage.current?.querySelector("button")?.focus({ preventScroll: true });
    } else if (done) {
      outcome.current?.focus({ preventScroll: true });
      outcome.current?.scrollIntoView({ block: "start" });
    }
  }, [done, mapped, profile]);
  if (mapped)
    return (
      <div
        ref={mapPage}
        onKeyDown={(event) => {
          if (event.key !== "Escape" || event.defaultPrevented) return;
          event.preventDefault();
          event.stopPropagation();
          if (profile) setProfile(undefined);
          else showMap(false);
        }}
      >
        {profile ? (
          <>
            <button
              className="text-link area-back"
              onClick={() => setProfile(undefined)}
            >
              <ArrowLeft size={16} />
              Back to area map
            </button>
            <DistrictProfile
              d={profile}
              source={mapSource}
              onChoose={() => onDistrict(profile)}
            />
          </>
        ) : (
          <AreaMap
            county={c}
            area={code}
            rows={rows}
            levels={bands}
            changeLevels={changeLevels}
            source={mapSource}
            changeSource={changeSource}
            back={() => showMap(false)}
            profile={setProfile}
          />
        )}
      </div>
    );
  return (
    <div className="lookup">
      <span className="large-icon">
        <BookOpen />
      </span>
      <h2 id="dialog-title">Look up a tax rate area</h2>
      <p className="lead">
        Use the tax rate area (TRA) on your property tax bill or county parcel
        record. The same number can appear in different counties.
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit(true);
        }}
      >
        <CountySelect
          value={c}
          choose={(value) => {
            choose(value);
            submit(false);
          }}
        />
        <label className="form-field">
          Tax rate area
          <input
            placeholder="e.g. 010-005"
            value={area}
            maxLength={11}
            onChange={(e) => {
              setArea(e.target.value);
              submit(false);
            }}
          />
        </label>
        <button type="submit" className="solid wide">
          Find districts
        </button>
        <div className="link-stack">
          <Link url={countyPortal({ county: c })}>
            {counties[c].name} County records
          </Link>
          {c === "21" && (
            <Link url={officials.marinGuide}>Find section 3 on your bill</Link>
          )}
          <EducationLinks county={c} />
        </div>
      </form>
      {done && (!code || !rows.length) && (
        <p
          role="alert"
          tabIndex={-1}
          ref={(el) => {
            outcome.current = el;
          }}
        >
          {problem
            ? "The state record differs from the snapshot. Check this tax area with your county."
            : !code
              ? "Enter a valid tax rate area of up to six digits."
              : "No district record for this county and tax rate area. Check the number with your county."}
        </p>
      )}
      {done && rows.length > 0 && (
        <div className="tax-result">
          <h3
            tabIndex={-1}
            ref={(el) => {
              outcome.current = el;
            }}
          >
            {counties[c].name} County · {formatArea(code)}
          </h3>
          <p>
            This result describes the tax area. It doesn’t verify a particular
            property.
          </p>
          <GradeRows rows={rows} />
          <button
            className="solid wide map-areas"
            onClick={() => {
              setProfile(undefined);
              changeSource(source);
              changeLevels(allLevels);
              showMap(true);
            }}
          >
            <MapIcon size={16} /> View district boundaries
          </button>
          <CountyDocuments districts={rows.map((r) => r.district)} />
          <details className="grade-sources">
            <summary>Check local grade coverage</summary>
            <GradeSources rows={rows} />
          </details>
          <details className="grade-sources">
            <summary>District enrollment and contacts</summary>
            <p>
              Check your address and enrollment year with the districts. A tax
              area alone cannot confirm school placement.
            </p>
            <ContactRows rows={rows} />
          </details>
          <StateEntry county={c} area={code} />
          {rows.map(({ district: d }) => (
            <button
              key={d.code}
              className="outline wide"
              onClick={() => onDistrict(d)}
            >
              Show {d.name} on map <ChevronRight size={14} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
