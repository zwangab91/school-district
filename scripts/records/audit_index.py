"""Full offline integrity pass over published address and APN files."""

import json
import re
from collections import Counter

from download import BASE, records
from parcels import DIRECTORY, TRAS


def audit():
    manifest = json.loads((BASE / "src/data/parcels.json").read_text())
    sites = json.loads((BASE / "src/data/sites.json").read_text())
    assert sites["shards"] == manifest["shards"]
    assert not (manifest["sources"].keys() & sites["sources"].keys())
    assert not (manifest["prefixes"].keys() & sites["prefixes"].keys())
    count = Counter()
    for group, prefixes in (manifest["prefixes"] | sites["prefixes"]).items():
        folder = DIRECTORY / group
        references = Counter()
        seen = set()
        for n in range(manifest["shards"]):
            for c, apn, area, street, city, postal, x, y, value in records(
                folder / f"{n}.gz"
            ):
                assert (c == "49") == (group == "sonoma")
                assert (c == "41") == (group == "san-mateo")
                assert city
                if c in sites["sources"]:
                    assert sites["sources"][c]["group"] == group
                    assert not area and not value and postal
                    if c == "07":
                        assert re.fullmatch(r"\d{3}-\d{3}-\d{3}-\d", apn)
                    if c == "21":
                        assert re.fullmatch(r"\d{3}-\d{3}-\d{2}", apn)
                else:
                    assert manifest["sources"][c] and TRAS[c][area]
                assert (c, apn) not in seen
                seen.add((c, apn))
                assert int(re.match(r"^\d+", street)[0]) % manifest["shards"] == n
                assert -124000000 < x < -121000000 and 36800000 < y < 39100000
                key = re.sub("[^A-Z0-9]", "", apn.upper())
                references[(key, n)] += 1
                count[c] += 1
        for prefix in prefixes:
            for key, n in records(folder / f"apn-{prefix}.gz"):
                assert key.startswith(prefix)
                references[(key, n)] -= 1
        assert all(v == 0 for v in references.values())
    sources = manifest["sources"] | sites["sources"]
    assert count == {c: r["accepted"] for c, r in sources.items()}
    print(
        f"Checked all {count.total():,} parcels and APN references in {len(count)} counties."
    )


if __name__ == "__main__":
    audit()
