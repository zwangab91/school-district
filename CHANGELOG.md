# Changelog

## 0.36.0 · 2026-12-29

- Fit the full outlines of a district and its directly overlapping grade layers on search, grade changes and recentering. Use each map edition’s own bounds. For a property, use only districts in its confirmed records.
- Keep the relevant district names in view and bring back neighboring names on pan or zoom. Place labels and prices clear of the outlines where space permits. Short lines connect displaced markers to their original points.
- Refit after a resize and when reopening a fitted search. Preserve manual navigation. Test both grade selection orders, keyboard interaction, rental results and the painted outlines on desktop and phone.
- Open a comparison directly from a district link. Keep the district, grade selection and map edition in the address bar, separate from property links.

## 0.35.1 · 2026-12-29

- Keep overlapping grade layers visible when a district filter is active. Searching for Cupertino Union and adding K–5 to 9–12 preserves Fremont Union High’s outline, including the stretch north into Sunnyvale.
- Draw the upper district with contrasting dashes on the shared border. Show each district’s active grades, with compact labels on phones and fewer callouts in crowded areas.
- Check overlaps independently for the education and tax maps. The display change leaves rental filters, parcel records and source links intact. Test the rendered border, source changes, keyboard focus and narrow screens.

## 0.35.0 · 2026-12-29

- Wait for the opening map bounds before building rental cards. In the 1440 × 900 Campbell test, the first render creates 14 cards instead of all 216.
- Load the map preview photo on phones and defer the hidden list images until the user opens the list. Verify image requests and detect cards discarded during startup in a browser test.

## 0.34.0 · 2026-12-29

- Let families choose a school year for a county boundary request. Include its exact start and end dates, ask for approved changes and reset the copy confirmation when the year changes. Keep this choice in the draft only.
- Link to the legal rules for completion, effective dates and the effect of a board order, along with the state’s filing requirements and records request instructions. Check all 30 legal and contact pages against their published text.
- Test California’s July rollover, leap years, requests across time zones, clipboard contents and a 320-pixel phone layout.

## 0.33.0 · 2026-12-29

- Link to the boundary committees in Marin, Santa Clara and Solano, and to Napa’s education board and its 2026 governance handbook. Ask for final orders and effective dates when reviewing a proposal.
- Add California’s residency, exception and evidence rules under **Confirm district of residence**. Point San Francisco families to SFUSD’s residency requirements.
- Verify the wording and anchors on 23 public pages and the handbook’s exact edition. Exercise the links on phones, desktop and a district that crosses a county line.

## 0.32.0 · 2026-12-29

- Defer rental card images on direct property and comparison links. A visitor opening only county records can review the map and sources without contacting a rental photo host.
- Connect exact Ross Valley address references to the county’s Tamalpais Union High boundary description. Identify the scan date and link the district’s current registration instructions.
- Link to the district’s published Larkspur Landing and Drakes Cove exception for 281 Marin street records. Preserve the north suffix on Old Quarry Road and keep guidance separate from assignment.
- Add Larkspur–Corte Madera’s attendance rules, San Rafael’s high school enrollment pages for two school years and its dated elementary street list. Verify all 76 district tools across 68 agencies, including the original 23 redirects, school years and two additional PDF digests.

## 0.31.0 · 2026-12-29

- Flag parcel pins outside their recorded districts’ education or tax outlines. Name the affected map and district in property details, comparisons and the verification flow. Link to both agency maps. Keep tax records independent from every visual check.
- Add a recovery path when a map file is missing. Keep warnings for available maps. Skip checks for missing tax areas and disputed agency records.
- Repeat the check independently with Shapely over all 1,696,523 county records with published tax areas. Test both layers, holes, islands, disconnected polygons, grade splits, rentals, mobile comparisons and one-sided failures.

## 0.30.0 · 2026-12-29

- Explain the tax source of district names above the rental cards. Open the underlying government sources from the same line.
- Give every parcel a **Confirm district of residence** action. Include the county contacts, board records, statutes and a draft request even when tax records are missing or in dispute. For an exact Ross Valley residence reference, also link to the school district page and Marin County’s written description and map.
- Use the Alameda and Contra Costa education offices’ district directories. Check their contents in the contact audit. Test keyboard return, clipboard privacy, narrow screens, source disagreements and unchecked properties.

## 0.29.0 · 2026-12-29

