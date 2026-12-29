"""Download selected public roll fields. Do not query or store owner data."""

import json
from concurrent.futures import ThreadPoolExecutor
from datetime import date

import san_mateo
from download import ASR, CACHE, FIELDS, PARCELS, YEAR, cache, client, records, request

# (direct county publisher, pinned layer, filtering expression, public fields)
LAYERS = {
    "01": (
        "https://services5.arcgis.com/ROBnTHSNjoZ2Wm1P/arcgis/rest/services/Parcels/FeatureServer/0",
        "Parcel Boundaries",
        "SitusStreetNumber <> ''",
        "APN,TRAPrimary,TRASecondary,SitusStreetNumber,SitusStreetName,SitusUnit,SitusCity,SitusZip,Land,Imps",
    ),
    "28": (
        "https://services1.arcgis.com/Ko5rxt00spOfjMqj/arcgis/rest/services/Napa_County_Public_Parcels/FeatureServer/1",
        "Napa County Public Parcels",
        "asmt_status='ACTIVE'",
        "ASMT,TRA,StreetAddr,FullSitusAddress1,Zip,TotalLandImprValue",
    ),
    "43": (ASR, f"AIMS_PCLSRY{YEAR}", PARCELS, FIELDS.removeprefix("OBJECTID,")),
    "48": (
        "https://services8.arcgis.com/yZMpWjUY470LlO5I/arcgis/rest/services/solano_parcels/FeatureServer/0",
        "Parcels",
        f"rollyear={YEAR} AND status='AC' AND situs='YS'",
        "parcelid,p_address,sitecity,unitbldg,tac,d_school,valland,valimp",
    ),
    "49": (
        "https://socogis.sonomacounty.ca.gov/map/rest/services/CRAPublic/ParcelsPublic/MapServer/0",
        "Parcels Public",
        f"Value601RollYear={YEAR} AND AsmtStatus='A'",
        "APN,TaxRateArea,SitusFormatted1,SitusFormatted2,Value601TotalLI",
    ),
}
SF = "https://data.sf.gov/resource/wv5m-vpq2.json"
SF_YEAR = 2025


def save_meta(county, folder, count, url, name, modified, **extra):
    meta = {
        "county": county,
        "directory": folder.name,
        "count": count,
        "url": url,
        "name": name,
        "modified": modified,
        "fetched": date.today().isoformat(),
        **extra,
    }
    (CACHE / f"source-{county}.json").write_text(json.dumps(meta, indent=2))


def features(county):
    s = client()
    url, expected, where, fields = LAYERS[county]
    meta = request(s, url)
    if meta["name"] != expected:
        raise ValueError(f"{url}: expected {expected}, received {meta['name']}")
    version = meta.get("editingInfo", {}).get("lastEditDate")
    folder = CACHE / f"parcels-{county}-{version or date.today()}"
    folder.mkdir(exist_ok=True, parents=True)
    query = url + "/query"
    count = request(s, query, where=where, returnCountOnly="true")["count"]
    geo = {"returnGeometry": "false", "returnCentroid": "true"}
    if not meta["advancedQueryCapabilities"].get("supportsReturningGeometryCentroid"):
        geo = {"returnGeometry": "true"}
    size = min(2000, meta["maxRecordCount"])
    print(county, count, "features", flush=True)
    for offset in range(0, count, size):
        path = folder / f"parcels-{offset:06}.gz"
        if path.exists():
            continue
        data = request(
            s,
            query,
            where=where,
            orderByFields="OBJECTID",
            outFields="OBJECTID," + fields,
            outSR=4326,
            geometryPrecision=6,
            **geo,
            resultRecordCount=size,
            resultOffset=offset,
        )
        if len(data["features"]) != min(count - offset, size):
            raise ValueError(f"Incomplete page {county}/{offset}")
        cache(path, data["features"])
        if offset % 50000 == 0:
            print(county, offset, "of", count, flush=True)
    # The non-hosted REST service omits an edit date. Require stable counts
    # and strict object ID ordering on *all* records at build time as well.
    end = request(s, url)
    if (
        end["name"] != expected
        or version != end.get("editingInfo", {}).get("lastEditDate")
        or request(s, query, where=where, returnCountOnly="true")["count"] != count
    ):
        raise ValueError(f"Source changed during read for {county}")
    save_meta(county, folder, count, url, expected, version)


def sf_roll():
    s = client()
    meta = "https://data.sf.gov/api/views/wv5m-vpq2.json"
    version = request(s, meta)["rowsUpdatedAt"]
    folder = CACHE / f"parcels-38-{version}"
    folder.mkdir(exist_ok=True, parents=True)

    def query(**args):
        r = s.get(SF, params={"closed_roll_year": SF_YEAR, **args}, timeout=(15, 180))
        r.raise_for_status()
        return r.json()

    count = int(query(**{"$select": "count(*) AS n"})[0]["n"])
    size = 10000
    fields = (
        "parcel_number,property_location,tax_rate_area_code,assessed_land_value,"
        "assessed_improvement_value,the_geom,row_id"
    )
    for offset in range(0, count, size):
        dest = folder / f"parcels-{offset:06}.gz"
        if dest.exists():
            continue
        data = query(
            **{"$select": fields, "$limit": size, "$offset": offset, "$order": "row_id"}
        )
        if len(data) != min(size, count - offset):
            raise ValueError("Incomplete San Francisco roll")
        cache(dest, data)
    if request(s, meta)["rowsUpdatedAt"] != version:
        raise ValueError("San Francisco roll updated during read")
    save_meta(
        "38", folder, count, SF, f"Secured Property Tax Roll {SF_YEAR}", version * 1000
    )


def source(county):
    return json.loads((CACHE / f"source-{county}.json").read_text())


def stream(county):
    meta = source(county)
    previous = None
    count = 0
    for path in sorted((CACHE / meta["directory"]).glob("parcels-*.gz")):
        for row in records(path):
            oid = row["row_id"] if county == "38" else row["attributes"]["OBJECTID"]
            if previous is not None and previous >= oid:
                raise ValueError(f"Unordered or duplicate rows at {county}/{oid}")
            previous = oid
            count += 1
            yield row
    if count != meta["count"]:
        raise ValueError(f"Incomplete snapshot for county {county}")


if __name__ == "__main__":
    import sys

    requested = sys.argv[1:] or [*LAYERS, "38", "41"]
    with ThreadPoolExecutor(max_workers=4) as pool:
        jobs = []
        for key in requested:
            if key == "41":
                jobs.append(pool.submit(san_mateo.build, save_meta))
            elif key == "38":
                jobs.append(pool.submit(sf_roll))
            else:
                jobs.append(pool.submit(features, key))
        for job in jobs:
            job.result()
