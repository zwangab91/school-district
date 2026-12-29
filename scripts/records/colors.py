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


def layer_overlaps():
    """Visual emphasis only. Keep each map's overlapping grades independent."""
    catalog = json.loads((DATA / "catalog.json").read_text())["counties"]
    areas = json.loads((DATA / "tax-areas.json").read_text())
    pairs = {"education": set(), "tax": set()}
    upper, lower = [], []
    for county, data in catalog.items():
        districts = data["districts"]
        # Tax outlines are unions of TRAs. Read the contributing agencies
        # directly so rounding along a shared edge cannot add a neighbor.
        for codes in areas[county].values():
            if len(codes) == 2:
                a, b = sorted(codes, key=lambda k: codes[k][0])
                pairs["tax"].add((districts[a]["cds"], districts[b]["cds"]))

        # Compare CDE polygons with one another, never with a parcel or a
        # tax outline. Joint districts may be stored in different counties.
        for f in records(BASE / f"public/records/education-{county}.gz")["features"]:
            props = f["properties"]
            d = districts[props["code"]]
            grades = d["ranges"]
            if grades == [[0, 12]]:
                continue
            split = len(grades) > 1
            is_upper = not props.get("lower") and (split or grades[0][0] >= 7)
            (upper if is_upper else lower).append((shape(f["geometry"]), d["cds"]))

    tree = STRtree([polygon for polygon, _ in upper])
    for polygon, a in lower:
        for j in tree.query(polygon):
            other, b = upper[j]
            # A positive-area intersection excludes shared edges and corners.
            if a != b and polygon.relate_pattern(other, "2********"):
                pairs["education"].add((a, b))
    return {key: [list(pair) for pair in sorted(rows)] for key, rows in pairs.items()}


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
    write_json(DATA / "layer-overlaps.json", layer_overlaps(), compact=True)
    print(
        len(graph), "districts,", sum(map(len, graph.values())) // 2, "adjacent pairs"
    )


if __name__ == "__main__":
    build()