- Use Ross Valley’s October 2026 residence list from its boundary page. Recheck the document, all 113,192 county address rows and each shortcut. Correct 256 page numbers and add 5 unique San Rafael addresses. The 8,157 references give no automatic assignments.
- Link Petaluma’s enrollment FAQ, elementary school map and grades 7–12 street guide. Distinguish county district lookup from guidance on individual schools.
- Check 71 school resources for 65 districts. Inspect links from district pages, including separate school years, redirected and embedded tools and a published navigation menu. Add a focused `--tools` audit and tests for changed or unrelated links.

## 0.28.0 · 2026-12-29

- Show full education outlines for joint districts that extend beyond the Bay Area. Load surrounding streets on demand, keeping the original Campbell map requests unchanged.
- Refit the selected district when changing editions. Identify the Bay Area portion covered by the grade and tax records for the eight districts based outside the region.
- Keep selected district names visible on narrow phones. When a name cannot fit inside its outline, point to an interior location with a short line. Test both archives, all district extents and mobile district selection.

## 0.27.0 · 2026-12-29

- Link to the nine education offices’ records instructions, forms or contacts alongside the county board records. Include the San Mateo territory transfer archive and Sonoma committee meetings. Update both sets of links when changing counties in a joint district.
- Reference Education Code §§ 2600 and 35765 when requesting the superintendent’s transcript and applicable board orders. Keep the request local and avoid assuming a district or school.
- Check the contact sections and statutory text in the live audit. Test the request clipboard, county changes, narrow phone layout and privacy.
- Point directly at the Fremont Union High enrollment center’s Address Check section and verify its referral to the district’s locator.

## 0.26.0 · 2026-12-29

- Separate unknown districts from matched rentals in filter counts, on the map and in the results list. Offer nearby rentals for individual review by clearing the district filter without moving the map or losing other filters.
- Use the selected district’s county for source links and tax area lookup where unambiguous. Link directly to district sources even when a rental search has no matches.
- Test the count through a bill check and an unavailable recheck. Exercise the nearby rental flow with a price limit, selective grades, a tax map and a narrow phone.

## 0.25.0 · 2026-12-29

- Map the districts listed in a tax rate area together, with independent grade controls, both government map sources, district records and enrollment contacts. Keep these lookups separate from property results.
- Preserve each half of a split middle band, including Healdsburg’s distinct grade footprints. Show an explicit message for missing grade records and a separate control for hidden grades.
- Test the lookup with a 320-pixel phone, keyboard navigation, a screen accessibility scan and a Marin parcel with no confirmed tax area.

## 0.24.0 · 2026-12-29

- Expand the rental snapshot to 216 listings on 206 parcels in 54 communities across all nine Bay Area counties. Require the same primary county property record as address search. Keep the 40 new rentals free of stored district assignments.
- Check both Marin County address sources on request. A mismatch hides any address-specific district guide. For Contra Costa rentals, update the card, grade rows, district filters and comparison only after both the bill and state check succeed.
- Add local enrollment guidance for the two Campbell districts and Tamalpais Union High. Extend the opt-in live audit to Marin addresses and Contra Costa rental bills.

## 0.23.0 · 2026-12-29

- Link 8,152 unique Marin primary addresses to exact pages in Ross Valley School District’s 2024 residence list. Show the registration guidance and county education office documents alongside the records. Leave school placement and tax areas independent of this reference.
- Show the state boundary record in parcel verification. For the six districts with records in two Bay Area counties, offer both counties’ contacts, documents and tax codes in one profile.
- Check the complete files against the reviewed editions for 34 county documents and four district street guides. Add a map screenshot and an example property to the quick start.

## 0.22.0 · 2026-12-29

- Draw the California Department of Education’s 2025–26 district boundaries for all 166 active agencies by default. Compare the 2026 school tax areas on the same map. Switch either source without changing grades, rental filters or parcel results.
- Link each education map record and its publishing agency. Check the edition, identity, geographic coverage, exceptions and distinct colors for 646 neighboring or overlapping agencies. Preserve prior saved searches on their original tax map.
- Keep the current map frame during grade changes when the districts already fit. Size the street label cache to prevent repeated redraws in larger views.

## 0.21.0 · 2026-12-29

