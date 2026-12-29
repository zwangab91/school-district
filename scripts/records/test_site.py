import unittest

from contra_costa import site
from marin_sites import build


class MarinSites(unittest.TestCase):
    def setUp(self):
        self.address = {
            "PrimaryID": "Y",
            "Number": "25",
            "Street": "BUENA VISTA",
            "Formatted": "25 BUENA VISTA ",
            "Parcel": "00612119",
            "PropID": "006-121-19",
            "MailCity": "SAN ANSELMO",
            "ZipCode": "94960",
            "Long_X": -122.558448,
            "Lat_Y": 37.977599,
            "PreDir": "",
            "PostDir": "",
            "Suffix": "",
            "AddressType": "",
            "Fraction": "",
            "UnitCode": None,
            "Unit": " ",
        }
        self.parcel = {"Parcel": "00612119", "Prop_ID": "006-121-19"}

    def test_county_match(self):
        row = build([self.address], [self.parcel])
        self.assertEqual(
            row,
            [
                [
                    "21",
                    "006-121-19",
                    "",
                    "25 BUENA VISTA",
                    "SAN ANSELMO",
                    "94960",
                    -122558448,
                    37977599,
                    0,
                ]
            ],
        )
        with_unit = {
            **self.address,
            "Formatted": "25 BUENA VISTA APT 2",
            "UnitCode": "APT",
            "Unit": "2",
        }
        self.assertEqual(build([with_unit], [self.parcel])[0][3], "25 BUENA VISTA #2")

    def test_no_ambiguous_primary_or_missing_units(self):
        a, p = self.address, self.parcel
        for addresses, parcels in [
            ([a, a], [p]),
            ([a], [p, p]),
            ([a], []),
            ([a], [{**p, "Prop_ID": "006-121-18"}]),
            ([{**a, "UnitCode": "APT", "Unit": "2"}], [p]),
            ([{**a, "PrimaryID": "N"}], [p]),
            ([{**a, "Fraction": "1/2"}], [p]),
        ]:
            self.assertEqual(build(addresses, parcels), [])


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
