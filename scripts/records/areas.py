"""Build Bay Area school boundaries only from BOE primary school districts."""

from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor

import shapely
from download import CACHE, YEAR, cache, client, records, request
from shapely.geometry import mapping, shape

COUNTIES = {
    "01": "Alameda",
    "07": "Contra Costa",
    "21": "Marin",
    "28": "Napa",
    "38": "San Francisco",
    "41": "San Mateo",
    "43": "Santa Clara",
    "48": "Solano",
    "49": "Sonoma",
}
SERVICE = "https://services7.arcgis.com/iwxhJVOFEKDxO7gk/arcgis/rest/services/"
KINDS = {"02": "elementary", "03": "high", "04": "unified"}
# Non-parent rows include school facilities improvement districts and old debt
# zones. Neither describes the school district serving the parcel.
FILTER = "DIST_TYPE IN ('02','03','04') AND PARENT='True'"


def collect(s, url, name, where, **options):
    meta = request(s, url)
    if meta["name"] != name:
        raise ValueError(f"Wrong BOE layer: expected {name}")
    version = meta["editingInfo"]["lastEditDate"]
    dest = CACHE / f"{name}-{version}.gz"
    if not dest.exists():
        pages = []
        count = request(s, url + "/query", where=where, returnCountOnly="true")["count"]
        size = min(2000, meta["maxRecordCount"])
        for offset in range(0, count, size):
            result = request(
                s,
                url + "/query",
                where=where,
                orderByFields="OBJECTID",
                resultRecordCount=size,
                resultOffset=offset,
                **options,
            )
            pages.extend(result["features"])
        if (
            len(pages) != count
            or request(s, url)["editingInfo"]["lastEditDate"] != version
        ):
            raise ValueError(f"Partial or changing BOE data in {name}")
        cache(dest, pages)
    return records(dest), version, meta["serviceItemId"]


def crosswalk(rows, county):
    lookup = defaultdict(dict)
    districts = {}
    for row in rows:
        r = row["attributes"]
        if (
            r["CO"].zfill(2) != county
            or r["PARENT"] != "True"
            or r["DIST_TYPE"] not in KINDS
        ):
            raise ValueError(f"Unexpected BOE row {r}")
        # Some bond-only and facilities rows (e.g. San Mateo and Sonoma) are tagged
        # PARENT=True. They are not current school districts.
        if "SFID" in r["DISTRICT"] or r["DISTRICT"].endswith("-BLO"):
            continue
        area = r["TRA"]
        if len(area) != 6 or not area.isdigit():
            raise ValueError(f"Invalid TRA {area}")
        code = county + r["D_CODE"]
        kind = KINDS[r["DIST_TYPE"]]
        info = {"raw": r["DISTRICT"], "kind": kind}
        if districts.setdefault(code, info) != info or kind in lookup[area]:
            raise ValueError(f"Ambiguous code {code} or duplicate district in {area}")
        lookup[area][kind] = code
    for area, entry in lookup.items():
        if set(entry) not in ({"unified"}, {"elementary", "high"}) and not (
            county == "28"
            and set(entry) == {"elementary"}
            or county in {"01", "49"}
            and set(entry) == {"elementary", "unified"}
            or county == "41"
            and set(entry) == {"high"}
        ):
            raise ValueError(
                f"Unexpected school district combination {county}/{area}: {entry}"
            )
    return districts, {area: sorted(entry.values()) for area, entry in lookup.items()}


def polygon_parts(geom):
    if geom.geom_type == "Polygon":
        yield geom
    elif geom.geom_type in ("MultiPolygon", "GeometryCollection"):
        for part in geom.geoms:
            yield from polygon_parts(part)


def district_shapes(geometries, lookup):
    by_code = defaultdict(list)
    seen = set()
    for row in geometries:
        area = row["properties"]["TRA"]
        seen.add(area)
        # ArcGIS sometimes returns inner rings as nested shells. Repair with
        # even-odd linework, retaining holes and all disconnected components.
        polygons = list(polygon_parts(shapely.make_valid(shape(row["geometry"]))))
        if not polygons:
            raise ValueError(f"Empty TRA polygon {area}")
        for code in lookup.get(area, ()):
            by_code[code].extend(polygons)
    # The BOE publishes some table rows without polygons and vice versa.
    # Report these gaps and leave them unfilled. Never assign by location.
    shapes = {}
    for code, parts in sorted(by_code.items()):
        dissolved = shapely.union_all(parts)
        if dissolved.is_empty or not dissolved.is_valid:
            raise ValueError(f"Invalid district {code}")
        shapes[code] = mapping(dissolved)
    return shapes, {
        "noPolygon": sorted(set(lookup) - seen),
        "noSchool": sorted(seen - set(lookup)),
    }


def fetch(county):
    s = client()
    url = (
        SERVICE
        + COUNTIES[county].replace(" ", "_")
        + f"_{YEAR}_Roll_Year/FeatureServer"
    )
    rows, table_date, item = collect(
        s,
        url + "/2",
        f"C{county}_{YEAR}",
        FILTER,
        outFields="*",
        returnGeometry="false",
    )
    districts, lookup = crosswalk(rows, county)
    geometries, boundary_date, source = collect(
        s,
        url + "/1",
        f"BOE_TRA_{YEAR}_co{county}",
        "1=1",
        outFields="TRA",
        f="geojson",
        outSR=4326,
        geometryPrecision=7,
    )
    if item != source:
        raise ValueError("Table and geometry must come from the same BOE item")
    shapes, gaps = district_shapes(geometries, lookup)
    print(
        COUNTIES[county],
        len(lookup),
        "tax areas,",
        len(shapes),
        "district records",
        flush=True,
    )
    cache(
        CACHE / f"boe-{county}.gz",
        {
            "source": url,
            "item": item,
            "dates": [table_date, boundary_date],
            "districts": districts,
            "lookup": lookup,
            "shapes": shapes,
            "gaps": gaps,
        },
    )


if __name__ == "__main__":
    CACHE.mkdir(exist_ok=True, parents=True)
    with ThreadPoolExecutor(max_workers=3) as pool:
        list(pool.map(fetch, COUNTIES))