- Copy parcel numbers directly from the verification view across all nine counties. Keep leading zeros, preserve official formatting and offer selectable text when clipboard access is unavailable.
- Link county search forms without pre-filling property details. Check destination URLs and verify that the referring county pages still publish each link to a separate search service.
- Replace the former Ross Valley registration site with the district’s current instructions, residence list and boundary guidance. There are now 63 agencies with district-designated tools.

## 0.20.0 · 2026-12-29

- Add 17 agencies’ school locators, maps and street resources. There are now district-designated tools for 62 agencies and local enrollment or office references for all 166.
- Show specific guidance from Berkeley, Dublin, Fremont Unified, Fremont Union High and San Francisco alongside their placement resources. Keep the tools separate from parcel evidence.
- Verify district-specific IDs and paths after redirects on shared locator sites. Check the published handoffs for five more provider links. Cover distinct link labels, sources and local caveats in tests.

## 0.19.0 · 2026-12-29

- Follow the selected grade layers in rental cards. Keep both districts for split middle grades and show the filtered agency first if it covers a visible band. Full grade evidence remains available from each card.
- Highlight a rental’s recorded districts on card or price marker focus and hover. Skip ambiguous clusters and disputed results.
- Retry a timed-out source check once. Content changes and access errors still require review.

## 0.18.0 · 2026-12-29

- Search 2,145,155 property records across all nine Bay Area counties. Add 86,166 primary Marin addresses after comparing both county parcel identifiers and excluding unsupported units and ambiguous records.
- Link directly to both Marin County rows and the county’s own bill guide, bill lookup and Assessor help. Copy the APN without losing leading zeros.
- Keep manual tax area results independent from Marin property records in search, saved links, map focus and comparisons.

## 0.17.0 · 2026-12-29

- Add 362,466 Contra Costa County addresses with APNs and display points. Search 2,058,989 records across eight Bay Area counties.
- Require an explicit current-bill check and matching state district records for each Contra Costa property. Include links to the county bill, reading guide, Assessor files and education authorities. Keep bill results in memory for the current tab.
- Isolate the county lookup behind a fixed, rate-limited endpoint. Verify the APN check digit, city, street, unit and year and discard financial fields. Suppress results after a failed recheck, including in comparisons.

## 0.16.0 · 2026-12-29

- Add six manager listings on six San Mateo County parcels across five communities. Explain where a listing supplies a unit or ZIP code absent from the county record.
- Name school tax districts directly on the grade controls and in the filter. Keep all three grades within reach at phone widths.

## 0.15.0 · 2026-12-29

- Include 202,101 exact San Mateo County property records from the daily Active Parcels file. Search by address or APN in seven counties. Keep repeated identifiers and secondary address fields out of the San Mateo index.
- Add an on-demand check that reads the county's compressed table in a background worker and compares the result to the state district rows. Include the original downloadable file, its publication page and the field names in each verification path.
- Link Jefferson Elementary's guide from matching county parcels. Preserve the printed exceptions for searches that do not yield a parcel.

## 0.14.0 · 2026-12-29

- Refresh the rental sample from property managers. Remove expired and inconsistent entries and add homes in 12 more communities. Check 160 distinct rental parcels and six other examples against the live government records.
- Preserve the manager's address for comparison, reject common building rows where the county also lists unit parcels and flag unit numbers missing from county records.
- Show advertised start dates, add more manager photos and support horizontal swipes inside the full gallery. Exercise the missing-photo state with third-party traffic blocked.

## 0.13.0 · 2026-12-29

- Add street references and caution notes from district-published PDFs. Point to the printed page and keep overlapping, ambiguous and incomplete rows out of the range preview. No campus assignments enter the index.
- Explain when a county lookup is required, offer local address copying and show an appropriate San Mateo County tool from unsupported address searches.
- Split rental data from the public record tables in the production build.

## 0.12.0 · 2026-12-29

- Link all 166 agencies to a local enrollment, residency, schools or contact page. Label county directory entries separately and give 45 districts a direct path to a school tool.
- Add 20 local grade references. Check the evidence for grade exceptions, split middle grades and elementary districts paired with unified districts.
- Add a manual live link audit for county offices, state agencies, district pages, PDFs and locator destinations. Check every school directory ID on request.

## 0.11.0 · 2026-12-29

- Compare any two saved homes or county parcels on one map. Identify shared, different and partially shared districts grade by grade. Leave comparisons incomplete on any missing or disputed grade.
- Keep separate A and B markers for units on the same parcel, and link each column to its own county, state and education records.
- Share a comparison, inspect individual homes and return. Reject ambiguous and incomplete links.

