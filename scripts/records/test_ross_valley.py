from unittest import TestCase

from download import records
from ross_valley import MARIN, address_key, index


class ResidenceLinksTest(TestCase):
    def test_exact_entries_only(self):
        rows = records(MARIN / "ross-valley.gz")["rows"]
        self.assertEqual(len(rows), 8157)
        self.assertEqual(
            rows["006-121-19"], ["25 BUENA VISTA", "SAN ANSELMO", "94960", 30]
        )
        self.assertEqual(rows["001-025-14"], ["62 REDWOOD RD", "FAIRFAX", "94930", 163])
        self.assertEqual(
            rows["006-201-22"], ["226 ALEXANDER AVE", "SAN RAFAEL", "94901", 3]
        )
        for street, town, postal, page in rows.values():
            self.assertIn(town, ["SAN ANSELMO", "FAIRFAX", "SAN RAFAEL"])
            self.assertTrue(street and postal and 1 <= page <= 246)

    def test_uniqueness_and_exact_address(self):
        street = "25 BUENA VISTA"
        row = {"Formatted": street + "  ", "MailCity": "SAN ANSELMO"}
        site = ["21", "006-121-19", "", street, "SAN ANSELMO", "94960"]
        page = {address_key(street, "San Anselmo"): [30]}
        self.assertTrue(index(page, [row], [site]))
        self.assertFalse(index(page, [row, row], [site]))
        self.assertFalse(index({next(iter(page)): [30, 30]}, [row], [site]))
        for other in [
            ("25 1/2 BUENA VISTA", "San Anselmo"),
            ("25 BUENA VISTA #A", "San Anselmo"),
            ("25 BUENA VISTA RD", "San Anselmo"),
            ("25 N BUENA VISTA", "San Anselmo"),
            ("25 BUENA VISTA", "Fairfax"),
            ("25 BUENA VISTA", "94960"),
        ]:
            with self.subTest(other=other):
                self.assertFalse(index({address_key(*other): [30]}, [row], [site]))
