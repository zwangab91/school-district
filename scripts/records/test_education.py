import json
import unittest

from download import BASE, records
from education import (
    DIGEST,
    EDITION,
    ELEMENTARY,
    HEALDSBURG,
    ITEM,
    VERSION,
    agencies,
    validate_feature,
)
from shapely.geometry import Point, box, mapping, shape


class EducationMapTest(unittest.TestCase):
    def test_all_districts(self):
        index = json.loads((BASE / "src/data/education.json").read_text())
        self.assertEqual(index["item"], ITEM)
        self.assertEqual(index["version"], VERSION)
        self.assertEqual(index["sha256"], DIGEST)
        self.assertEqual(index["edition"], EDITION)
        known = agencies()
        self.assertEqual(set(index["districts"]), set(known))
        geometries = {}
        for file in (BASE / "public/records").glob("education-*.gz"):
            d = records(file)
            self.assertEqual((d["item"], d["version"]), (ITEM, VERSION))
            for feature in d["features"]:
                properties = feature["properties"]
                cds, code = properties["cds"], properties["code"]
                geom = shape(feature["geometry"])
                self.assertTrue(geom.is_valid and geom.area > 0)
                self.assertEqual(code, known[cds][0])
                self.assertEqual(file.stem[-2:], code[:2])
                if properties.get("lower"):
                    self.assertEqual(cds, HEALDSBURG)
                    lower = geom
                    continue
                self.assertNotIn(cds, geometries)
                geometries[cds] = geom
                reference = index["districts"][cds]
                self.assertEqual(reference["code"], code)
                self.assertEqual(
                    reference["bounds"], [round(x, 8) for x in geom.bounds]
                )
                self.assertTrue(geom.contains(Point(reference["center"])))
        self.assertEqual(set(geometries), set(known))
        self.assertEqual(len(geometries), 166)
        self.assertLess(lower.area, geometries[HEALDSBURG].area)
        combined = lower
        for cds in ELEMENTARY:
            inner = geometries[cds]
            self.assertEqual(lower.intersection(inner).area, 0)
            combined = combined.union(inner)
        self.assertTrue(combined.equals(geometries[HEALDSBURG]))

    def test_source_identity(self):
        cds = "4369575"
        d = agencies()[cds][1]
        props = {
            "Year": EDITION,
            "CDCode": cds,
            "CDSCode": cds + "0000000",
            "DistrictName": d["name"],
            "DistrictType": "Elementary",
            "GradeLowCensus": "KG",
            "GradeHighCensus": "08",
        }
        row = {"geometry": mapping(box(0, 0, 1, 1)), "properties": props}
        self.assertEqual(validate_feature(cds, d, row).area, 1)
        for key in props:
            bad = {**props, key: "01"}
            with self.subTest(field=key), self.assertRaises(ValueError):
                validate_feature(cds, d, {**row, "properties": bad})
