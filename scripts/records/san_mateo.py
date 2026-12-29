"""Read San Mateo County's own Active Parcels download.

The address, APN and six-digit TRA are published in one DBF row. The
shapefile supplies only a display point. Never derive a TRA from a shape.
"""

import hashlib
import re
from datetime import UTC, datetime
from email.utils import parsedate_to_datetime
from zipfile import ZipFile

import shapefile
from download import CACHE, YEAR, cache, client
from pyproj import CRS, Transformer
from shapely.geometry import shape

NAME = "SAN_MATEO_COUNTY_ACTIVE_PARCELS"
URL = f"https://gis-data-downloads.s3-us-west-1.amazonaws.com/{NAME}.zip"
COLUMNS = [
    "APN",
    "SITUS_ADDR",
    "SITUS_CITY",
    "SITUS_NO1",
    "SITUS_NO2",
    "SITUS_BOX",
    "TRA",
]


def retrieve():
    folder = CACHE / "san-mateo"
    folder.mkdir(exist_ok=True, parents=True)
    with client() as session, session.get(URL, stream=True, timeout=(30, 120)) as r:
        r.raise_for_status()
        modified = parsedate_to_datetime(r.headers["Last-Modified"])
        if modified.year != YEAR or r.status_code != 200:
            raise ValueError("Check San Mateo file date and completeness")
        name = folder / (modified.strftime("%Y%m%d-%H%M%S") + ".zip")
        tmp = name.with_suffix(".part")
        with tmp.open("wb") as f:
            for chunk in r.iter_content(512 * 1024):
                f.write(chunk)
        tmp.replace(name)
    return name, int(modified.timestamp() * 1000)


def situs(fields):
    """Skip ambiguous second numbers, unidentified locations and partial rows."""
    address = fields["SITUS_ADDR"].strip()
    city = fields["SITUS_CITY"].strip()
    number = fields["SITUS_NO1"].strip()
    box = fields["SITUS_BOX"].strip()
    if (
        not re.fullmatch(r"\d{9}", fields["APN"])
        or not re.fullmatch(r"\d{6}", fields["TRA"])
        or not city
        or city.upper() == "OTHER"
        or fields["SITUS_NO2"].strip()
        or not re.fullmatch(r"[1-9]\d*", number)
        or not address.startswith(number + " ")
        or not address.endswith(", " + city)
    ):
        return
    street = address.removesuffix(", " + city).strip()
    if (box and not street.endswith(" " + box)) or (not box and "#" in street):
        return
    return street, city


def build(save_meta):
    source, stamp = retrieve()
    with source.open("rb") as f:
        checksum = hashlib.file_digest(f, "sha256").hexdigest()
    folder = CACHE / f"parcels-41-{stamp}"
    folder.mkdir(exist_ok=True, parents=True)
    with ZipFile(source) as archive:
        crs = CRS.from_wkt(archive.read(NAME + ".prj").decode("ascii"))
        if crs.to_epsg() != 2227:
            raise ValueError("Unexpected San Mateo coordinate system")
        if archive.testzip():
            raise ValueError("Damaged San Mateo download")
    transform = Transformer.from_crs(crs, 4326, always_xy=True)
    group = []
    count = 0
    with shapefile.Reader(str(source)) as layer:
        if not set(COLUMNS).issubset({f.name for f in layer.fields}):
            raise ValueError("Unexpected San Mateo fields")
        for record in layer.iterShapeRecords(fields=COLUMNS):
            info = record.record.as_dict()
            info["OBJECTID"] = count + 1
            feature = {"attributes": info}
            if situs(info) and record.shape.shapeType != shapefile.NULL:
                polygon = shape(record.shape.__geo_interface__)
                if not polygon.is_empty and polygon.is_valid:
                    pt = polygon.representative_point()
                    lon, lat = transform.transform(pt.x, pt.y)
                    feature["centroid"] = {"x": round(lon, 6), "y": round(lat, 6)}
            group.append(feature)
            count += 1
            if len(group) == 2500:
                cache(folder / f"parcels-{count:06}.gz", group)
                group = []
        if count != len(layer):
            raise ValueError("Unexpected San Mateo row count")
    if group:
        cache(folder / f"parcels-{count:06}.gz", group)
    print(
        "41",
        count,
        "county rows at",
        datetime.fromtimestamp(stamp / 1000, UTC).isoformat(),
        flush=True,
    )
    save_meta(
        "41",
        folder,
        count,
        URL,
        "San Mateo County Active Parcels",
        stamp,
        sha256=checksum,
    )
