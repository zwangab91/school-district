"""County situs indexes, kept separate from parcels with verified tax areas."""

import json
import re
from collections import defaultdict

from download import BASE, write_json, write_zip
from parcels import DIRECTORY, SHARDS

MANIFEST = BASE / "src/data/sites.json"


def publish(group, county, rows, info):
    """Never include a tax area in an address-only file."""
    manifest = (
        json.loads(MANIFEST.read_text())
        if MANIFEST.exists()
        else {"shards": SHARDS, "prefixes": {}, "sources": {}}
    )
    assert manifest["shards"] == SHARDS
    out = DIRECTORY / group
    out.mkdir(parents=True, exist_ok=True)
    seen = set()
    shards = defaultdict(list)
    index = defaultdict(list)
    for row in rows:
        code, apn, area, street, city, postal, x, y, value = row
        assert code == county and not area and not value and city and postal
        compact = re.sub("[^A-Z0-9]", "", apn)
        assert compact and compact not in seen
        seen.add(compact)
        assert -124000000 < x < -121000000 and 36800000 < y < 39100000
        number = int(re.match(r"^[1-9]\d*", street)[0])
        n = number % SHARDS
        shards[n].append(row)
        index[compact[:2]].append([compact, n])
    assert len(seen) == info["accepted"]
    for n in range(SHARDS):
        write_zip(out / f"{n}.gz", sorted(shards[n], key=lambda r: (r[4], r[3], r[1])))
    for prefix, pairs in index.items():
        write_zip(out / f"apn-{prefix}.gz", sorted(pairs))
    manifest["prefixes"][group] = sorted(index)
    manifest["sources"][county] = {**info, "group": group}
    write_json(MANIFEST, manifest)
    print(group, len(seen), "of", info["count"], "address records")
