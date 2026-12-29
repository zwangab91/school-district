"""Color adjacent and overlapping districts by agency, across county lines."""

import json

from download import BASE, records, write_json
from shapely import STRtree
from shapely.geometry import shape

DATA = BASE / "src/data"
# Preserve the visual identity of the first view. Keys are statewide agency
# IDs so joint districts retain their color on either side of a county line.
START = {
    "4369393": 0,  # Campbell Union
    "4369575": 1,  # Moreland
    "4369385": 2,  # Cambrian
    "4369666": 3,  # San Jose Unified
    "4369708": 4,  # Union Elementary
    "4369419": 5,  # Cupertino Union
    "4369526": 5,  # Los Gatos Union
    "4369682": 3,  # Saratoga Union
    "4369542": 2,  # Luther Burbank
    "4369674": 4,  # Santa Clara Unified
    "4369401": 7,  # Campbell Union High
    "4369534": 6,  # Los Gatos-Saratoga Union High
    "4369468": 8,  # Fremont Union High
    "3868478": 0,  # San Francisco Unified
    "0161127": 2,  # Albany
}


def neighbors():
    graph = {}
    catalog = json.loads((DATA / "catalog.json").read_text())["counties"]
    for data in catalog.values():
        for d in data["districts"].values():
            graph[d["cds"]] = set()
    # Keep the same colors when switching the map source. Build adjacency
    # separately to avoid comparing polygons from different editions.
    for family in ("boundaries", "education"):
        geo, ids = [], []
        for county, data in catalog.items():
            path = BASE / f"public/records/{family}-{county}.gz"
            for feature in records(path)["features"]:
                geo.append(shape(feature["geometry"]))
                code = feature["properties"]["code"]
                ids.append(data["districts"][code]["cds"])
        add_edges(geo, ids, graph)
    return graph


def add_edges(geo, ids, graph):
    tree = STRtree(geo)
    for i, area in enumerate(geo):
        # Include boundaries separated by small rounding/repair gaps (<12 m).
        # This tolerance is visual only. It never changes the geometry.
        for j in tree.query(area, predicate="dwithin", distance=0.0001):
            if ids[i] != ids[j]:
                graph[ids[i]].add(ids[j])


def colors(graph):
    palette = json.loads((BASE / "src/map/palette.json").read_text())
    lines = [bytes.fromhex(line[1:]) for line, _, _ in palette]
    count = len(lines)
    distance = [[sum((a - b) ** 2 for a, b in zip(x, y)) for y in lines] for x in lines]
    used = dict(START)

    def adjacent(k):
        return {used[n] for n in graph[k] if n in used}

    # Saturation-degree order prioritizes districts with few available
    # colors. Prefer a large distance to the nearest neighboring line color.
    while todo := graph.keys() - used.keys():
        key = max(todo, key=lambda k: (len(adjacent(k)), len(graph[k]), k))
        nearby = adjacent(key)
        available = [i for i in range(count) if i not in nearby]
        if not available:
            raise ValueError(f"Review palette for {key}")

        def score(i, nearby=nearby):
            deltas = [distance[i][other] for other in nearby]
            return min(deltas, default=0), sum(deltas), -list(used.values()).count(i)

        used[key] = max(available, key=score)
    if set(used) != set(graph) or any(used[k] in adjacent(k) for k in graph):
        raise ValueError("Recheck map colors for the updated catalog")
    return used


def build():
    graph = neighbors()
    write_json(DATA / "district-colors.json", colors(graph))
    print(
        len(graph), "districts,", sum(map(len, graph.values())) // 2, "adjacent pairs"
    )


if __name__ == "__main__":
    build()
