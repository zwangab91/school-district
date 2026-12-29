"""Check the publication-specific reference columns, independently of parcel data."""

import json
from unittest import TestCase

from guides import DATA, EDITIONS


class StreetReferencesTest(TestCase):
    @classmethod
    def setUpClass(cls):
        cls.book = json.loads((DATA / "street-references.json").read_text())

    def test_address_columns(self):
        rows = self.book["4369369"]
        self.assertEqual(sum(map(len, rows.values())), 1154)
        for entries in rows.values():
            for page, postal, low, high, side in entries:
                self.assertTrue(1 <= page <= EDITIONS["4369369"][1])
                self.assertRegex(postal, r"^9\d{4}$")
                self.assertTrue(0 <= low <= high and high > 0)
                self.assertIn(side, ("E", "O", "B"))
        self.assertIn([23, "95116", 472, 677, "B"], rows["S SUNSET AVE"])
        self.assertFalse(
            any(lo <= 854 <= hi for _, _, lo, hi, _ in rows["S SUNSET AVE"])
        )
        self.assertIn([3, "95127", 0, 48, "B"], rows["N CAPITOL AVE"])

    def test_no_campus_columns(self):
        rows = self.book["4168916"]
        self.assertEqual(sum(map(len, rows.values())), 461)
        for entries in rows.values():
            for page, postal, number, note in entries:
                self.assertTrue(4 <= page <= EDITIONS["4168916"][1])
                self.assertRegex(postal, r"^94\d{3}$")
                self.assertTrue(number)
                self.assertNotRegex(number, "K-5|6-8|K-8")
                self.assertIn(
                    note,
                    ("", "NOT ACCOUNTED FOR", "BRISBANE DISTRICT", "S.S.F. UNIFIED"),
                )
        self.assertIn(
            [4, "94014", "490 THROUGH 549", "NOT ACCOUNTED FOR"], rows["ABBOT AVENUE"]
        )
