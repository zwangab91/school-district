"""Publish a local, on-demand address index without owner or mailing data."""

import json
import re
import sys
from collections import Counter, defaultdict

from areas import FILTER, SERVICE, collect, crosswalk
from counties import LAYERS, SF_YEAR, source, stream
from download import BASE, CACHE, YEAR, client, records, write_json, write_zip
from san_mateo import situs as san_mateo_situs
from shapely.geometry import Polygon

SHARDS = 211
TRAS = json.loads((BASE / "src/data/tax-areas.json").read_text())
DIRECTORY = BASE / "public" / "records"
SOLANO = json.loads((BASE / "src/data/solano.json").read_text())


def sf_codes():
    # DataSF publishes only a closed roll. Test the historical table directly
    # and require an identical 2026 entry before showing any district.
    url = f"{SERVICE}San_Francisco_{SF_YEAR}_Roll_Year/FeatureServer"
    rows, _, _ = collect(
        client(),
        url + "/2",
        f"C38_{SF_YEAR}",
        FILTER,
        outFields="*",
        returnGeometry="false",
    )
    districts, official = crosswalk(rows, "38")
    if districts != {"380003": {"raw": "SAN FRANCISCO", "kind": "unified"}}:
        raise ValueError("Review updated SF district records")
    return {
        tra
        for tra, codes in official.items()
        if sorted(TRAS["38"].get(tra, {})) == sorted(codes)
    }


def clean(s):
    return " ".join(str(s or "").strip().split())


def amount(land, improvements):
    if land is None or improvements is None:
        return 0
    return int(float(land)) + int(float(improvements))


def unit(s):
    code = clean(s).lstrip("#")
    return " #" + code if code else ""


def format_sf(record):
    # Fixed width. The first five characters contain the upper endpoint of
    # an address range. Preserve the two endpoints, never expand the range.
    s = record.get("property_location", "")
    if len(s) < 36:
        return ""
    last = s[:5].strip().lstrip("0")
    first = s[5:10].strip().lstrip("0")
    if not first:
        return ""
    numbers = first + ("–" + last if last and last != first else "")
    return clean(
        numbers + " " + s[10:30] + " " + s[30:32] + unit(s[32:].strip().lstrip("0"))
    )


def normalize(c, row):
    # Positions are display hints only. The TRA is always the one attached to
    # the exact parcel ID by the publisher, including for condos or enclaves.
    a = row.get("attributes", row)
    pt = row.get("centroid") or {}
    x, y = pt.get("x"), pt.get("y")
    parcel = a.get("APN")
    area = a.get("TRA")
    postal = ""
    if c == "43":
        if not re.match(r"^\d", clean(a["HOUSE_NUM"])):
            return
        fields = ["HOUSE_NUM", "HOUSE_SUFF", "ST_DIR", "ST_NAME", "ST_TYP"]
        street = " ".join(clean(a[k]) for k in fields) + unit(a["UNIT_NUM"])
        city = a["CITY"]
        postal = clean(a["SITUS_ZIP"])[:5]
        value = amount(a["LAND"], a["IMPROV"])
    elif c == "01":
        if not re.match(r"^\d", clean(a["SitusStreetNumber"])):
            return
        primary, secondary = clean(a["TRAPrimary"]), clean(a["TRASecondary"])
        # Alameda exposes the jurisdiction and suffix in two separate fields.
        if not primary.isdigit() or not secondary.isdigit() or len(secondary) > 3:
            return
        area = primary + secondary.zfill(3)
        street = (
            clean(a["SitusStreetNumber"])
            + " "
            + clean(a["SitusStreetName"])
            + unit(a["SitusUnit"])
        )
        city = a["SitusCity"]
        postal = clean(a["SitusZip"])[:5]
        value = amount(a["Land"], a["Imps"])
    elif c == "28":
        parcel = a["ASMT"]
        street = clean(a["StreetAddr"])
        city = (
            clean(a["FullSitusAddress1"]).partition(",")[2].strip().removesuffix(" CA")
        )
        postal = clean(a["Zip"])[:5]
        value = a["TotalLandImprValue"]
    elif c == "41":
        address = san_mateo_situs(a)
        if not address:
            return
        street, city = address
        value = 0
    elif c == "48":
        parcel = a["parcelid"]
        area = a["tac"]
        street = a["p_address"]
        city = a["sitecity"]
        value = amount(a["valland"], a["valimp"])
        district = SOLANO.get(clean(a["d_school"]).split(" ")[0])
        if not district or district not in TRAS[c].get(clean(area).zfill(6), {}):
            return
    elif c == "49":
        area = a["TaxRateArea"]
        street = a["SitusFormatted1"]
        city = clean(a["SitusFormatted2"]).removesuffix(" CA")
        value = a["Value601TotalLI"]
        rings = (row.get("geometry") or {}).get("rings") or []
        if rings:
            point = Polygon(rings[0]).representative_point()
            if not point.is_empty:
                x, y = point.coords[0]
    elif c == "38":
        area = a.get("tax_rate_area_code")
        parcel = a.get("parcel_number")
        street = format_sf(a)
        city = "SAN FRANCISCO"
        value = amount(
            a.get("assessed_land_value"), a.get("assessed_improvement_value")
        )
        x, y = a.get("the_geom", {}).get("coordinates", (None, None))
    else:
        raise ValueError(c)

    street = clean(street)
    parcel, area, city = clean(parcel), clean(area), clean(city)
    if (
        not area.isdigit()
        or len(area) > 6
        or not re.fullmatch(r"[0-9A-Za-z -]+", parcel)
        or not city
        or not re.match(r"^\d+\S*\s+\S", street)
        or not x
        or not y
        or not (-124 < x < -121 and 36.8 < y < 39.1)
    ):
        return
    code = area.zfill(6)
    if not TRAS[c].get(code):
        return
    return [
        c,
        parcel,
        code,
        street,
        city,
        postal if postal.isdigit() else "",
        round(x * 1e6),
        round(y * 1e6),
        int(value or 0),
    ]


