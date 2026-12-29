"""Link MCOE boundary documents. Never interpret their text as an assignment."""

import hashlib
import json
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.parse import urljoin

from bs4 import BeautifulSoup
from download import BASE, client, write_json

DIRECTORY = "https://www.marinschools.org/districts-schools/districts/marin-county-school-districts"
# MCOE headings, including several for which the scans use legacy district names.
PANELS = {
    "Bolinas-Stinson": "2165300",
    "Kentfield": "2165334",
    "Laguna Joint": "2165342",
    "Lagunitas": "2165359",
    "Larkspur-Corte Madera": "2165367",
    "Miller Creek": "2165318",
    "Mill Valley": "2165391",
    "Nicasio": "2165409",
    "Reed Union": "2165425",
    "Ross": "2165433",
    "Ross Valley": "2175002",
    "San Rafael Elementary": "2165458",
    "Sausalito Marin City": "2165474",
    "San Rafael High": "2165466",
    "Tamalpais Union": "2165482",
    "Novato": "2165417",
    "Shoreline": "2173361",
}
PINS = json.loads(Path(__file__).with_name("marin-pins.json").read_text())
DATA = BASE / "src/data"


def links(source):
    page = BeautifulSoup(source, "html.parser")
    result = {}
    for panel in page.select("section.fsPanel"):
        heading = panel.select_one("header .fsElementTitle")
        if not heading:
            continue
        name = heading.get_text(" ", strip=True)
        if name not in PANELS:
            continue
        cds = PANELS[name]
        if cds in result:
            raise ValueError("Ambiguous panel for " + name)
        documents = {}
        for label in ("Map", "Description"):
            (link,) = [
                element["href"]
                for element in panel.select("a[href]")
                if element.get_text(" ", strip=True) == "Boundaries " + label
            ]
            url = urljoin(DIRECTORY, link)
            if not url.startswith(
                "https://www.marinschools.org/fs/resource-manager/view/"
            ):
                raise ValueError("Review new publisher for " + name)
            documents[label.lower()] = url
        result[cds] = {
            "office": DIRECTORY + panel.select_one('a[href^="#fs-panel-"]')["href"],
            **documents,
        }
    if result.keys() != PINS.keys():
        raise ValueError("Review the MCOE district directory")
    return result


def verify(item):
    cds, key, url = item
    response = client().get(url, timeout=45)
    response.raise_for_status()
    data = response.content
    if (
        not data.startswith(b"%PDF")
        or hashlib.sha256(data).hexdigest() != PINS[cds][key]
    ):
        raise ValueError(f"Review the {key} for {cds}. The MCOE document changed.")


def build():
    directory = client().get(DIRECTORY, timeout=40)
    directory.raise_for_status()
    result = links(directory.content)
    districts = json.loads((DATA / "catalog.json").read_text())["counties"]["21"][
        "districts"
    ]
    # Laguna Joint's section describes its Marin territory. MCOE lists the
    # out-of-county Petaluma secondary option, with no separate PDF pair.
    if {row["cds"] for row in districts.values()} != set(result) | {"4970862"}:
        raise ValueError("Review the schools served in Marin County")
    tasks = [
        (cds, key, row[key])
        for cds, row in result.items()
        for key in ("map", "description")
    ]
    with ThreadPoolExecutor(max_workers=3) as pool:
        list(pool.map(verify, tasks))
    write_json(DATA / "marin.json", result)
    print(f"Matched {len(tasks)} MCOE source documents to {len(result)} districts")


if __name__ == "__main__":
    build()
