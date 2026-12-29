"""Cross-check Marin situs identifiers with the county parcel inventory.

These sources have no TRA. No use of tax bill pages that require a user
agreement. Include neither parcel outlines nor owner fields.
"""

import re
from collections import Counter
from concurrent.futures import ThreadPoolExecutor

from download import CACHE, cache, client, records, request
from site_index import publish

BASE = "https://services6.arcgis.com/T8eS7sop5hLmgRRH/arcgis/rest/services/"
ADDRESS = BASE + "Situs_Address_Points/FeatureServer/0"
PARCEL = BASE + "Parcels/FeatureServer/0"
LAYERS = {
    "addresses": (
        ADDRESS,
        "Situs Address Points",
        1798147991085,
        113192,
        "PropID,Formatted,PrimaryID,MailCity,Fraction,Street,Number,PreDir,PostDir,Suffix,Unit,UnitCode,ZipCode,Parcel,Lat_Y,Long_X,AddressType",
    ),
    "parcels": (PARCEL, "Parcels", 1798150130283, 96226, "Parcel,Prop_ID"),
}


def fetch(kind):
    url, name, version, count, fields = LAYERS[kind]
    folder = CACHE / f"marin-{kind}-{version}"
    folder.mkdir(parents=True, exist_ok=True)
    service = client()
    query = url + "/query"

    def verify():
        data = request(service, url)
        if (
            data["name"] != name
            or data["editingInfo"]["lastEditDate"] != version
            or request(service, query, where="1=1", returnCountOnly="true")["count"]
            != count
        ):
            raise ValueError(f"Review updated Marin {kind} before indexing")

    verify()
    output = []
    last = -1
    for offset in range(0, count, 2000):
        path = folder / f"{offset:06}.gz"
        if not path.exists():
            data = request(
                service,
                query,
                where="1=1",
                returnGeometry="false",
                outFields="OBJECTID," + fields,
                orderByFields="OBJECTID",
                resultRecordCount=2000,
                resultOffset=offset,
            )
            cache(path, [f["attributes"] for f in data["features"]])
        block = records(path)
        if len(block) != min(count - offset, 2000):
            raise ValueError(f"Incomplete page {kind} {offset}")
        for row in block:
            if row["OBJECTID"] <= last:
                raise ValueError("Unordered or repeated Marin identifier")
            last = row["OBJECTID"]
        output.extend(block)
        if offset % 20000 == 0:
            print(kind, offset, len(output), flush=True)
    verify()
    return output


def download():
    with ThreadPoolExecutor(2) as pool:
        return list(pool.map(fetch, ["addresses", "parcels"]))


def clean(value):
    return " ".join((value or "").split())


def site(r):
    parcel, apn = r["Parcel"], r["PropID"]
    number, city, postal = clean(r["Number"]), clean(r["MailCity"]), clean(r["ZipCode"])
    code, unit = clean(r["UnitCode"]), clean(r["Unit"])
    if (
        not re.fullmatch("[0-9]{8}", parcel or "")
        or apn != f"{parcel[:3]}-{parcel[3:6]}-{parcel[6:]}"
        or r["PrimaryID"] != "Y"
        or clean(r["Fraction"])
        or not re.fullmatch("[1-9][0-9]{0,6}", number)
        or not re.fullmatch("949[0-9]{2}", postal)
        or not city
        or not clean(r["Street"])
        or code not in ("", "APT", "U", "UNIT")
        or (code and not unit)
        or not re.fullmatch("[0-9A-Z-]*", unit)
        or clean(r["AddressType"]) not in ("", "SFR", "UNIT", "RDPX", "SDU", "BASE")
    ):
        return
    street = " ".join(
        filter(
            None,
            (
                clean(r[field])
                for field in ["Number", "PreDir", "Street", "Suffix", "PostDir"]
            ),
        )
    )
    if clean(r["Formatted"]) != " ".join(filter(None, [street, code, unit])):
        return
    x, y = r["Long_X"], r["Lat_Y"]
    if not (x and y and -123.1 < x < -122.35 and 37.8 < y < 38.4):
        return
    if unit:
        street += " #" + unit
    return ["21", apn, "", street, city, postal, round(x * 1e6), round(y * 1e6), 0]


def build(addresses, parcels):
    ids = Counter(r["Parcel"] for r in parcels)
    sites = Counter(r["Parcel"] for r in addresses if r["PrimaryID"] == "Y")
    matches = {(r["Parcel"], r["Prop_ID"]) for r in parcels if ids[r["Parcel"]] == 1}
    result = []
    for entry in addresses:
        row = site(entry)
        if row and sites[entry["Parcel"]] == 1 and (entry["Parcel"], row[1]) in matches:
            result.append(row)
    return result


if __name__ == "__main__":
    addresses, parcels = download()
    rows = build(addresses, parcels)
    publish(
        "marin",
        "21",
        rows,
        {
            "name": "Marin County · Situs Address Points",
            "url": ADDRESS,
            "directory": "https://www.arcgis.com/home/item.html?id=72f8b207d6d241618d66d983a14346ea",
            "parcelUrl": PARCEL,
            "parcelDirectory": "https://www.arcgis.com/home/item.html?id=b32c89cae86148b6b48ab4720a9cccbc",
            "modified": LAYERS["addresses"][2],
            "parcelModified": LAYERS["parcels"][2],
            "fetched": "2026-12-28",
            "count": len(addresses),
            "parcelCount": len(parcels),
            "accepted": len(rows),
        },
    )
