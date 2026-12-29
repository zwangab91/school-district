"""Resolve reviewed BOE codes to official CDE directory entries.

Tax areas are *only* matched by BOE identifiers. The CDE directory supplies
district names, contact details and grade metadata, never parcel assignments.
"""

import csv
import io
import json
from concurrent.futures import ThreadPoolExecutor

from areas import COUNTIES
from bs4 import BeautifulSoup
from download import BASE, CACHE, YEAR, client, records, write_json, write_zip
from shapely.geometry import mapping, shape
from shapely.ops import polylabel

CDE = "https://sd.cde.ca.gov/SchoolDirectory/details?cdscode="
DIRECTORY = "https://sd.cde.ca.gov/schooldirectory/report?rid=dl1&tp=txt"

# County / BOE D_CODE -> CDE county-district code, pinned for 2026.
# The same joint district can appear in more than one county. Never join on name.
CODES = {
    "01": {
        18: "0161218",
        20: "0161119",
        21: "0161127",
        23: "0161143",
        24: "0161150",
        31: "0175093",
        32: "0161168",
        35: "0161192",
        42: "0161200",
        43: "0161242",
        45: "0161234",
        47: "0161259",
        52: "0161275",
        53: "0175101",
        54: "0161291",
        60: "0161309",
        62: "0175119",
        234: "0161176",
        236: "3976760",
    },
    "07": {
        26: "0761655",
        27: "0761663",
        28: "0761671",
        29: "0761705",
        30: "0761713",
        36: "0761747",
        37: "0761762",
        38: "0761770",
        43: "0761812",
        49: "0761630",
        50: "0761721",
        51: "0761648",
        54: "0761697",
        55: "0161200",
        57: "0761739",
        60: "0761754",
        63: "0761788",
        65: "0761796",
        71: "0761804",
    },
    "21": {
        15: "2165300",
        21: "2165334",
        22: "2165342",
        23: "2165359",
        24: "2165367",
        28: "2165391",
        29: "2165409",
        30: "2165425",
        33: "2165433",
        34: "2175002",
        37: "2165458",
        38: "2165474",
        41: "4970862",
        42: "2165466",
        43: "2165482",
        45: "2165417",
        47: "2173361",
        185: "2165318",
    },
    "28": {
        7: "2866258",
        8: "2866282",
        12: "2866241",
        13: "4870540",
        27: "2866290",
        62: "2866266",
    },
    "38": {3: "3868478"},
    "41": {
        28: "4168858",
        29: "4168866",
        30: "4168874",
        31: "4168882",
        33: "4168908",
        36: "4168916",
        44: "4168957",
        45: "4168965",
        48: "4168973",
        50: "4168981",
        52: "4168999",
        53: "4169005",
        54: "4169013",
        56: "4169021",
        60: "4169039",
        63: "4169088",
        66: "4168924",
        68: "4169047",
        70: "4169062",
        72: "4168890",
        75: "4168940",
        80: "4169070",
        256: "4168932",
    },
    "43": {
        53: "4369369",
        55: "4369377",
        60: "4369542",
        61: "4369385",
        63: "4369393",
        69: "4369419",
        75: "4369435",
        79: "4369450",
        80: "4369492",
        81: "4369500",
        82: "4369518",
        84: "4369526",
        96: "4369575",
        100: "4369617",
        101: "4369591",
        104: "3567504",
        105: "4369625",
        110: "4369633",
        111: "4369682",
        112: "4369690",
        127: "4369708",
        133: "4369401",
        134: "4369427",
        135: "4369468",
        137: "4369534",
        140: "4369609",
        141: "3567538",
        143: "4369484",
        148: "4373387",
        152: "4369583",
        158: "4369641",
        164: "5071217",
        165: "4369666",
        184: "4369674",
    },
    "48": {
        13: "4870524",
        14: "5772678",
        15: "4870532",
        34: "4870573",
        35: "4870581",
        157: "4870540",
        174: "3467413",
        175: "4870565",
        176: "5772702",
    },
    "49": {
        13: "4970615",
        14: "4970623",
        18: "4970649",
        19: "4970672",
        21: "4970680",
        25: "4970698",
        27: "4970714",
        31: "4970722",
        33: "4970730",
        40: "4970763",
        41: "4970789",
        43: "2165342",
        44: "4970797",
        46: "4970805",
        52: "4970813",
        53: "4970821",
        56: "4970839",
        57: "4970847",
        59: "4970854",
        72: "4970870",
        73: None,
        76: "4970896",
        79: "4970904",
        80: "4970912",
        85: "4970938",
        88: "4970961",
        91: "4970979",
        94: "4970995",
        96: "4971019",
        100: "4971035",
        101: "4970607",
        103: "4975390",
        104: "4970862",
        106: "2365599",
        107: "4970920",
        110: "2866241",
        111: "4970656",
        113: "4973882",
        116: "4970706",
        118: "2173361",
        120: "4970953",
        284: "4975358",
        309: "4970599",
        310: "4971001",
    },
}

