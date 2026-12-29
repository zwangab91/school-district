"""Import Contra Costa County's published Assessor file for address lookup.

The file has no tax rate area. Its polygons are used only for marker placement.
A district result requires a separate user-initiated county and state check.
"""

import re
from collections import Counter
from hashlib import sha256
from zipfile import ZipFile

import shapefile
from download import CACHE, client
from pyproj import CRS, Transformer
from shapely.geometry import shape
from site_index import publish

DIRECTORY = "https://gis.cccounty.us/Downloads/Assessor/"
NAME = "Parcels_Public_November2026.zip"
URL = DIRECTORY + NAME
DIGEST = "9dd80ff7038ad03d4dabc276079df4168fd30380054f475b2fa18537ad2e16de"
COUNT = 387992
# Search labels for S_CTY_ABBR. Require an exact match of the expanded
# city on the Treasurer's bill before using any tax rate area.
CITIES = {
    "CNCD": "CONCORD",
    "ANT": "ANTIOCH",
    "RCHMD": "RICHMOND",
    "WALCR": "WALNUT CREEK",
    "SNRMN": "SAN RAMON",
    "BRTWD": "BRENTWOOD",
    "DAN": "DANVILLE",
    "PITTS": "PITTSBURG",
    "MRTNZ": "MARTINEZ",
    "OKLY": "OAKLEY",
    "PLHL": "PLEASANT HILL",
    "SNPAB": "SAN PABLO",
    "LAF": "LAFAYETTE",
    "HERC": "HERCULES",
    "ELCER": "EL CERRITO",
    "ORNDA": "ORINDA",
    "DISBY": "DISCOVERY BAY",
    "PNOLE": "PINOLE",
    "MRGA": "MORAGA",
    "ALAMO": "ALAMO",
    "BAYPT": "BAY POINT",
    "ELSOB": "EL SOBRANTE",
    "CLYTN": "CLAYTON",
    "RODEO": "RODEO",
    "KNSTN": "KENSINGTON",
    "BTHIS": "BETHEL ISLAND",
    "CRCKT": "CROCKETT",
    "PACH": "PACHECO",
    "BYRON": "BYRON",
    "DBLO": "DIABLO",
    "CLYDE": "CLYDE",
    "CANYN": "CANYON",
    "LIVAL": "LIVERMORE",
    "BRINS": "BRIONES",
    "PTCOS": "PORT COSTA",
    "PTCHI": "PORT CHICAGO",
}
TRANSFORMER = Transformer.from_crs(2227, 4326, always_xy=True)


def source():
    path = CACHE / NAME
    if not path.exists():
        response = client().get(URL, timeout=(20, 160))
        response.raise_for_status()
        if sha256(response.content).hexdigest() != DIGEST:
            raise ValueError("Review changed Contra Costa Assessor archive")
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(response.content)
    if sha256(path.read_bytes()).hexdigest() != DIGEST:
        raise ValueError("Changed Contra Costa Assessor archive")
    with ZipFile(path) as files:
        crs = CRS(files.read("Parcels_Public.prj").decode())
        if crs.to_epsg() != 2227:
            raise ValueError("Unexpected Contra Costa projection")
    return path


def site(r):
    number, name, suffix = r["S_STR_NBR"], r["S_STR_NM"], r["S_STR_SUF"]
    apn, check = r["APN"], r["APN_CHECK"]
    city, zip_code = CITIES.get(r["S_CTY_ABBR"]), str(r["S_ZIP"])
    unit = r["S_APT_NBR"]
    if (
        not re.fullmatch("[0-9]{9}", apn)
        or not re.fullmatch("[0-9]", check)
        or not re.fullmatch("[1-9][0-9]{0,4}", number)
        or r["S_FRAC"]
        or not re.fullmatch(r"[A-Z0-9][A-Z0-9 '-]*", name)
        or not re.fullmatch("[A-Z]*", suffix)
        or not re.fullmatch(r"[0-9A-Z-]*", unit)
        or not city
        or not re.fullmatch("94[578][0-9]{2}", zip_code)
    ):
        return
    key = f"{apn[:3]}-{apn[3:6]}-{apn[6:]}-{check}"
    street = " ".join((number + " " + name + " " + suffix).split())
    if unit:
        street += " #" + unit
    return ["07", key, "", street, city, zip_code]


def build():
    result = []
    with shapefile.Reader(str(source())) as sh:
        if len(sh) != COUNT or sh.shapeType != shapefile.POLYGONZ:
            raise ValueError("Changed Contra Costa source")
        seen = Counter(row["APN"] for row in sh.iterRecords(fields=["APN"]))
        for entry in sh.iterShapeRecords():
            if seen[entry.record["APN"]] != 1:
                continue
            row = site(entry.record)
            if not row or not entry.shape.points:
                continue
            polygon = shape(entry.shape.__geo_interface__)
            if not polygon.is_valid or polygon.is_empty:
                continue
            point = polygon.representative_point()
            x, y = TRANSFORMER.transform(point.x, point.y)
            if not (-122.6 < x < -121.45 and 37.65 < y < 38.15):
                continue
            result.append(row + [round(x * 1e6), round(y * 1e6), 0])
    return result


if __name__ == "__main__":
    rows = build()
    publish(
        "contra-costa",
        "07",
        rows,
        {
            "name": "Contra Costa County Assessor · November 2026",
            "url": URL,
            "directory": DIRECTORY,
            "sha256": DIGEST,
            "fetched": "2026-12-28",
            "count": COUNT,
            "accepted": len(rows),
        },
    )
