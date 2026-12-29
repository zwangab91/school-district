"""Build page hints for district-published street guides, never assignments."""

import hashlib
import json
import re
import subprocess
from collections import defaultdict

from download import BASE, client

# Page positions change across editions. A different PDF needs review before
# linking directly to its pages. No attendance assignments are copied.
EDITIONS = {
    "0161200": (
        "Elementary",
        28,
        "f1124a66883cc7da8d6f1119f3fd85ff0a33df9ec6ddc3d5e79a2ea24111ea60",
    ),
    "4369369": (
        "Type",
        26,
        "b10eaa9f3f04d6aa6797110cf76062b3def59cec6fba0a7b5cceef9f89791fbc",
    ),
    "4168916": (
        "ZIP",
        18,
        "7ec03d4f47121b113370278a5d0767477194f5a9b77da727af0c90087859d036",
    ),
}
DATA = BASE / "src" / "data"


def pages(content, header, count):
    # Keep only unambiguous page numbers. Each PDF has its own layout.
    index = defaultdict(set)
    sections = content.rstrip().split("\f")
    if count != len(sections):
        raise ValueError("Unexpected guide length")
    for page, text in enumerate(sections, 1):
        if header == "ZIP":
            # Jefferson Elementary's 2026–27 book begins with a cover,
            # feeder table and blank page. Column widths vary by page.
            if page > 3:
                for line in text.splitlines():
                    match = re.match(r"^([A-Z][A-Z '-]+?)\s{2,}94\d{3}\s+", line)
                    if match:
                        index[match[1].strip()].add(page)
            continue
        heading, *lines = text.splitlines()
        if not heading.startswith("Street") or header not in heading:
            raise ValueError("Guide columns changed")
        stop = heading.index(header)
        for line in lines:
            word = " ".join(line[:stop].upper().split())
            # Exclude number ranges, continuations, notes and place selectors.
            if re.fullmatch(r"[A-Z][A-Z '.-]+|\d+(?:ST|ND|RD|TH)", word):
                index[word].add(page)
    return {k: min(v) for k, v in index.items() if len(v) == 1}


def alum_rock(content):
    """Read address columns only. Positions change on every page."""
    result = defaultdict(list)
    skipped = []
    for page, text in enumerate(content.rstrip().split("\f"), 1):
        header, *lines = text.splitlines()
        cut, direction, start = (header.index(k) for k in ("Type", "Prefix", "From"))
        for line in lines:
            street = line[:cut].strip()
            suffix = line[cut:direction].strip()
            prefix = line[direction:start].strip()
            full = " ".join(f"{prefix} {street} {suffix}".split())
            numbers = re.fullmatch(
                r"\s*(\d+)\s+(\d+)\s*([EOB])\s+(9\d{4})\s+.+",
                line[start:],
            )
            if not numbers:
                skipped.append((page, full, " ".join(line[start:].split()[:3])))
                continue
            low, high, side, zip_code = numbers.groups()
            if (
                not street
                or prefix not in ("", "N", "E", "S", "W")
                or int(high) < int(low)
            ):
                raise ValueError("Review Alum Rock address columns")
            # A range starting at zero can include real house numbers.
            # Skip 0–0 placeholders and names lacking a street type.
            if int(high) and suffix:
                result[full].append([page, zip_code, int(low), int(high), side])
    # This printed line has no ZIP. Never carry one over from adjacent rows.
    if skipped != [(23, "S SUNSET AVE", "854 854 E")]:
        raise ValueError(f"Review missing Alum Rock address fields: {skipped}")
    return result


def jefferson(content):
    """Index the printed number column and explicit exceptions, never campuses."""
    result = defaultdict(list)
    for page, text in enumerate(content.rstrip().split("\f")[3:], 4):
        for line in text.splitlines():
            if not line.strip() or ("STREET" in line and "ZIP" in line):
                continue
            fields = re.fullmatch(r"(.+?)\s{2,}(94\d{3})\s{2,}(.+?)\s{2,}(.+)", line)
            if not fields:
                raise ValueError(f"Review Jefferson address table on page {page}")
            street, zip_code, rule, schools = fields.groups()
            # Keep all printed qualifiers that can change the street match.
            # A page about another city or a footnote needs manual review.
            name = street.removesuffix(" (CROSS INTO SF)").removesuffix(",D.C.")
            name = re.sub(r"^(.+) \((EAST|WEST|NORTH|SOUTH)\)$", r"\2 \1", name)
            if not re.fullmatch(r"[A-Z][A-Z '-]+", name):
                continue
            note = (
                schools
                if schools
                in {"NOT ACCOUNTED FOR", "BRISBANE DISTRICT", "S.S.F. UNIFIED"}
                else ""
            )
            if not note and "K-" not in schools:
                raise ValueError(f"Review Jefferson exception on page {page}")
            result[name].append([page, zip_code, rule, note])
    return result


def build():
    tools = json.loads((DATA / "locators.json").read_text())
    output = {}
    references = {}
    for cds, (header, count, sha) in EDITIONS.items():
        (link,) = tools[cds]
        if link["label"] != "Street guide":
            raise ValueError(f"Review the source for {cds}")
        response = client().get(link["url"], timeout=40)
        response.raise_for_status()
        if hashlib.sha256(response.content).hexdigest() != sha:
            raise ValueError(f"Review new guide for {cds}")
        content = subprocess.run(
            ["pdftotext", "-layout", "-", "-"],
            input=response.content,
            capture_output=True,
            check=True,
        ).stdout.decode("utf-8")
        output[cds] = pages(content, header, count)
        if cds == "4369369":
            references[cds] = alum_rock(content)
        if cds == "4168916":
            references[cds] = jefferson(content)
        print(cds, len(output[cds]), "street name links")
    (DATA / "guide-pages.json").write_text(
        json.dumps(output, separators=(",", ":"), sort_keys=True) + "\n"
    )
    (DATA / "street-references.json").write_text(
        json.dumps(references, separators=(",", ":"), sort_keys=True) + "\n"
    )


if __name__ == "__main__":
    build()
