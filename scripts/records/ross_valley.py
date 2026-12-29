"""Page links for the district's own residence book. Never copy a campus."""

import json
import re
from collections import Counter, defaultdict
from urllib.parse import urljoin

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
    towns = Counter()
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
                r"([0-9].*?) (Fairfax|San Anselmo|San Rafael) (?:Wade Thomas|Manor|Hidden Valley|Brookside) School",
                line,
            )
            if not row:
                raise ValueError(f"Check residence entry on page {page}")
            towns[row[2]] += 1
            entries[address_key(*row.groups())].append(page)
    if towns != {"Fairfax": 3446, "San Anselmo": 5856, "San Rafael": 21}:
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
    # The registration page still links to the earlier 2024 guide. Read
    # the district's Attendance Boundary Information page for the revision.
    route = json.loads((BASE / "scripts/records/locator-redirects.json").read_text())[
        CDS
    ]
    tools = json.loads((DATA / "locators.json").read_text())[CDS]
    (district,) = [t["url"] for t in tools if t["label"] == route["source"]]
    (url,) = [t["url"] for t in tools if t["label"] == route["tool"]]
    response = client().get(district, timeout=45)
    response.raise_for_status()
    info = BeautifulSoup(response.content, "html.parser")
    links = [
        a
        for a in info.select("a[href]")
        if urljoin(response.url, a["href"]) == route["url"]
        and a.get_text(" ", strip=True) == "Residence Listing"
    ]
    if response.url != district or len(links) != 1:
        raise ValueError("Review the residence list on the district boundary page")
    with client().get(route["url"], timeout=45, stream=True) as target:
        target.raise_for_status()
        if target.url != url:
            raise ValueError("Review revised residence list URL")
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
    if len(result) != 8157 or result.get("006-121-19") != [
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