PETALUMA = (
    "https://petalumacityschools.org/students-families/enroll/faqs#acc-block-357575"
)
SANTA_ROSA = "https://srla.srcschools.org/about-our-school/employment-opportunities"
HUSD = "https://hjh.husd.com/"
MOUNTAIN_HOUSE = "https://www.mtnhouse.k12.ca.us/"
# Verified sections in the county office's directory distinguish local
# school grades from districtwide charter and alternative offerings.
SONOMA = "https://www.scoe.org/directory/school-districts-and-schools#fs-panel-"
SOURCES = {
    "0161218": MOUNTAIN_HOUSE,
    "0175119": "https://www.sunol.k12.ca.us/new-student-enrollment",
    "0761663": "https://www.byronunionschooldistrict.us/article/2369604",
    "2165342": "https://www.marinschools.org/districts-schools/districts/marin-county-school-districts#fs-panel-33530",
    "3976760": "https://mhhs.lammersvilleschooldistrict.net/apps/pages/index.jsp?uREC_ID=1260277&type=d&pREC_ID=1481123",
    "4168916": "https://www.jsd.k12.ca.us/files/user/2781/file/BOUNDARY-BOOK-2026-2027%282%29.pdf",
    "4369427": "https://www.esuhsd.org/International-Student-Program/Program-Overview/",
    "4970599": "https://alexandervalleyusd.org/about-us/",
    "4970607": SONOMA + "11626",
    "4970615": SONOMA + "11465",
    "4970623": SONOMA + "11467",
    "4970649": SONOMA + "11469",
    "4970672": SONOMA + "11475",
    "4970722": SONOMA + "11485",
    "4970730": SONOMA + "11487",
    "4970789": SONOMA + "11495",
    "4970797": SONOMA + "11499",
    "4970805": SONOMA + "11644",
    "4970847": SONOMA + "11592",
    "4970854": PETALUMA,
    "4970862": PETALUMA,
    "4970870": SONOMA + "11598",
    "4970896": SONOMA + "11600",
    "4970904": SONOMA + "11602",
    "4970912": SANTA_ROSA,
    "4970920": SANTA_ROSA,
    "4970961": SONOMA + "11617",
    "4970979": SONOMA + "11620",
    "4970995": SONOMA + "11622",
    "4971001": "https://www.westsideusd.org/apps/spotlightmessages/13179",
    "4971019": SONOMA + "11628",
    "4971035": SONOMA + "11632",
    "4975390": HUSD,
}

# The state directory includes grades taught by charters, alternative
# programs and adult schools. Its extremes can be broader than the regular
# district coverage. Restrict exceptions to the reviewed agency pairs.
SEVENTH = {"4970862", "4970920"}
UPPER_ONLY = {
    # A separate elementary district and a unified district in one TRA.
    ("0161218", "3976760"): 9,
    ("4970599", "4975390"): 7,
    ("4971001", "4975390"): 7,
}
EXTRA_GRADES = {
    "elementary": {
        "0761663",
        "4168916",
        "4970722",
        "4970730",
        "4970797",
        "4970854",
        "4970870",
        "4970904",
        "4970961",
    },
    "high": {"4369427", "4970607"} | SEVENTH,
}


def grade_ranges(districts, codes):
    active = [code for code in codes if code in districts]
    elem = next((c for c in active if districts[c]["kind"] == "elementary"), None)
    older = next((c for c in active if districts[c]["kind"] != "elementary"), None)
    if not active or len(active) != int(bool(elem)) + int(bool(older)):
        raise ValueError(f"Review ambiguous district combination {codes}")
    spans = {}
    if older:
        secondary = districts[older]
        cds = secondary["cds"]
        if secondary["kind"] == "unified":
            if elem:
                pair = (districts[elem]["cds"], cds)
                if pair not in UPPER_ONLY:
                    raise ValueError(f"Review unified coverage for {pair}")
                start = UPPER_ONLY[pair]
            else:
                start = 0
        else:
            if secondary["low"] != "9" and cds not in EXTRA_GRADES["high"]:
                raise ValueError(f"Review secondary grade span for {cds}")
            start = 7 if cds in SEVENTH else 9
        stop = 8 if cds == "0175119" else 12
        if secondary["high"] not in ({"12", "Adult"} if stop == 12 else {"8"}):
            raise ValueError(f"Review upper grade for {cds}")
        spans[older] = [start, stop]
    if elem:
        lower = districts[elem]
        if (
            lower["high"] not in {"6", "8"}
            and lower["cds"] not in EXTRA_GRADES["elementary"]
        ):
            raise ValueError(f"Review elementary grade span for {elem}")
        stop = spans[older][0] - 1 if older else 8
        if stop not in (6, 8) or int(lower["high"]) < stop:
            raise ValueError(f"Review elementary and secondary grade spans for {codes}")
        spans[elem] = [0, stop]
    return spans


