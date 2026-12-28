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


def build():
    tools = json.loads((DATA / "locators.json").read_text())
    output = {}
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
        print(cds, len(output[cds]), "street name links")
    (DATA / "guide-pages.json").write_text(
        json.dumps(output, separators=(",", ":"), sort_keys=True) + "\n"
    )


if __name__ == "__main__":
    build()
