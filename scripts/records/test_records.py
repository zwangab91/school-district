import json
import unittest

from areas import COUNTIES, crosswalk
from colors import colors, neighbors
from download import BASE, records
from shapely.geometry import shape


class DistrictTest(unittest.TestCase):
    def test_adjacent_districts_have_distinct_colors(self):
        graph = neighbors()
        palette = json.loads((BASE / "src/map/palette.json").read_text())
        actual = json.loads((BASE / "src/data/district-colors.json").read_text())
        self.assertEqual(actual, colors(graph))
        self.assertGreaterEqual(len(graph), 166)
        for key, adjacent in graph.items():
            for other in adjacent:
                self.assertNotEqual(palette[actual[key]], palette[actual[other]])

    @classmethod
    def setUpClass(cls):
        cls.catalog = json.loads((BASE / "src/data/catalog.json").read_text())
        cls.areas = json.loads((BASE / "src/data/tax-areas.json").read_text())

    def test_nine_counties(self):
        self.assertEqual(self.catalog["year"], 2026)
        self.assertEqual(set(self.areas), set(COUNTIES))
        self.assertEqual(sum(map(len, self.areas.values())), 7083)
        self.assertEqual(
            len(
                {
                    d["cds"]
                    for county in self.catalog["counties"].values()
                    for d in county["districts"].values()
                }
            ),
            166,
        )

    def test_coverage(self):
        for county, mapping in self.areas.items():
            reference = self.catalog["counties"][county]
            collection = records(BASE / f"public/records/boundaries-{county}.gz")
            drawn = {
                feature["properties"]["code"] for feature in collection["features"]
            }
            for feature in collection["features"]:
                polygon = shape(feature["geometry"])
                self.assertTrue(polygon.is_valid and not polygon.is_empty)
                self.assertTrue(-124 < polygon.bounds[0] < polygon.bounds[2] < -121)
            for tra, rows in mapping.items():
                self.assertRegex(tra, r"^\d{6}$")
                grades = set()
                for code, (lo, hi) in rows.items():
                    self.assertIn(code, drawn)
                    self.assertEqual(code[:2], county)
                    district = reference["districts"][code]
                    self.assertNotRegex(district["raw"], "-BLO|SFID")
                    self.assertRegex(district["cds"], r"^\d{7}$")
                    self.assertIn([lo, hi], district["ranges"])
                    self.assertTrue(0 <= lo <= hi <= 12)
                    covered = set(range(lo, hi + 1))
                    self.assertFalse(covered.intersection(grades))
                    grades.update(covered)

    def test_campbell_and_unified(self):
        self.assertEqual(
            self.areas["43"]["010025"], {"430063": [0, 8], "430133": [9, 12]}
        )
        self.assertEqual(self.areas["38"]["001000"], {"380003": [0, 12]})
        self.assertNotIn("091009", self.areas["43"])

    def test_split_middle_grades(self):
        self.assertTrue(
            any(
                d.get("490059") == [0, 6] and d.get("490104") == [7, 12]
                for d in self.areas["49"].values()
            )
        )

    def test_no_implicit_match(self):
        # Neither a lookalike district name nor an identical code in another
        # county is a reason to accept a duplicate or out-of-scope TRA.
        attributes = {
            "CO": "43",
            "PARENT": "True",
            "DIST_TYPE": "04",
            "TRA": "002000",
            "DISTRICT": "GILROY",
            "D_CODE": "0143",
        }
        row = {"attributes": attributes}
        with self.assertRaises(ValueError):
            crosswalk([row, row], "43")
        with self.assertRaises(ValueError):
            crosswalk([row], "01")
        attributes["PARENT"] = "False"
        with self.assertRaises(ValueError):
            crosswalk([row], "43")


if __name__ == "__main__":
    unittest.main()