def fetch_directory():
    # Public district rows contain websites. Fetch grade ranges separately
    # because the downloadable file lists these only for individual schools.
    body = client().get(DIRECTORY, timeout=120)
    body.raise_for_status()
    rows = csv.DictReader(io.StringIO(body.content.decode("latin1")), delimiter="\t")
    agencies = {
        r["CDSCode"][:7]: r
        for r in rows
        if r["CDSCode"].endswith("0000000") and r["StatusType"] == "Active"
    }
    folder = CACHE / "directory"
    folder.mkdir(parents=True, exist_ok=True)

    def detail(key):
        agency = agencies[key]
        result = client().get(CDE + key + "0000000", timeout=40)
        result.raise_for_status()
        page = BeautifulSoup(result.content, "html.parser")
        table = {}
        for tr in page.select("tr"):
            cols = [cell.get_text(" ", strip=True) for cell in tr.select("td,th")]
            if len(cols) == 2:
                table[cols[0]] = cols[1]
        data = [
            agency["District"],
            table["Low Grade"],
            table["High Grade"],
            agency["WebSite"],
            agency["DOCType"],
            agency["Phone"],
        ]
        write_json(folder / f"{key}.json", data)

    ids = sorted({i for county in CODES.values() for i in county.values() if i})
    with ThreadPoolExecutor(max_workers=3) as pool:
        list(pool.map(detail, ids))


def build_county(county):
    data = records(CACHE / f"boe-{county}.gz")
    geo = data.pop("shapes")
    features, districts = [], {}
    for code, info in data["districts"].items():
        cds = CODES[county][int(code[2:])]
        if not cds:
            # Kashia is closed in the CDE directory. Do not substitute another
            # elementary district for a separate BOE designation.
            continue
        name, low, high, website, kind, phone = json.loads(
            (CACHE / "directory" / f"{cds}.json").read_text()
        )
        if not kind.lower().startswith(info["kind"]):
            raise ValueError(f"BOE/CDE district types disagree: {code} / {name}")
        districts[code] = dict(
            **info, cds=cds, name=name, website=website, phone=phone, low=low, high=high
        )
        if code in geo:
            polygon = shape(geo[code])
            largest = max(getattr(polygon, "geoms", [polygon]), key=lambda p: p.area)
            label = polylabel(largest, tolerance=0.0001)
            districts[code]["center"] = [round(label.x, 6), round(label.y, 6)]
            districts[code]["bounds"] = [round(x, 7) for x in polygon.bounds]
            features.append(
                {
                    "type": "Feature",
                    "id": code,
                    "properties": {"code": code},
                    "geometry": geo[code],
                }
            )
    if set(CODES[county]) != {int(code[2:]) for code in data["districts"]}:
        raise ValueError(f"Review new/removed BOE districts in {county}")
    data["districts"] = districts
    # A unified district can play different roles across tax rate areas.
    for tra, codes in data["lookup"].items():
        data["lookup"][tra] = grade_ranges(districts, codes)

    for code, record in districts.items():
        record["ranges"] = sorted(
            {tuple(d[code]) for d in data["lookup"].values() if code in d}
        )
        if len(record["ranges"]) > 1:
            if code != "490103" or record["ranges"] != [(0, 12), (7, 12)]:
                raise ValueError(f"Review overlapping districts in {code}")
            # Healdsburg Unified has a smaller K–6 footprint than its 7–12 area.
            lower = shape(geo[code])
            for elementary in ["490309", "490310"]:
                lower = lower.difference(shape(geo[elementary]))
            features.append(
                {
                    "type": "Feature",
                    "id": code + "-lower",
                    "properties": {"code": code, "lower": True},
                    "geometry": mapping(lower),
                }
            )

    # Export per-district geometry separately from the source table to make
    # it impossible for a marker location to determine an attendance result.
    directory = BASE / "public" / "records"
    directory.mkdir(exist_ok=True, parents=True)
    write_zip(
        directory / f"boundaries-{county}.gz",
        {"type": "FeatureCollection", "features": features},
    )
    return data


def build(refresh_education=False):
    from colors import build as assign_colors
    from education import build as education_map

    directory = BASE / "src" / "data"
    directory.mkdir(exist_ok=True, parents=True)
    catalog, lookup = {}, {}
    for county, name in COUNTIES.items():
        data = build_county(county)
        lookup[county] = data.pop("lookup")
        catalog[county] = dict(name=name, **data)
    write_json(
        directory / "catalog.json",
        {"year": YEAR, "counties": catalog, "gradeSources": SOURCES},
    )
    write_json(directory / "tax-areas.json", lookup, compact=True)
    if refresh_education:
        education_map()
    assign_colors()


if __name__ == "__main__":
    import sys

    if "--fetch" in sys.argv:
        fetch_directory()
    build(refresh_education="--fetch" in sys.argv)