## 0.10.0 · 2026-12-29

- Save any indexed county parcel alongside rentals. Store only the identifying key and read the current property record on demand.
- Synchronize saved homes and searches across tabs. Handle unavailable parcels, failed reads, invalid stored searches and delayed parcel links.

## 0.9.0 · 2026-12-29

- Connect every county to the board clerk or records process. Add direct links to 17 Marin County boundary descriptions and 17 corresponding reference maps. Check their publications before rebuilding.
- Separate state tax types from grade evidence, add local grade links and Petaluma’s street lookup, and flag the 21 tax areas with incomplete coverage.
- Check elementary and unified district combinations during refresh and test coverage across all 7,083 tax areas. Take keyboard and phone users directly to a submitted TRA result or error.

## 0.8.0 · 2026-12-28

- Find all 101 Bay Area cities and towns, 121 additional communities and 302 ZIP areas. Show local verification tools when there are no sample rentals.
- Preserve California street names, padded ordinals, unit numbers and known ZIP constraints. Show a notice and require a choice if the county omits a requested ZIP.
- Recognize San Francisco block and lot numbers and wait for the current query before accepting a pasted address. Use the same street matching rules for rentals and county records.

## 0.7.0 · 2026-12-28

- Add **Fit districts** to view the property's school tax districts for the selected grades. Show grade spans directly on the map and use a leader for labels that don’t fit inside small districts.
- Match the district list to visible polygons, with support for holes and islands. Highlight a district from either the list or map.
- Keep homes near map controls accessible through individual or grouped markers. Resolve missing street tiles in Chromium and read local archives on servers without range support.

## 0.6.0 · 2026-12-28

- Give each pair of adjacent or overlapping school districts different colors, including across county lines. Keep a joint district’s color consistent for every county and grade.
- Group rental filters on small screens and keep grade controls and the district filter visible. Show joint districts once and count only rentals matching the other filters with undisputed records.
- Add keyboard navigation to skip the map, enter and dismiss filters, and return to the same listing. Add accessibility scans and a 320-pixel phone layout test to the browser suite.

## 0.5.0 · 2026-12-28

- Link 149 school offices’ enrollment, transfer and district pages and 39 district-designated tools. Identify the two school years for San José Unified. Add a copy-address control without sending an address to a school locator.
- Provide page references for 2,561 street names in three district-issued guides. Check publication fingerprints when rebuilding the page index.
- Route unsuccessful address searches in named localities to the county’s own education resources. Keep the relevant county selected for tax area search and never assign a district by city or street name.

## 0.4.0 · 2026-12-28

- Distinguish the school tax districts in the snapshot, the legal boundary records kept by the county superintendent and the local district’s enrollment decisions. Clarify the scope of the map introduced in 0.3.0.
- Add county education links, direct local locators, the statute, the state tax authority’s explanation and a copyable parcel-specific confirmation request.
- Compare the exact county and state records on demand. Suppress disputed results and distinguish a conflict from an unavailable service.
- Check all 122 distinct rental parcels and six additional samples against the publishing agencies. Add tests for source changes, outages and recovery.

## 0.3.0 · 2026-12-28

- Introduce the responsive Nestline search app with 130 rental snapshots, price markers, filters, sorting, photo galleries and local saved searches.
- Draw elementary, middle and high school tax district boundaries together on a local vector street map. Add independent grade controls and a districts-only mode.
- Add parcel details, direct county and state queries, district contacts, school enrollment links and a nine-county tax area lookup.
- Test property searches, navigation, filters, saved items, grade layers and source records in Chromium, including a phone layout and unavailable photo servers.

## 0.2.0 · 2026-12-28

- Index 1,494,422 public parcels across six counties for local address and parcel-number search.
- Preserve exact county and tax area joins, grade splits and missing levels. Check San Francisco against both its closed-roll BOE table and the current table.
- Add direct record links, open-data notices, deterministic tests and a separate live agency check.

## 0.1.0 · 2026-12-28

- Build a nine-county boundary layer from the California Board of Equalization's 2026 tax areas.
- Resolve county-specific school codes to official education directory records and grade spans.
- Validate 7,083 tax areas, preserve boundary gaps, and reject ambiguous joins.
