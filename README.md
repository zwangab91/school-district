# Nestline

A Bay Area home search with independently traceable school district records.

## District data

The [California State Board of Equalization](https://www.boe.ca.gov/maps/santaclaraco.htm) publishes a table of districts for each county's tax rate areas (TRAs) and a separate polygon layer. This project uses the table for lookups and the polygons for display. The joint key includes the county, roll year and six-digit TRA. A district name, city, ZIP code, or position on the map can never establish a property's assignment.

- The 2026 snapshot covers Alameda, Contra Costa, Marin, Napa, San Francisco, San Mateo, Santa Clara, Solano and Sonoma. It contains 7,083 TRA records. The [catalog](src/data/catalog.json) gives the exact BOE service URL, source item, edit timestamps, original agency labels, grade ranges, and unmapped areas for each county.
- BOE categories 02, 03 and 04 are elementary, high and unified districts. We retain parent entries and explicitly exclude bond-only areas and school facilities improvement districts. A BOE name which cannot be reconciled to an active district is withheld. In particular, the 2026 table contains a Kashia row while the [CDE directory](https://sd.cde.ca.gov/SchoolDirectory/details?cdscode=49708880000000) records it as closed.
- The [California Department of Education](https://www.cde.ca.gov/ds/si/ds/pubschls.asp) supplies active status, display names, contact data, and grade metadata. The reviewed identifier table in [districts.py](scripts/records/districts.py) disambiguates joint districts, taxing names and district types. Reporting grades can include charter or alternative programs. Where the elementary and high school districts meet at grade 7, see [Petaluma City Schools](https://petalumacityschools.org/students-families/enroll/faqs) and [Sonoma County Office of Education](https://www.scoe.org/directory/school-districts-and-schools). The lower and upper grade footprints for Healdsburg differ.
- District geography is dissolved from the published BOE polygons. We retain islands and holes and repair invalid rings using even-odd linework. The agencies publish some table entries with no matching polygon and vice versa. We do not fill these gaps. Boundaries support browsing and are subject to the BOE's accuracy limitations.
- A district is distinct from a particular school, admission, transfer, enrollment eligibility, or an available seat. The [Santa Clara County Office of Education](https://www.sccoe.org/resources/families/Pages/School-District-Locator.aspx) refers families to the assessor for district identification and to the district for school placement.

## Rebuild the boundary snapshot

The published files are included. Python is only needed to refresh and audit the data.

```sh
python3 -m venv .venv
.venv/bin/pip install -r scripts/records/requirements.txt
.venv/bin/python scripts/records/areas.py
.venv/bin/python scripts/records/districts.py --fetch
.venv/bin/python -m unittest discover -s scripts/records
```

Reassess identifiers, coverage exceptions and grade ranges before changing roll years. Sources are live government services and can change after a release.