def prepare(c):
    """Withhold conflicting parcel IDs and incomplete, unmapped records."""
    old = sf_codes() if c == "38" else None
    parcels = {}
    refused = set()
    seen = set()
    for row in stream(c):
        # The San Mateo archive can have multiple shapes per APN. Require
        # exactly one source row, even if a second row lacks a usable site.
        if c == "41":
            apn = row["attributes"]["APN"]
            if apn in seen:
                refused.add(apn)
            seen.add(apn)
        entry = normalize(c, row)
        if not entry or (old is not None and entry[2] not in old):
            continue
        key = entry[1]
        if key in parcels and parcels[key][2:6] != entry[2:6]:
            refused.add(key)
        else:
            parcels[key] = entry
    for key in refused:
        parcels.pop(key, None)
    # Intermediate data can be reproduced from the pinned downloads. Split
    # into small files on disk to keep a full rebuild memory efficient.
    by_number = defaultdict(list)
    for row in parcels.values():
        number = int(re.match(r"^\d+", row[3])[0])
        if number:
            by_number[number % SHARDS].append(row)
    folder = CACHE / ("index-" + c)
    folder.mkdir(exist_ok=True)
    for n in range(SHARDS):
        write_zip(folder / f"{n}.gz", by_number[n])
    meta = source(c)
    meta.pop("directory")
    meta.update(
        accepted=sum(map(len, by_number.values())),
        conflicts=len(refused),
        year=SF_YEAR if c == "38" else YEAR,
    )
    write_json(folder / "meta.json", meta)
    print(
        c,
        meta["accepted"],
        "indexed from",
        meta["count"],
        "conflicts",
        len(refused),
        flush=True,
    )


def publish():
    meta = {}
    prefixes = {}
    for name, areas in [
        ("addresses", ["43", "01", "28", "38", "48"]),
        ("san-mateo", ["41"]),
        ("sonoma", ["49"]),
    ]:
        out = DIRECTORY / name
        out.mkdir(exist_ok=True, parents=True)
        counts = Counter()
        parcel_index = defaultdict(list)
        for c in areas:
            info = json.loads((CACHE / f"index-{c}/meta.json").read_text())
            if info["modified"] != source(c)["modified"]:
                raise ValueError(f"Index needs refresh in {c}")
            meta[c] = info
        for n in range(SHARDS):
            rows = []
            for c in areas:
                batch = records(CACHE / f"index-{c}/{n}.gz")
                counts[c] += len(batch)
                rows.extend(batch)
            rows.sort(key=lambda d: (d[0], d[4], d[3].split(" ", 1)[-1], d[1]))
            for row in rows:
                key = re.sub(r"[^A-Z0-9]", "", row[1].upper())
                parcel_index[key[:2]].append([key, n])
            write_zip(out / f"{n}.gz", rows)
        for key, pairs in parcel_index.items():
            write_zip(out / f"apn-{key}.gz", sorted(pairs))
        prefixes[name] = sorted(parcel_index)
        for c in areas:
            if counts[c] != meta[c]["accepted"]:
                raise ValueError(f"Incomplete index in {c}")
    write_json(
        BASE / "src/data/parcels.json",
        {"shards": SHARDS, "prefixes": prefixes, "sources": meta},
    )


if __name__ == "__main__":
    counties = sys.argv[1:] or [*LAYERS, "38", "41", "publish"]
    for code in counties:
        if code == "publish":
            publish()
        else:
            prepare(code)
