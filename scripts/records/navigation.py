"""Build search camera positions. Never used to select a parcel or district."""

import csv
import hashlib
import io
import math
import re
from zipfile import ZipFile

import shapefile
from download import BASE, client, write_json
from shapely.geometry import Point, shape

GAZ = "https://www2.census.gov/geo/docs/maps-data/data/gazetteer/2025_Gazetteer/"
SOURCE = {
    "places": (
        GAZ + "2025_gaz_place_06.txt",
        "e09eb0ddead086951ef240e2996df55133279d2f3bf1df9bbba959506a429fbb",
    ),
    "zips": (
        GAZ + "2025_Gaz_zcta_national.zip",
        "51516a4283bab5cd2376eec75609ddc4b363a18297e8adeeaac7b03cf7c84dbe",
    ),
    "counties": (
        "https://www2.census.gov/geo/tiger/GENZ2025/shp/cb_2025_us_county_500k.zip",
        "aa976c00b181939755d0da757f4c7c2dc0103c3b3b4530fb2a91c2bb62fc777c",
    ),
}
# California county IDs in the tax record catalog differ from Census GEOIDs.
COUNTY = {
    "06001": "01",
    "06013": "07",
    "06041": "21",
    "06055": "28",
    "06075": "38",
    "06081": "41",
    "06085": "43",
    "06095": "48",
    "06097": "49",
}
# The Census reference points for these cities fall over water, outside
# the generalized counties. Start the map closer to the residential areas.
CAMERAS = {"0667000": (-122.434, 37.772), "0673262": (-122.421, 37.655)}


def fetch(key):
    url, sha = SOURCE[key]
    response = client().get(url, timeout=60)
    response.raise_for_status()
    if hashlib.sha256(response.content).hexdigest() != sha:
        raise ValueError("Review changed Census publication for " + key)
    return response.content


def region():
    with ZipFile(io.BytesIO(fetch("counties"))) as archive:
        streams = {
            ext: io.BytesIO(archive.read("cb_2025_us_county_500k." + ext))
            for ext in ("shp", "dbf", "shx")
        }
    with shapefile.Reader(**streams) as counties:
        return {
            COUNTY[row.GEOID]: shape(counties.shape(i).__geo_interface__)
            for i, row in enumerate(counties.iterRecords())
            if row.GEOID in COUNTY
        }


def rows(body, areas):
    for row in csv.DictReader(io.StringIO(body.decode("utf-8")), delimiter="|"):
        x, y = CAMERAS.get(
            row["GEOID"], (float(row["INTPTLONG"]), float(row["INTPTLAT"]))
        )
        if not (-123.66 < x < -121.18 and 36.84 < y < 38.95):
            continue
        point = Point(x, y)
        county = next((c for c, g in areas.items() if g.contains(point)), None)
        if not county:
            continue
        # Frame an approximate neighborhood, without drawing a city or postal boundary.
        zoom = max(
            10.6,
            min(
                14.2,
                round(13.5 - 0.5 * math.log2(max(0.5, float(row["ALAND_SQMI"]))), 1),
            ),
        )
        yield row, county, [x, y, zoom]


def build():
    areas = region()
    places = []
    for record, county, position in rows(fetch("places"), areas):
        label = record["NAME"]
        name = re.sub(r" (?:CDP|city|town)$", "", label)
        kind = {"57": "Community", "43": "Town", "25": "City"}[record["LSAD"]]
        places.append([name, county, kind, *position])
    with ZipFile(io.BytesIO(fetch("zips"))) as archive:
        codes = archive.read("2025_Gaz_zcta_national.txt")
    # A ZCTA can cross multiple counties. Do not attach a county to it.
    zips = {r["GEOID"]: pt for r, _, pt in rows(codes, areas)}
    if (
        len(places) != 222
        or sum(r[2] != "Community" for r in places) != 101
        or len(zips) != 302
    ):
        raise ValueError("Review the region or source data")
    write_json(
        BASE / "src/data/navigation.json",
        {"places": places, "zips": zips},
        compact=True,
    )
    print(len(places), "place and", len(zips), "ZIP area camera positions")


if __name__ == "__main__":
    build()
