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

## Parcel records

The [parcel manifest](src/data/parcels.json) lists the publishers, database versions, retrieval dates and accepted record counts. The [source links](src/lib/sources.ts) are generated from the exact APN, county, roll year and TRA for each result. Visitors can repeat the check in the [state's county maps](https://www.boe.ca.gov/maps/) using the six-digit TRA.

| County publication | Field for the state join |
| --- | --- |
| [Alameda County parcel boundaries](https://data.acgov.org/datasets/2b026350b5dd40b18ed7a321fdcdba81_0/about) | TRAPrimary and TRASecondary, each padded to three digits |
| [Napa County public parcels](https://www.arcgis.com/home/item.html?id=eef5363332e04774a6f52dfd40a04062) | TRA for active assessments |
| [San Francisco Assessor-Recorder](https://data.sf.gov/Housing-and-Buildings/Assessor-Historical-Secured-Property-Tax-Rolls/wv5m-vpq2) | tax_rate_area_code, closed 2025 roll |
| [Santa Clara County Assessor](https://asr.santaclaracounty.gov/online-services/property-search/search-by-map) | TRA from the assessor’s current roll layer, pinned to AIMS_PCLSRY2026 |
| [Solano County parcels](https://www.arcgis.com/home/item.html?id=4edbdc0200684ec7b851bebb26ae40cb) | tac of active situs parcels, checked against d_school |
| [County of Sonoma, Clerk Recorder Assessor](https://socogis.sonomacounty.ca.gov/map/rest/services/CRAPublic/ParcelsPublic/MapServer/0) | TaxRateArea of active 2026 assessments |

Alameda and Napa publish current snapshots without a parcel-level year column. We join those December snapshots to the 2026 BOE table. We require the 2025 and 2026 BOE entries to agree before displaying a San Francisco closed-roll result. A parcel may have changed since a release. Check with the county for any discrepancy. Taxing jurisdiction and school enrollment are distinct questions.

Address results are suggestions. Select the exact parcel, including the correct unit and APN. A street range is retained as a range. We skip conflicting records, missing addresses and unavailable district associations. Search runs locally against compressed subsets. Neither owner names nor owner mailing addresses belong in the index.

No automatic address assignment is made for [Contra Costa](https://www.contracosta.ca.gov/552/Maps-Property-Information), [Marin](https://apps.marincounty.gov/TaxRollSearch/) or [San Mateo](https://smcacre.gov/assessor/property-tax-look). Their state maps and TRA records are included. A TRA entered by hand establishes only the districts in that area.

The [Sonoma data adaptation](public/records/sonoma/ATTRIBUTION.txt) is © County of Sonoma, distributed separately under [CC BY-SA 3.0 US](https://creativecommons.org/licenses/by-sa/3.0/us/). We selected, formatted and indexed a subset and derived parcel display points. No warranties or agency endorsement. Napa publishes its layer under [PDDL 1.0](https://opendatacommons.org/licenses/pddl/1-0/).

After the boundary build, use the following to refresh the address index. The first command downloads all six agency datasets and can take some time. The last command checks a sample against live government records and requires network access.

```sh
.venv/bin/python scripts/records/counties.py
.venv/bin/python scripts/records/parcels.py
.venv/bin/python scripts/records/audit_index.py
.venv/bin/python -m unittest discover -s scripts/records
npm ci
npm test
npm run audit:sources
```
