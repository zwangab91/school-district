from copy import deepcopy
from unittest import TestCase

from parcels import format_sf, normalize


class ParcelTest(TestCase):
    def test_address_range(self):
        self.assertEqual(
            format_sf({"property_location": "0366 0350 JEFFERSON           ST0000"}),
            "350–366 JEFFERSON ST",
        )
        self.assertFalse(format_sf({"property_location": ""}))

    def test_alameda(self):
        row = {
            "attributes": {
                "APN": "1-113-2-1",
                "TRAPrimary": "17",
                "TRASecondary": "014",
                "SitusStreetNumber": "750",
                "SitusStreetName": "4TH ST",
                "SitusUnit": "",
                "SitusCity": "OAKLAND",
                "SitusZip": "94607",
                "Land": 1,
                "Imps": 2,
            },
            "centroid": {"x": -122.26, "y": 37.8},
        }
        self.assertEqual(
            normalize("01", row)[:5],
            ["01", "1-113-2-1", "017014", "750 4TH ST", "OAKLAND"],
        )
        for field, value in [
            ("APN", ""),
            ("TRAPrimary", None),
            ("TRASecondary", "0097"),
            ("SitusCity", ""),
            ("SitusStreetNumber", ""),
        ]:
            bad = deepcopy(row)
            bad["attributes"][field] = value
            self.assertIsNone(normalize("01", bad))

    def test_coordinates_cannot_select_a_district(self):
        row = {
            "attributes": {
                "APN": "30740036",
                "TRA": "010003",
                "HOUSE_NUM": "831",
                "HOUSE_SUFF": "",
                "ST_DIR": "",
                "ST_NAME": "GALE",
                "ST_TYP": "DR",
                "UNIT_NUM": "",
                "CITY": "CAMPBELL",
                "SITUS_ZIP": "95008",
                "LAND": 1,
                "IMPROV": 2,
            },
            "centroid": {"x": -121.96422, "y": 37.292692},
        }
        first = normalize("43", row)
        row["centroid"] = {"x": -123, "y": 38}
        self.assertEqual(first[:6], normalize("43", row)[:6])
        row["attributes"]["TRA"] = "000000"
        self.assertIsNone(normalize("43", row))
