# Nestline

A Bay Area home search with district boundaries for elementary, middle and high school. Trace each parcel’s school tax districts to the county and state records.

## Run the app

Use Node.js 24.5+ and a current browser. The district tables, parcel indexes and street map ship with the app. Live checks and rental photos need a network connection. No map key, account, database or geocoding service is required.

Direct links for a county address or a pair of county parcels do not request any rental photos. The initial search renders only homes in the map view. On phones, the rental list defers photos until the list opens. Rental images come from the property managers’ image hosts without sending a referrer. Selecting a county, state or school link opens that agency’s site.

```sh
npm ci
npm run dev
```

Try **831 Gale Dr, Campbell** and select **Fit districts**. All three grade bands start together. Use **Verify records** to check the county parcel, tax area and individual district sources. [Explore more examples](#explore-nestline) · [Review coverage](#parcel-records) · [Run tests](#build-and-test) · [Version history](CHANGELOG.md)

![Nestline showing the Moreland and Campbell Union High boundaries, all grade bands, and verification links for a Campbell parcel](docs/district-map.png)

[California Department of Education district map](https://data.ca.gov/@california-department-of-education/california-school-district-areas-2025-26) · [Protomaps](https://protomaps.com) · [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright)

## Which authority answers which question?

**Where is the legal school district line?** [California Education Code § 2600](https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?sectionNum=2600.&lawCode=EDC) directs the county superintendent to maintain a transcript of the boundaries in the board of supervisors’ records. [Education Code § 35765](https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?sectionNum=35765.&lawCode=EDC) describes the board’s order establishing or changing boundaries after an approved reorganization. Ask the education office to confirm the current description for the parcel and date in question. Nestline cannot certify a district of residence.

**What are the colored outlines?** The default map uses the [California Department of Education’s 2025–26 boundaries](https://data.ca.gov/@california-department-of-education/california-school-district-areas-2025-26). Open the dated control above the map to switch to the 2026 school tax areas. The layers represent different records and times. Neither one assigns a property by its location.

**Which school districts appear in the tax records?** The app connects county parcel records to state tax rate area tables. The optional tax layer draws those areas on the same map. The [Board of Equalization explains](https://www.boe.ca.gov/proptaxes/sprdcont.htm) that the areas support tax assessment and can differ from the legal boundaries. We never infer a property result from the drawing. A tax-record match covers only the identified roll.

**Why does a property have an orange pin?** The parcel’s approximate point falls outside at least one outline for a district named in the tax records. Open **Verify records** to see which map differs and follow the links to both state maps. The county point can represent a large or irregular parcel. The maps can also differ by date and purpose. An ordinary pin provides no additional evidence for a school assignment.

**Which school can a student attend?** Use the district’s own enrollment office and school locator. A grade band in this app identifies the corresponding district in the tax data, without assigning a particular campus or promising placement.

Open **Confirm district of residence → Residency and enrollment rules** for the state’s [general residency rule](https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?sectionNum=48200.&lawCode=EDC), [exceptions](https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?sectionNum=48204.&lawCode=EDC) and [evidence requirements](https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?sectionNum=48204.1.&lawCode=EDC). For example, [SFUSD](https://www.sfusd.edu/schools/enroll/apply/requirements#32236-age-residency-and-health-requirements) explains that owning property alone does not establish residency.

All 166 education agencies have a [local resource](src/data/enrollment.json). Links identify enrollment instructions, district staff contacts or a county directory, as available. There are [district-designated tools](src/data/locators.json) for 68 agencies. These links use the statewide district ID, including for agencies operating across county lines. Some districts host their locators on external platforms. The app links to these tools and does not import their results. No street address is submitted to a locator. Use **Copy address** to bring the parcel address to a tool yourself.

Some districts have special placement rules. [San Francisco](https://www.sfusd.edu/student-assignment-policy/tiebreakers/attendance-area) uses elementary attendance areas for placement preferences and has no geographic attendance areas for middle or high schools. [Berkeley](https://www.berkeleyschools.net/admissions/find-your-busd-zone/) warns that its zone directory can include addresses outside the district. [Fremont Unified](https://fremontunified.org/enroll) describes how capacity can affect placement. [Campbell Union](https://www.campbellusd.org/findschool) asks families to check special TK–8 eligibility. [Campbell Union High](https://www.cuhsd.org/apps/pages/DistrictBoundaries) designates its locator as the only official source for a student's school of residence. [Tamalpais Union High](https://www.tamdistrict.org/about-us/about-us/cities-in-the-tuhsd) identifies an exception for Larkspur Landing. The app displays these cautions alongside the relevant district links. A city or ZIP cannot determine an individual property’s district.

**Where can I see the written record?** Open any property and select **Confirm district of residence**. This action works even if a tax area is missing or the sources disagree. Follow the county instructions, or open **Preview and copy a request** for the descriptions, orders, maps and effective dates covering the parcel. Choose the school year, which runs from [July 1 to June 30 in California](https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?sectionNum=37200.&lawCode=EDC). That choice affects the draft only. The draft includes the public address and parcel number. Review the text and the receiving office’s instructions before sending. Leave out student information. Nestline never submits the request.

**When does a boundary change take effect?** California distinguishes the [board’s order completing a reorganization](https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?sectionNum=35530.&lawCode=EDC) from its [effective date](https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?sectionNum=35534.&lawCode=EDC), generally July 1 of the following calendar year. Exceptions apply. [Section 35766](https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?sectionNum=35766.&lawCode=EDC) describes the effect of an order after one year. Verify the actual date with the county.

For a qualifying change, the [original filing](https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?sectionNum=54901.&lawCode=GOV) includes a certified copy of the ordinance or resolution, a legal description and a map or plat. Under [Government Code § 54902](https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?sectionNum=54902.&lawCode=GOV), the assessor and the state Board of Equalization receive the filing. Ask for the original record through the [BOE Disclosure Office](https://www.boe.ca.gov/info/publicrecords.htm).

The app links to the education office and separately to the county board’s records or request process. [Alameda](https://acoe.org/34593_3) and [Contra Costa](https://www.cccoe.k12.ca.us/For-Districts/County-School-Districts/index.html) list individual district contacts. The nine [education office contacts](src/lib/sources.ts) are also available here.

| County | Published destination |
| --- | --- |
| Alameda | [Superintendent’s office, General Inquiries](https://acoe.org/superintendent#stack_content_601844) |
| Contra Costa | [Boundary committee and staff](https://www.cccoe.k12.ca.us/About-CCCOE/County-Board-of-Education/County-Committee-on-School-District-Organization/index.html) · See Public Records Request in the footer or contact staff if the portal is unavailable. |
| Marin | [Public records request form](https://www.marinschools.org/public-records-request2/public-records-request-form) · [Committee meetings](https://www.marinschools.org/districts-schools/districts/county-committee-on-school-district-organization) |
| Napa | [Superintendent’s office, Contact Details](https://napacoe.org/about/about-the-superintendent/#custom_html-32) · [Education board meetings](https://napacoe.org/board-of-education/) |
| San Francisco | [SFUSD, Requesting Public Records](https://www.sfusd.edu/about-sfusd/contact-us#30671) |
| San Mateo | [Superintendent’s office staff](https://www.smcoe.org/about/county-office/superintendent#fsEl_24786) · [Recent territory transfers](https://www.smcoe.org/schools/school-districts/district-boundaries-ccsdo) |
| Santa Clara | [Public records instructions](https://www.sccoe.org/depts/public-affairs/Pages/CPRA.aspx#headingTwo) · [Committee meetings](https://www.sccoe.org/executive-services/countycommittee/Pages/Agenda-and-Minutes.aspx) |
| Solano | [Public Records Requests](https://www.solanocoe.net/Community-Engagement/#61cba4ba6b774c60b0001c65a14cf0bc) · [Committee meetings](https://www.solanocoe.net/Board/County-Committee-of-School-District-Organization/index.html) |
| Sonoma | [Superintendent’s office contacts](https://www.scoe.org/about-scoe/county-superintendent#fsEl_6457) · [Committee meetings](https://www.scoe.org/about-scoe/school-district-organization) |

Napa’s [2026 governance handbook](https://napacoe.org/wp-content/uploads/2026/06/ncoe_governance_team_handbook_final_jJune_2026.pdf#page=7) explains that its education board also serves as the County Committee on School District Reorganization. A proposal can change. Check the final board order, legal description and effective date before relying on a boundary.

The [Marin County Office of Education](https://www.marinschools.org/districts-schools/districts/marin-county-school-districts) also publishes individual descriptions and reference maps for 17 K–12 agencies. Try **Marin, 008-004** in the tax area search. The [Miller Creek document](https://www.marinschools.org/fs/resource-manager/view/34dd7bc6-ea17-47f5-94aa-b9384f4aa42e) uses the former name Dixie School District. The documents are linked only for the Marin portion of a district. Confirm later changes with the county. The app never digitizes the scans or treats them as a parcel match.

Street-guide shortcuts open the original district PDFs. A page link alone cannot establish residence or imply that a house number is in range. Check all directions, number ranges, ZIP codes and odd/even rules in the linked guide.

- **25 Buena Vista, San Anselmo** links to [page 30 of Ross Valley’s October 2026 list](https://resources.finalsite.net/images/v1792014345/rossvalleyschoolsorg/vovazvlrzz9iiqcdkviq/Residence_Listings_for_School_of_ResidenceRevised1026.pdf#page=30). The [district boundary page](https://www.rossvalleyschools.org/about-rvsd/school-boundaries) links to this revision. The [registration page](https://www.rossvalleyschools.org/student-registration/new-student-registration) still points to the 2024 edition. The revision changed 256 page references and added five exact matches in San Rafael, including **226 Alexander Ave** on page 3. Nestline has 8,157 page links. Both the district document and the full county file, including secondary addresses, must have exactly one matching street address and town. A shortcut cannot establish current placement.
- For those Ross Valley entries, open **High school boundary records** to see the [county description of Tamalpais Union High](https://www.marinschools.org/fs/resource-manager/view/3a4b3993-7982-4053-922f-628a49861888). Printed page 21a names Ross Valley among ten districts. The county scan is from May 2003. Check for later changes with the superintendent.
- For **237 Old Quarry Rd N, Larkspur**, compare the [high school district’s registration guide](https://resources.finalsite.net/images/v1731602080/tamdistrictorg/ne8jninox6evreuqzfr4/CitiesintheTUHSD_1.pdf) with [San Rafael City Schools](https://www.srcs.org/myschool) and the [Larkspur–Corte Madera street list and rules](https://lcmschools.org/en-US/boundaries-and-attendance-parameters-b40f138f). The guide names five streets near Larkspur Landing and Drakes Cove. The county uses a north suffix on Old Quarry Road. For 281 Larkspur parcels the app points to the exception for review. No district is assigned. San Rafael’s linked elementary street list is dated February 2010. Contact Student Services to confirm current boundaries.
- [Petaluma’s enrollment FAQ](https://petalumacityschools.org/students-families/enroll/faqs#acc-block-357575) distinguishes the [Sonoma County district lookup](https://secure.sonoma-county.org/vote/districtlookup.aspx?sid=1070) from the elementary attendance map and grades 7–12 street list. Use the local tools to confirm placement with district staff.
- For a parcel in the Alum Rock school tax area, **Confirm school placement** can also show a printed number range. The reference requires a unique row for the city, street, direction, type, number, side and ZIP. Try **600 S Sunset Ave, San Jose** and see page 23. Livermore uses street-name page links because its directional and grade-specific instructions require interpretation.
- In the absence of an indexed parcel, a city name can suggest a county resource. For Daly City and Colma, search may also show a page and number-column entry in [Jefferson Elementary’s 2026–27 guide](https://www.jsd.k12.ca.us/files/user/2781/file/BOUNDARY-BOOK-2026-2027%282%29.pdf). Try **499 Abbot Ave, Daly City** to see an explicit gap. Unsupported expressions or overlapping rules never select a range. The guide text is a reading aid. No campus data is imported. Neither address guide determines the district or changes any map geometry.

## Explore Nestline

- Open a district name on the education map to check its California boundary record. Six districts have records in two Bay Area counties. Try **Shoreline Unified** and choose Marin or Sonoma under **County of the property** for the corresponding office, board, maps and tax district number.
- For districts headquartered outside the region, the education map can show the full district across county lines. Grade coverage and tax areas refer to the indicated Bay Area portion. Select **Point Arena Joint Union High**, **Patterson Joint Unified** or **San Benito High** and switch map sources to see the difference. Selecting a district or recentering fits the chosen edition.
- Start near Campbell. Zoom or pan to update the rentals. Switch **For rent** to **Districts only** to browse the boundary layer without prices.
- Search **Cupertino Union** and turn on **K–5** and **9–12**. The map fits both complete outlines. Follow Cupertino Union’s solid green line and Fremont Union High’s teal dashes north into Sunnyvale. Green shows through the gaps where the two share a border. Select either name to check the district record.
- Pan or zoom to see neighboring names. **Recenter map** brings the full comparison back. The rental filter stays on the district you searched for. Search **Fremont Union High** to include both lower districts. On a property, adding a grade that brings a second district into view fits the districts in that parcel’s records. **Home** returns to the close-up.
- Copy the address bar link to reopen a district, its grade selection and map edition. For example, `/?district=4369419&grades=K-5,9-12` opens the Cupertino Union comparison. Use **Save search** to keep rental filters and a custom map position.
- Turn on K–5, 6–8 and 9–12 together or separately. Shared districts have one outline. A separate upper district uses a dashed outline when combined with a lower layer. Open **Map key** for details. The source selector and the map key both let you switch between California’s education and tax outlines. Grade settings stay in place. Saved searches, property and comparison links keep the map source. Searches saved before v0.22 open the original tax layer.
- Rental cards follow the selected grades. **Districts from tax records** explains where the names come from. Hover or focus a card or a single price pin to highlight its recorded districts. Choose the district name on a card to review all grades, including any split within a grade band.
- Try **1299 Tubbs Ln, Calistoga** (Napa County APN 017130065000). Both maps place the pin outside the outline for the school tax district. **38775 Whiskey Flat Rd, Gilroy** shows a difference on the education map only. The app flags the discrepancy without suggesting a replacement. Choose **Confirm district of residence** to check with the county.
- Open a property and choose **Fit districts** on the map. On a phone you can also choose **Show district boundaries on map** in the property summary. This frames the district outlines for the selected grades. Choose **Home** to return to the property. In **Districts only**, hover or focus a row to highlight its outline. The list checks the map window against the polygons, including any holes or islands.
- On phones, use **Filters** to set rent, beds, baths and home type. Use the adjacent district filter to search by district or county. On a keyboard, the first Tab offers **Skip to results**. Escape returns from a dialog or property.
- District filter counts include only rentals matched to county and state tax records. A blank count means there are no such matches under your other filters. Try **Brentwood Union** or **Novato Unified**. When nearby homes have unconfirmed records, select **Review** on a phone, then **Remove district filter**. The map, grades and other filters stay in place. Review each rental’s county records individually. A home in the map view can be outside the district.
- Try **831 Gale Dr, Campbell** or **APN 307-40-036**. Pick the county parcel and select **Verify records**. The county and state links open the original records. Each district name links to its California Department of Education entry.
- From **Verify records**, choose **Copy APN** to paste the county parcel number into **County lookup**. The search pages open without sending the APN. For Santa Clara, use **Search by APN** and review the county’s terms. If the browser blocks clipboard access, select the displayed text. The county database link is separate and requests the exact public record.
- Include the unit and city when searching an address. County files can omit ZIP codes. For example, **1969 California St, San Francisco, CA 94109** requires selecting a candidate after reviewing a ZIP notice. A conflicting recorded ZIP is rejected. **0649 016** finds this property by its San Francisco block and lot.
- For parcels with a recorded tax area, **Check tax records** sends the TRA to the state. In San Mateo County it compares the parcel against a download on this device. Elsewhere it sends the parcel number to the county’s data service. It compares the recorded address and parcel identifiers, roll and active status where available, and the complete set of matching parent districts by type, code and name. On disagreement the affected results are hidden for the session until a successful check. An outage is shown separately. No request to an education office is sent.
- Try **717 Dainty Ave, Brentwood** or **017-150-066** for Contra Costa. **Check county bill** is required to see this parcel’s school tax districts. Only the tax collector’s current original bill and a matching state response can supply a result. The separate link to the county’s public bill includes financial information. For a rental example use **366 Roundhill Dr, Brentwood**. Before a successful check, its card shows **Check county bill**. A match updates the card, district filter counts, comparison and property map in this tab. Opening the link again requires another check.
- Try **25 Buena Vista, San Anselmo** to see the two Marin County records. **Verify records → Check address records** compares the complete primary address including any unit to the address file and checks both identifiers against the county parcel file. A successful match verifies the address only. If the records disagree, the app hides any residence guide shortcut. The same controls are available for a rental such as **1004 Susan Way, Novato**. **Copy APN** puts all eight digits on the clipboard. Use **Open county bill lookup** to review the terms and check the current bill yourself. Manual tax area results are separate and never saved as a property match.
- Open **Data sources → Look up a tax rate area** to enter a TRA from a tax bill. Try **San Mateo, 001-001** or **Sonoma, 138-000**. Choose **View district boundaries**. For the Sonoma example, keep only **6–8** selected. Petaluma City Elementary covers grade 6 and Petaluma Joint Union High covers grades 7–8. Both remain visible. Choose a name to review the district’s source or **Back to tax records** for enrollment contacts and the state table.
- This separate map shows the full districts listed in the tax area. It has no property pin. Switching map sources or grades here leaves your property search unchanged. An entered TRA never supplies an address match or a saved district assignment.
- Heart a rental or a county property record to save it on this browser. Only a listing ID or a county and APN is saved for each home. Opening **Saved** reads that parcel again from the local snapshot. A failed read can be retried and a missing parcel can be removed. Saved searches keep the chosen area, map view, filters and grades. Property links can be shared. The map does not send addresses to an external geocoder.
- Save two homes, open **Saved** and choose **Compare districts**. With more homes saved, choose two in order. The comparison follows each grade, including grade 6 where the middle band is split. A and B identify the homes in the table and on the same map. Choose **Verify A** or **Verify B** to see each official source. **Copy link** includes both listing IDs or county parcel numbers in the URL. Share it only with people who should see both addresses.

## Build and test

```sh
npm test
npm run build
npx playwright install chromium
npm run test:e2e
npm run preview
```

To use an existing Chromium installation, set `CHROMIUM_PATH` to its executable. Browser tests build the app, start a private test server on port 4173 and exercise real data with third-party images blocked. They include keyboard navigation, 320-pixel phone layout checks and axe scans on mobile and desktop. Automated checks cover only a subset of accessibility needs.

To host `dist/`, use a static HTTP server with byte-range responses for PMTiles and correct handling of gzip files. Deploy all assets together. Byte ranges allow the map to load just the tiles in view. If a server ignores byte ranges the app can read an entire archive once in memory. The Bay Area archive is 46.5 MB. The surrounding area archive is 37.2 MB and loads only for views with tiles beyond the core map.

Contra Costa's county bill page does not permit cross-origin browser reads. The [bill handler](scripts/county-bill.ts) runs under `npm run dev` and `npm run preview`. For production, mount it under the app base path on a Node server before the static file fallback. A static-only host can still serve the address search, public bill link and manual TRA lookup. The in-app bill check will show as unavailable.

## Rental snapshots

The sample covers 216 rentals on 206 county parcels across 54 communities in all nine Bay Area counties. It comes from property managers’ public listings and community floor plans reviewed December 28, 2026. Each listing links to the manager. A plus after a price means a starting rent. A date over a photo is the manager's advertised start date at collection. Pricing, terms, fees and availability can change. The app does not take applications or guarantee availability.

[Rental metadata](src/data/rentals.json) contains rental facts and references to the managers’ photo URLs. Images may show model units, virtual staging, common areas or floor plans. Third parties retain their rights. No third-party rental photos are stored in the repository. The development server requests only images listed in that file from an allowlist of hosts. Production builds use the original URLs. Before a commercial launch, arrange authorized listing and image feeds and set a refresh schedule.

The manager's address, unit, city and ZIP are checked against the reviewed address with `npm run index`. The script looks up the exact county situs, compares the ZIP where recorded and requires the reviewed APN. It generates the [listing parcel subset](src/data/listing-parcels.json) and refuses changed, ambiguous or missing matches. An apartment building can have one assessor parcel for multiple units. The property page says when the unit is missing from the county record. A building-level match is refused if the index includes separate units at the property. A listing’s source is never used for a district assignment.

Eight Marin and 32 Contra Costa rentals have an address and APN only in the shipped files. These homes stay out of school tax district filters until the app has a matching county bill and state entry. Marin requires a separate manual lookup, so it never contributes a rental to a tax district count. An on-demand check doesn’t write a tax area to the rental index, saved searches, local storage or shared links.

## Map data

Search can move the map to 101 Bay Area cities and towns, 121 other communities and 302 ZIP Code Tabulation Areas. A ZIP search shows a region around a reference point, and may include neighboring ZIP codes. The [2025 Census Gazetteer](https://www.census.gov/geographies/reference-files/time-series/geo/gazetteer-files.2025.html) and [county cartographic files](https://www.census.gov/geographies/mapping-files/time-series/geo/cartographic-boundary.2025.html) supply navigation data. A selected place can suggest a county contact. These reference points never select a parcel, establish a district or draw a district boundary. Run `.venv/bin/python scripts/records/navigation.py` to rebuild the search table using the source files and digests in the script.

The basemap uses [Protomaps](https://protomaps.com) and [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright). Street data is independent of tax districts. A second file provides low-zoom context and higher-zoom streets around the [edges of the region](scripts/records/street-context.geojson). To reproduce the archives, use [go-pmtiles](https://docs.protomaps.com/pmtiles/cli) 1.31.2 and the published daily build while available.

```sh
pmtiles extract https://build.protomaps.com/20261224.pmtiles public/maps/bay.pmtiles --bbox=-123.67,36.83,-121.17,38.96 --minzoom=6 --maxzoom=13
staging=$(mktemp -d)
pmtiles extract https://build.protomaps.com/20261224.pmtiles "$staging/overview.pmtiles" --bbox=-131,30,-113,45 --minzoom=6 --maxzoom=9
pmtiles extract https://build.protomaps.com/20261224.pmtiles "$staging/edges.pmtiles" --region=scripts/records/street-context.geojson --minzoom=10 --maxzoom=13
pmtiles merge "$staging/overview.pmtiles" "$staging/edges.pmtiles" public/maps/context.pmtiles
pmtiles verify public/maps/bay.pmtiles
pmtiles verify public/maps/context.pmtiles
```

## District data

### Education boundaries

California lists the [CDE school district areas](https://data.ca.gov/@california-department-of-education/california-school-district-areas-2025-26) as its geographic source for 2025–26. The [state data service](https://www.arcgis.com/home/item.html?id=48870daecfe14c6ab376f6a673491914) credits the CDE, US Census Bureau and National Center for Education Statistics. This edition covers an earlier school year. Confirm changes with the county superintendent. Select a district label to see its exact state feature record and local contacts.

- The [builder](scripts/records/education.py) checks the California catalog, ArcGIS item, edition, revision and source digest. It requires a unique state district code, name and type matching each of the 166 active education agencies in this prototype. The [manifest](src/data/education.json) gives their state object IDs. The data ships in nine local files for on-demand display. A joint district keeps its state outline across county lines. The viewer focuses on the Bay Area and shows Bay Area grades.
- Grade controls use the same locally reviewed ranges on both maps. The state's Census fields alone would give different results for Sunol Glen, Howell Mountain, Pope Valley and the Alameda portion of Lammersville. For Healdsburg’s lower grades the app removes the published K–6 areas for Alexander Valley and West Side from the CDE unified district outline. Upper grades keep the full area. The reviewed GeoJSON exports for Sunnyvale and Los Gatos-Saratoga encode holes as separate nested shells. The builder restores those rings with even-odd linework.
- Local maps and the CDE data can differ. For example, in the [San Mateo County education report](https://www.smcoe.org/about/county-office/report), seven named features linked to dashboard IDs for other districts when reviewed. Its [district locator](https://www.smcoe.org/schools/school-districts) uses different layers. Neither service is a source of property results. Use the county and district contacts to resolve discrepancies.

### Parcel and school tax records

The [California State Board of Equalization](https://www.boe.ca.gov/maps/santaclaraco.htm) publishes a table of districts for each county's tax rate areas (TRAs) and a separate polygon layer. This project uses the table for lookups and the polygons for display. The joint key includes the county, roll year and six-digit TRA. A district name, city, ZIP code, or position on the map can never establish a property's tax district.

- The 2026 snapshot covers Alameda, Contra Costa, Marin, Napa, San Francisco, San Mateo, Santa Clara, Solano and Sonoma. It contains 7,083 TRA records. The [catalog](src/data/catalog.json) gives the exact BOE service URL, source item, edit timestamps, original agency labels, grade ranges, and unmapped areas for each county.
- BOE categories 02, 03 and 04 are elementary, high and unified districts. We retain parent entries and explicitly exclude bond-only areas and school facilities improvement districts. A BOE name which cannot be reconciled to an active district is withheld. In particular, the 2026 table contains a Kashia row while the [CDE directory](https://sd.cde.ca.gov/SchoolDirectory/details?cdscode=49708880000000) records it as closed.
- The [California Department of Education](https://www.cde.ca.gov/ds/si/ds/pubschls.asp) supplies active status, display names, contact data, and grade metadata. The reviewed identifier table in [districts.py](scripts/records/districts.py) disambiguates joint districts, taxing names and district types. Reporting grades can include charter or alternative programs. Where the elementary and high school districts meet at grade 7, see [Petaluma City Schools](https://petalumacityschools.org/students-families/enroll/faqs) and [Sonoma County Office of Education](https://www.scoe.org/directory/school-districts-and-schools). The lower and upper grade footprints for Healdsburg differ.
- The BOE table itself contains no grade spans. [Santa Rosa](https://srla.srcschools.org/about-our-school/employment-opportunities) also identifies a K–6 and 7–12 split. The [Healdsburg junior high](https://hjh.husd.com/) serves grades 6–8, while [West Side](https://www.westsideusd.org/apps/spotlightmessages/13179) and [Alexander Valley](https://alexandervalleyusd.org/about-us/) cover grade 6 locally. The app preserves all 21 TRAs with incomplete K–12 coverage. For example, Alameda 012-145 lists [Sunol Glen Unified](https://www.sunol.k12.ca.us/new-student-enrollment), serving TK–8. It gives no high school district for this area.
- The optional tax outlines are dissolved from the published BOE polygons. We retain islands and holes and repair invalid rings using even-odd linework. The agencies publish some table entries with no matching polygon and vice versa. We do not fill these gaps. Boundaries support browsing and are subject to the BOE's accuracy limitations.
- The [pin check](src/map/pinCheck.ts) tests just the outlines already named by the selected parcel’s tax records, including grade-specific footprints. It runs locally, even when one layer is hidden. A missing outline results in an unavailable message with a retry. A visual warning cannot affect the tax table, filters or a verification result.
- The [palette builder](scripts/records/colors.py) checks 646 neighboring or overlapping pairs across the two maps. Each district uses one color across counties and different colors from its neighbors. A small distance tolerance in the color selection avoids assigning similar lines the same color across narrow gaps. It never modifies the underlying geography.
- The same script also builds a [separate list of overlapping grade layers for each map](src/data/layer-overlaps.json). Education polygons must overlap in area. Sharing an edge or a corner is insufficient. The tax map pairs agencies listed together in a tax rate area. These lists only control map emphasis. They never supply a parcel result or expand a rental search.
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

The district build with `--fetch` refreshes the CDE geography before assigning colors. To refresh only the education layer, run `.venv/bin/python scripts/records/education.py`, then `.venv/bin/python scripts/records/colors.py`.

Reassess identifiers, coverage exceptions and grade ranges before changing roll years. Sources are live government services and can change after a release.

To reproduce just the PDF page index, install Poppler's `pdftotext` and run `.venv/bin/python scripts/records/guides.py`. Run `.venv/bin/python scripts/records/ross_valley.py` after the Marin address build to refresh the exact residence links. The scripts check each edition's digest, layout and page count. Review any changed PDF and its sponsoring district page before updating the fingerprints or publishing new page links.

Run `.venv/bin/python scripts/records/marin.py` to match the official boundary documents to the county's district headings. The script checks all 34 PDFs against [reviewed digests](scripts/records/marin-pins.json) before writing any links.

## Parcel records

Search 2,145,155 county records by address or APN across the nine-county Bay Area. The [parcel manifest](src/data/parcels.json) identifies 1,696,523 records in seven counties that include a tax area. The [address-only manifest](src/data/sites.json) identifies county data that requires a separate lookup. The [source links](src/lib/sources.ts) use the exact APN, county, roll year and TRA for each result. Visitors can repeat the check in the [state's county maps](https://www.boe.ca.gov/maps/) using the six-digit TRA.

| County publication | Field for the state join |
| --- | --- |
| [Alameda County parcel boundaries](https://data.acgov.org/datasets/2b026350b5dd40b18ed7a321fdcdba81_0/about) | TRAPrimary and TRASecondary, each padded to three digits |
| [Napa County public parcels](https://www.arcgis.com/home/item.html?id=eef5363332e04774a6f52dfd40a04062) | TRA for active assessments |
| [San Francisco Assessor-Recorder](https://data.sf.gov/Housing-and-Buildings/Assessor-Historical-Secured-Property-Tax-Rolls/wv5m-vpq2) | tax_rate_area_code, closed 2025 roll |
| [San Mateo County Active Parcels](https://www.smcgov.org/tsd/gis-data-download) | TRA from the DBF row with the exact APN and SITUS_ADDR |
| [Santa Clara County Assessor](https://asr.santaclaracounty.gov/online-services/property-search/search-by-map) | TRA from the assessor’s current roll layer, pinned to AIMS_PCLSRY2026 |
| [Solano County parcels](https://www.arcgis.com/home/item.html?id=4edbdc0200684ec7b851bebb26ae40cb) | tac of active situs parcels, checked against d_school |
| [County of Sonoma, Clerk Recorder Assessor](https://socogis.sonomacounty.ca.gov/map/rest/services/CRAPublic/ParcelsPublic/MapServer/0) | TaxRateArea of active 2026 assessments |

Alameda, Napa and San Mateo publish current snapshots without a parcel-level year column. We join those December snapshots to the 2026 BOE table. We require the 2025 and 2026 BOE entries to agree before displaying a San Francisco closed-roll result. A parcel may have changed since a release. Check with the county for any discrepancy. Taxing jurisdiction and school enrollment are distinct questions.

Address results are suggestions. Select the exact parcel, including the correct unit and APN. A street range is retained as a range. We skip conflicting records, missing addresses and unavailable district associations. Search runs locally against compressed subsets. Neither owner names nor owner mailing addresses belong in the index.

**San Mateo County** publishes a [daily ZIP](https://gis-data-downloads.s3-us-west-1.amazonaws.com/SAN_MATEO_COUNTY_ACTIVE_PARCELS.zip) with a TRA on the parcel row. The public map viewer can omit that field. This release includes 202,101 rows with a unique identifier, complete address and usable TRA. The importer excludes duplicated APNs, secondary street numbers, missing codes and incomplete sites. ZIP codes are absent. Try **902 Peninsula Ave #201, San Mateo** or **APN 140-300-010**. For **225 Abbot Ave, Daly City**, the street guide is also available inside the property details.

To verify San Mateo, the browser reads about 13 MB of the county ZIP using byte ranges. A worker checks the compressed table's length and checksum and scans the table for the requested APN. It compares the unit, city, street and TRA and requires exactly one row. A changed file format or a failed range request produces an unavailable status. To review the original by hand, open the DBF in the county ZIP, locate the APN and compare the SITUS_ADDR and TRA columns. The [county assessor](https://smcacre.gov/assessor/property-tax-look) offers a separate lookup. The SHA-256 digest of the reviewed download is in the parcel manifest. The downloadable file changes daily.

**Contra Costa County** publishes [monthly Assessor parcels](https://www.contracosta.ca.gov/552/Maps-Property-Information) with an APN and address. The [November 2026 download](https://gis.cccounty.us/Downloads/Assessor/) has no TRA. The import keeps 362,466 unique situs records, excluding repeated APNs, unsupported city abbreviations and fractional street numbers. County polygons supply a display point only. See the [county data disclaimer](https://gis.cccounty.us/Downloads/Assessor/Data%20Disclaimer.pdf).

The bill check sends only the displayed APN to this app’s server, which requests the [tax collector’s original bill](https://taxcolp.contracosta.ca.gov/lookup/) using the nine digits before the check digit. It discards all financial information and returns only the address, checked APN, year and TRA. The client requires a matching address (including city and any unit), full APN and roll year before checking the TRA with the BOE. Review the [county's bill guide](https://www.contracosta.ca.gov/DocumentCenter/View/45682/CCC_SecBill_How-To-Read?bidId=#page=2). A missing bill, year change, field mismatch, access failure or incomplete response withholds the result. Reloading a shared property or saved comparison requires a new check. No bill is stored. The prototype limits the handler to 15 requests per minute per process.

**Marin County** has 86,166 searchable primary addresses. The [Situs Address Points](https://www.arcgis.com/home/item.html?id=72f8b207d6d241618d66d983a14346ea) and [parcel inventory](https://www.arcgis.com/home/item.html?id=b32c89cae86148b6b48ab4720a9cccbc) must each have a unique matching identifier. The formatted street, component fields and unit must agree. We exclude secondary addresses, fractions and unsupported unit formats. The city and ZIP are postal labels. County points indicate approximate locations. The [Marin County terms](public/records/marin/ATTRIBUTION.txt) apply to this data including the eight Marin records in the rental subset.

Marin’s public address and parcel layers omit the tax rate area. Use the [Assessor lookup](https://apps.marincounty.gov/TaxRollSearch/) or [county bill lookup](https://apps.marincounty.gov/TaxBillOnline) and review the county’s terms. The app does not accept the terms or query those sites. The [county guide](https://www.marincounty.gov/departments/finance/property-tax/how-read-your-secured-property-tax-bill) identifies the APN in section 1, TRA in section 3 and property address in section 4. A TRA entered by hand establishes only the districts in that tax area. [Marin County Office of Education](https://www.marinschools.org/districts-schools/districts/marin-county-school-districts#fs-panel-30827) and [San Mateo County Office of Education](https://www.smcoe.org/schools/school-districts) publish their own lookup guidance. See [all county education offices and locator links](src/lib/sources.ts). If records disagree, ask the county for its current description before making a decision.

The [Sonoma data adaptation](public/records/sonoma/ATTRIBUTION.txt) is © County of Sonoma, distributed separately under [CC BY-SA 3.0 US](https://creativecommons.org/licenses/by-sa/3.0/us/). This also covers Sonoma's adapted parcel entries in the listing subset. We selected, formatted and indexed a subset and derived parcel display points. No warranties or agency endorsement. Napa publishes its layer under [PDDL 1.0](https://opendatacommons.org/licenses/pddl/1-0/).

After the boundary build, use the following to refresh the address index. The first command downloads all seven agency datasets and can take some time. The last command checks a sample against live government records and requires network access.

```sh
.venv/bin/python scripts/records/counties.py
.venv/bin/python scripts/records/parcels.py
.venv/bin/python scripts/records/contra_costa.py
.venv/bin/python scripts/records/marin_sites.py
.venv/bin/python scripts/records/audit_index.py
.venv/bin/python scripts/records/audit_pins.py
.venv/bin/python -m unittest discover -s scripts/records
npm ci
npm test
npm run audit:sources
npm run audit:sources -- --listings
```

The [independent pin audit](scripts/records/audit_pins.py) uses Shapely to compare all 1,696,523 parcel points that have a county-supplied tax area with both sets of named outlines. The current snapshot has 2,486 points outside one or more education outlines and 1,002 outside tax outlines. There are 154 points in both groups, or 3,334 distinct points to review. The browser and independent calculation flagged the same parcel IDs. The two counties with address-only indexes are excluded from these counts. A successful Contra Costa bill check allows the browser to compare that parcel locally.

The default live audit checks all nine state map pages, the seven parcel sources that publish tax areas and both Marin address sources. The second command includes the rental parcels for those eight counties, reusing identical agency queries within the run. Add `--bill` after the separator to explicitly check the Brentwood bill sample. Add `--listing-bills` to check all 32 Contra Costa rental parcels against their public bills and the state, one at a time. Neither the audit nor the app retains bills or payment information. The offline tests include selected public fields from the December 2026 snapshot. Government agencies can replace dated files. Review each new Assessor edition before changing an archive name or checksum.

## Review source links

Run `npm run audit:links -- --contacts` to check nine education office contacts, two county district directories, six committee or board pages, SFUSD’s residency rules, the state public records contact, nine sections of the Education Code and two sections of the Government Code. The audit checks the published instructions or contact markers as well as the section anchors. It reads the Contra Costa office’s own referral page without opening its separate request portal.

Run `npm run audit:links -- --tools` to check district referrals and destinations. For 73 of the 76 school tools the audit reads the link, embedded map or published menu entry on the district site. It checks [23 original links](scripts/records/locator-redirects.json) that redirect to the locations shown in the app. San José Unified’s two school years must each lead to the correct map. The other three resources are first-party documents on the district’s own domain. The audit checks the Larkspur Landing exception, San Francisco’s attendance-area rule and the file digest of Jefferson Elementary’s street guide. No addresses or school selections are submitted.

For a temporary outage, repeat only the affected host with `npm run audit:links -- --host=www.fuhsd.org --verbose`. The audit only accepts hosts already in the source list. For Fremont Union High it checks both the [Address Check section](https://www.fuhsd.org/departments/enrollment#fsEl_39355) and the district’s link to [its address tool](https://residency.school/v2/fuhsd/map).

Run `npm run audit:links` to check the public pages linked for counties, district resources, locators and local grade references. Include `-- --directory` to also check every agency’s exact state directory ID and education boundary record, including ID, year, name and type. Append `--verbose` after the separator for a list of destinations. The check compares 34 Marin County documents, six district guides and Napa’s governance handbook to the original file digests. Use `npm run audit:links -- --documents` to check just these 41 documents. These checks run on demand, send no property details and flag unexpected changes of host, locator destinations, missing sections and PDF responses.

[County search forms](src/lib/sources.ts) include the Assessor’s referral where a separate service provides the lookup. The audit checks for each specific search URL on the linked [Alameda](https://www.acassessor.org/homeowners/assessed-value-look-up/), [Napa](https://www.napacounty.gov/1055/Real-Property), [San Francisco](https://www.sf.gov/departments--assessor-recorder), [Solano](https://www.solanocounty.gov/government/assessorrecorder) and [Sonoma](https://sonomacounty.gov/administrative-support-and-fiscal-services/clerk-recorder-assessor/assessor/real-property/search-parcel-info) pages. A consumer lookup never supplies a school assignment to the app.

Reachability alone cannot validate the contents of a page. Check the responsible agency, grade ranges, effective dates and territory changes before accepting a revised source. The [Sonoma County Office of Education directory](https://www.scoe.org/directory/school-districts-and-schools) lists charter programs separately from regular schools. See the [local grade links](scripts/records/districts.py) for cases where the CDE grade span includes other programs. No listed campus is assigned to a home.
