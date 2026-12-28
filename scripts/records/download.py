"""Shared data pipeline functions for direct agency downloads.

The Assessor refreshes the *same* ArcGIS item across years. Never infer the year
from its persistent URL. Verify the actual layer at both ends of the download.
"""

import gzip
import json
from pathlib import Path

import requests
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry

BASE = Path(__file__).resolve().parents[2]
YEAR = 2026
CACHE = BASE / ".cache" / str(YEAR)
ASR = "https://services6.arcgis.com/BRNxRvKPYa4vNEI7/arcgis/rest/services/PCLS_AIMS_RY2020/FeatureServer/1"
# Omit non-parcel cartography and any owner, exemption, or transfer information.
PARCELS = "FEATURE IN ('PAR','PARCEL')"
FIELDS = "OBJECTID,APN,TRA,HOUSE_NUM,HOUSE_SUFF,ST_DIR,ST_NAME,ST_TYP,UNIT_NUM,CITY,SITUS_ZIP,LAND,IMPROV"


def client():
    session = requests.Session()
    policy = Retry(
        total=5, backoff_factor=1.5, status_forcelist=[429, 500, 502, 503, 504]
    )
    session.mount("https://", HTTPAdapter(max_retries=policy))
    return session


def request(session, url, **params):
    res = session.get(url, params={"f": "json", **params}, timeout=(20, 120))
    res.raise_for_status()
    data = res.json()
    if "error" in data:
        raise ValueError(data["error"])
    return data


def cache(path, data):
    tmp = path.with_suffix(".part")
    with gzip.open(tmp, "wt", encoding="utf8", compresslevel=4) as out:
        json.dump(data, out, separators=(",", ":"))
    tmp.replace(path)


def records(path):
    with gzip.open(path, "rt", encoding="utf8") as src:
        return json.load(src)


def write_json(path, data, compact=False):
    path.write_text(
        json.dumps(
            data,
            separators=(",", ":") if compact else None,
            indent=None if compact else 2,
            sort_keys=True,
        )
        + "\n"
    )


def write_zip(path, data):
    body = json.dumps(data, separators=(",", ":"), ensure_ascii=False).encode()
    path.write_bytes(gzip.compress(body, mtime=0))
