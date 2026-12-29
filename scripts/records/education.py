"""Rebuild the California Department of Education (CDE) school-area map.

Only educational geography goes into these files. Neither this script nor
the map joins an address, APN or tax rate area to a polygon.
"""

import hashlib
import json
from collections import defaultdict

import shapely
from download import BASE, client, request, write_json, write_zip
from shapely.geometry import mapping, shape
from shapely.ops import polylabel

SOURCE = "https://data.ca.gov/@california-department-of-education/california-school-district-areas-2025-26"
ITEM = "48870daecfe14c6ab376f6a673491914"
SERVICE = "https://services3.arcgis.com/fdvHcZVgB2QSRNkL/arcgis/rest/services/DistrictAreas2526/FeatureServer/0"
EDITION = "2025-26"
VERSION = 1791972110000
DIGEST = "19b5e9a765f81392e875a7b9a75fb331195fbd87c7fc57fdc6bda008a3f0dee3"
FIELDS = "OBJECTID,Year,CDCode,CDSCode,DistrictName,DistrictType,GradeLowCensus,GradeHighCensus"
HEALDSBURG = "4975390"
ELEMENTARY = ("4970599", "4971001")
# The Census grade fields do not override the local evidence. Require a
# fresh review if an exception changes, even when a change appears harmless.
EXCEPTIONS = {
    "0175119": [[0, 8]],  # Sunol Glen Unified
    "2866258": [[0, 8]],  # Howell Mountain Elementary
    "2866282": [[0, 8]],  # Pope Valley Union Elementary
    "3976760": [[9, 12]],  # Lammersville, Alameda portion
    HEALDSBURG: [[0, 12], [7, 12]],
}


def agencies():
    counties = json.loads((BASE / "src/data/catalog.json").read_text())["counties"]
    by_id = {}
    for county, row in counties.items():
        for code, d in row["districts"].items():
            cds = d["cds"]
            if cds in by_id and any(
                d[field] != by_id[cds][1][field] for field in ("name", "kind", "ranges")
            ):
                raise ValueError("Joint district varies across counties: " + cds)
            if cds not in by_id or county == cds[:2]:
                by_id[cds] = (code, d)
    return by_id


def validate_source(s):
    meta = request(s, SERVICE)
    if (
        meta["serviceItemId"] != ITEM
        or meta["name"] != "DistrictAreas2526"
        or meta["editingInfo"]["lastEditDate"] != VERSION
        or meta["geometryType"] != "esriGeometryPolygon"
    ):
        raise ValueError("Review the CDE service or edition before refreshing")


def collect(agency):
    results = {}
    with client() as s:
        listing = s.get(SOURCE, timeout=30)
        listing.raise_for_status()
        if ITEM + "_0" not in listing.text:
            raise ValueError("California's dataset no longer references this item")
        validate_source(s)
        ids = sorted(agency)
        for start in range(0, len(ids), 20):
            batch = ids[start : start + 20]
            query = "CDCode IN (" + ", ".join(f"'{k}'" for k in batch) + ")"
            response = request(
                s,
                SERVICE + "/query",
                where=query,
                outFields=FIELDS,
                f="geojson",
                returnGeometry="true",
                outSR=4326,
                orderByFields="CDCode",
            )
            if (
                response.get("exceededTransferLimit")
                or sorted(f["properties"]["CDCode"] for f in response["features"])
                != batch
            ):
                raise ValueError("Missing or duplicate CDE feature")
            for f in response["features"]:
                results[f["properties"]["CDCode"]] = f
        validate_source(s)
    body = json.dumps(results, sort_keys=True, separators=(",", ":")).encode()
    if hashlib.sha256(body).hexdigest() != DIGEST:
        raise ValueError("Review changed CDE district data before drawing")
    return results


def validate_feature(cds, d, f):
    p = f["properties"]
    if (
        p["Year"] != EDITION
        or p["CDCode"] != cds
        or p["CDSCode"] != cds + "0000000"
        or p["DistrictName"] != d["name"]
        or p["DistrictType"].lower() != d["kind"]
    ):
        raise ValueError("CDE identity or edition mismatch: " + cds)
    lo = p["GradeLowCensus"]
    reported = [[0 if lo == "KG" else int(lo), int(p["GradeHighCensus"])]]
    if d["ranges"] != EXCEPTIONS.get(cds, reported):
        raise ValueError("Review grade ranges: " + cds)
    geom = shape(f["geometry"])
    if not geom.is_valid:
        # ArcGIS's GeoJSON export encodes an interior ring as an additional
        # shell in these two districts. Only repair that reviewed condition.
        if cds not in ("4369534", "4369690") or not shapely.is_valid_reason(
            geom
        ).startswith("Nested shells"):
            raise ValueError("Unreviewed invalid CDE geometry: " + cds)
        geom = shapely.make_valid(geom, method="linework")
    if (
        geom.is_empty
        or not geom.is_valid
        or geom.geom_type not in ("Polygon", "MultiPolygon")
    ):
        raise ValueError("Missing district polygon: " + cds)
    return geom


def lower_shape(geometries):
    # Healdsburg Unified has a single published outline for all grades.
    # Alexander Valley and West Side each cover K–6 inside that outline.
    # Subtract only their CDE polygons from the lower view.
    whole = geometries[HEALDSBURG]
    inner = shapely.union_all([geometries[cds] for cds in ELEMENTARY])
    if not whole.covers(inner):
        raise ValueError("Review Healdsburg elementary overlap")
    result = whole.difference(inner)
    if result.is_empty or not result.is_valid or result.geom_type != "Polygon":
        raise ValueError("Invalid Healdsburg lower footprint")
    return result


def build():
    agency = agencies()
    features = collect(agency)
    geometries = {
        k: validate_feature(k, d, features[k]) for k, (_, d) in agency.items()
    }
    lower = lower_shape(geometries)
    groups = defaultdict(list)
    index = {}
    for cds in sorted(agency):
        code, _ = agency[cds]
        geo = geometries[cds]
        largest = max(shapely.get_parts(geo), key=lambda part: part.area)
        label = polylabel(largest, tolerance=0.0001)
        index[cds] = {
            "code": code,
            "object": features[cds]["properties"]["OBJECTID"],
            "bounds": [round(x, 8) for x in geo.bounds],
            "center": [round(x, 7) for x in label.coords[0]],
        }
        for part in [geo, lower] if cds == HEALDSBURG else [geo]:
            props = {"cds": cds, "code": code}
            if part is lower:
                props["lower"] = True
            groups[code[:2]].append(
                {"type": "Feature", "properties": props, "geometry": mapping(part)}
            )
    # Group for lazy loading only. A joint district keeps its full published
    # shape across county lines and has a single statewide identifier.
    for county, group in groups.items():
        write_zip(
            BASE / f"public/records/education-{county}.gz",
            {
                "type": "FeatureCollection",
                "item": ITEM,
                "version": VERSION,
                "features": group,
            },
        )
    write_json(
        BASE / "src/data/education.json",
        {
            "districts": index,
            "source": SOURCE,
            "service": SERVICE,
            "item": ITEM,
            "version": VERSION,
            "edition": EDITION,
            "sha256": DIGEST,
        },
    )
    print(EDITION, len(index), "CDE district outlines in", len(groups), "files")


if __name__ == "__main__":
    build()
