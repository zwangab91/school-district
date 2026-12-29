"""Page links for the district's own residence book. Never copy a campus."""

import json
import re
from collections import Counter, defaultdict

from bs4 import BeautifulSoup
from download import BASE, client, records, write_zip
from guides import DATA, text_from_pdf
from marin_sites import LAYERS, fetch

CDS = "2175002"
MARIN = BASE / "public/records/marin"


def address_key(street, city):
    """Preserve every direction, type, fraction and unit, even punctuation."""
    return (" ".join(street.upper().split()), " ".join(city.upper().split()))


def read_pages(document):
    pages = document.rstrip().split("\f")
    if len(pages) != 246:
        raise ValueError("Review the length of the residence book")
    entries = defaultdict(list)
    without_town = 0
    for page, text in enumerate(pages, 1):
        lines = [" ".join(r.split()) for r in text.splitlines() if r.strip()]
        if lines[:3] != [
            "ROSS VALLEY SCHOOL DISTRICT",
            "HOME/RESIDENCE ADDRESSES AND SCHOOL ASSIGNMENT",
            "Address Town Assigned School",
        ]:
            raise ValueError(f"Review residence table on page {page}")
        for line in lines[3:]:
            row = re.fullmatch(
                r"([0-9].*?) (Fairfax|San Anselmo|94901) (?:Wade Thomas|Manor|Hidden Valley|Brookside) School",
                line,
            )
            if not row:
                raise ValueError(f"Check residence entry on page {page}")
            if row[2] == "94901":
                # These 21 entries print a ZIP in place of a town name.
                without_town += 1
                continue
            entries[address_key(*row.groups())].append(page)
    if without_town != 21 or sum(len(v) for v in entries.values()) != 9299:
        raise ValueError("Review the residence book's town column")
    return entries


def index(entries, addresses, sites):
    # Count secondary addresses and excluded county rows as potential
    # duplicates, too. A parcel can contain several different addresses.
    counts = Counter(
        address_key(row["Formatted"] or "", row["MailCity"] or "") for row in addresses
    )
    result = {}
    for county, apn, area, street, city, postal, *_ in sites:
        if county != "21" or area:
            raise ValueError("Expected Marin primary addresses")
        key = address_key(street, city)
        pages = entries.get(key, ())
        if counts[key] == 1 and len(pages) == 1:
            if apn in result:
                raise ValueError("Duplicate Marin parcel")
            result[apn] = [street, city, postal, pages[0]]
    return dict(sorted(result.items()))


def build():
    district = json.loads((DATA / "enrollment.json").read_text())[CDS]
    tools = json.loads((DATA / "locators.json").read_text())[CDS]
    (url,) = [t["url"] for t in tools if t["label"] == "Residence list (PDF)"]
    response = client().get(district, timeout=45)
    response.raise_for_status()
    info = BeautifulSoup(response.content, "html.parser")
    link = info.find("a", href=url)
    if not link or "street listing" not in link.get_text(" ", strip=True).lower():
        raise ValueError("Review the residence list on the registration page")
    entries = read_pages(text_from_pdf(CDS, url))
    manifest = json.loads((DATA / "sites.json").read_text())
    source = manifest["sources"]["21"]
    if source["modified"] != LAYERS["addresses"][2]:
        raise ValueError("Rebuild the primary Marin address index first")
    addresses = fetch("addresses")
    sites = [r for i in range(manifest["shards"]) for r in records(MARIN / f"{i}.gz")]
    if len(sites) != source["accepted"]:
        raise ValueError("Incomplete parcel index")
    result = index(entries, addresses, sites)
    if len(result) != 8152 or result.get("006-121-19") != [
        "25 BUENA VISTA",
        "SAN ANSELMO",
        "94960",
        30,
    ]:
        raise ValueError(f"Review the {len(result)} matched county addresses")
    write_zip(
        MARIN / "ross-valley.gz",
        {"url": url, "modified": source["modified"], "rows": result},
    )
    print("Ross Valley", len(result), "exact residence page links")


if __name__ == "__main__":
    build()
