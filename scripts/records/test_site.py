import unittest

from contra_costa import site


class TestSite(unittest.TestCase):
    def setUp(self):
        self.r = {
            "APN": "196150013",
            "APN_CHECK": "7",
            "S_STR_NM": "EL PINTADO",
            "S_STR_NBR": "562",
            "S_STR_SUF": "",
            "S_FRAC": "",
            "S_APT_NBR": "A",
            "S_CTY_ABBR": "DAN",
            "S_ZIP": 94526,
        }

    def test_address_only(self):
        self.assertEqual(
            site(self.r),
            [
                "07",
                "196-150-013-7",
                "",
                "562 EL PINTADO #A",
                "DANVILLE",
                "94526",
            ],
        )

    def test_incomplete_or_ambiguous(self):
        for field, value in {
            "APN": "1961500137",
            "APN_CHECK": "",
            "S_STR_NM": "",
            "S_STR_NBR": "0",
            "S_FRAC": "1/2",
            "S_APT_NBR": "A/B",
            "S_CTY_ABBR": "?",
            "S_ZIP": 0,
        }.items():
            with self.subTest(field=field):
                self.assertIsNone(site({**self.r, field: value}))
