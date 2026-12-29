"""Check the approximate parcel pins against their named outlines offline.

The browser checks only the current selection. This audit uses GEOS via
Shapely to independently repeat that comparison for every indexed tax area.
The result is counts only. It cannot change a district or produce a lookup.
"""

import json
from collections import Counter, defaultdict
from pathlib import Path

from download import BASE, records
from shapely import intersects_xy, prepare
from shapely.geometry import shape

DATA = BASE / "src" / "data"
MAPS = BASE / "public" / "records"


def read(file: Path):
    return json.loads(file.read_text())


def shapes(layer, counties):
    result = {}
    for code in counties:
        for feature in records(MAPS / f"{layer}-{code}.gz")["features"]:
            attrs = feature["properties"]
            district = attrs["cds" if layer == "education" else "code"]
            key = district, attrs.get("lower", False)
            if key in result:
                raise ValueError("Duplicate district outline")
            geometry = shape(feature["geometry"])
            if geometry.is_empty or not geometry.is_valid:
                raise ValueError("Invalid district outline")
            prepare(geometry)
            result[key] = geometry
    return result


def recorded_shapes(district, grades):
    """The separate lower Healdsburg footprint applies only through grade 6."""
    if len(district["ranges"]) == 1:
        return [False]
    if district["cds"] != "4975390":
        raise ValueError("Review new split-grade district")
    return ([True] if grades[0] <= 6 else []) + ([False] if grades[1] >= 7 else [])


def outside(rows, districts, areas, polygons, education):
    groups = defaultdict(list)
    for county, apn, area, _, _, _, x, y, _ in rows:
        for code, grades in areas[county][area].items():
            d = districts[code]
            for lower in recorded_shapes(d, grades):
                groups[d["cds"] if education else code, lower].append(
                    (x / 1e6, y / 1e6, county, apn)
                )
    pins = set()
    for key, batch in groups.items():
        covers = intersects_xy(
            polygons[key], [p[0] for p in batch], [p[1] for p in batch]
        )
        pins.update(batch[i][2:] for i in (~covers).nonzero()[0])
    return pins


def audit():
    manifest = read(DATA / "parcels.json")
    areas = read(DATA / "tax-areas.json")
    counties = read(DATA / "catalog.json")["counties"]
    districts = {
        code: d for c in counties.values() for code, d in c["districts"].items()
    }
    edu_map = shapes("education", counties)
    tax_map = shapes("boundaries", counties)
    education, tax = set(), set()
    totals = Counter()
    # Only rows with a county-supplied TRA. Exclude the two address-only files.
    for group in manifest["prefixes"]:
        for shard in range(manifest["shards"]):
            rows = records(MAPS / group / f"{shard}.gz")
            totals.update(r[0] for r in rows)
            education.update(outside(rows, districts, areas, edu_map, True))
            tax.update(outside(rows, districts, areas, tax_map, False))
    assert totals == {c: r["accepted"] for c, r in manifest["sources"].items()}
    print(f"{totals.total():,} parcel pins with published tax areas")
    print(f"Outside at least one named education outline  {len(education):,}")
    print(f"Outside at least one named tax outline        {len(tax):,}")
    print(f"Outside on both maps                         {len(education & tax):,}")
    print(f"Distinct pins to review                      {len(education | tax):,}")
    affected = Counter(c for c, _ in education | tax)
    for c in sorted(totals):
        print(f"{counties[c]['name']}  {affected[c]:,} of {totals[c]:,}")


if __name__ == "__main__":
    audit()
