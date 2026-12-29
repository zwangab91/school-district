import { counties, year, type District } from "./districts.ts";
import { rolls, siteSources, type Parcel } from "./parcels.ts";
import { currentBill } from "./bill.ts";
import marin from "../data/marin.json" with { type: "json" };

// Links to the agencies' own interfaces, alongside the exact rows in their
// public databases. Counties without a parcel feed have a lookup
// for users who can supply the TRA from their own county records.
export const agency: Record<string, { name: string; url: string }> = {
  "01": {
    name: "Alameda County",
    url: "https://data.acgov.org/datasets/2b026350b5dd40b18ed7a321fdcdba81_0/about",
  },
  "07": {
    name: "Contra Costa County Assessor",
    url: "https://www.contracosta.ca.gov/552/Maps-Property-Information",
  },
  "21": {
    name: "Marin County Assessor",
    url: "https://apps.marincounty.gov/TaxRollSearch/",
  },
  "28": {
    name: "Napa County Assessor & GIS",
    url: "https://www.arcgis.com/home/item.html?id=eef5363332e04774a6f52dfd40a04062",
  },
  "38": {
    name: "San Francisco Assessor-Recorder",
    url: "https://data.sf.gov/Housing-and-Buildings/Assessor-Historical-Secured-Property-Tax-Rolls/wv5m-vpq2",
  },
  "41": {
    name: "San Mateo County Assessor",
    url: "https://smcacre.gov/assessor/property-tax-look",
  },
  "43": {
    name: "Santa Clara County Assessor",
    url: "https://asr.santaclaracounty.gov/online-services/property-search/search-by-map",
  },
  "48": {
    name: "Solano County",
    url: "https://www.arcgis.com/home/item.html?id=4edbdc0200684ec7b851bebb26ae40cb",
  },
  "49": {
    name: "Sonoma County Clerk-Recorder-Assessor",
    url: "https://socogis.sonomacounty.ca.gov/map/rest/services/CRAPublic/ParcelsPublic/MapServer/0",
  },
};
// The county superintendent maintains the legal descriptions. These are
// education-office guidance pages or contacts, not scraped assignment data.
// A separate locator is listed only when the office itself directs families
// there. In particular, do not substitute trustee-area maps.
interface Authority {
  office: string;
  url: string;
  tool?: { label: string; url: string };
}
export const education: Record<string, Authority> = {
  "01": {
    office: "Alameda County Office of Education",
    url: "https://acoe.org/34593_3",
  },
  "07": {
    office: "Contra Costa County Office of Education",
    url: "https://www.cccoe.k12.ca.us/For-Districts/County-School-Districts/index.html",
  },
  "21": {
    office: "Marin County Office of Education",
    url: "https://www.marinschools.org/districts-schools/districts/marin-county-school-districts#fs-panel-30827",
  },
  "28": {
    office: "Napa County Office of Education",
    url: "https://napacoe.org/districts/",
    tool: {
      label: "County office contact details",
      url: "https://sd.cde.ca.gov/SchoolDirectory/details?cdscode=28102800000000",
    },
  },
  "38": {
    office: "San Francisco Unified School District",
    url: "https://www.sfusd.edu/about-sfusd/contact-us",
    tool: {
      label: "SFUSD residency rules",
      url: "https://www.sfusd.edu/schools/enroll/apply/requirements#32236-age-residency-and-health-requirements",
    },
  },
  "41": {
    office: "San Mateo County Office of Education",
    url: "https://www.smcoe.org/schools/school-districts",
    tool: {
      label: "School district locator",
      url: "https://smcoe-cla.maps.arcgis.com/apps/instant/lookup/index.html?appid=8bef9a435b20487aa20e4b657aa017bc",
    },
  },
  "43": {
    office: "Santa Clara County Office of Education",
    url: "https://www.sccoe.org/resources/families/Pages/School-District-Locator.aspx",
    tool: {
      label: "County education map",
      url: "https://publicschooldirectory.sccoe.org/districtmap.aspx",
    },
  },
  "48": {
    office: "Solano County Office of Education",
    url: "https://www.solanocoe.net/About/About-SCOE/Solano-School-District--Charter-Schools/index.html",
  },
  "49": {
    office: "Sonoma County Office of Education",
    url: "https://www.scoe.org/for-families",
    tool: {
      label: "County district lookup",
      url: "https://secure.sonoma-county.org/vote/districtlookup.aspx?sid=1070",
    },
  },
};
// Education Code § 2600 distinguishes the county superintendent's
// transcript from the underlying records kept by the board of supervisors.
export const boardRecords: Record<string, string> = {
  "01": "https://www.acgov.org/clerk/forms/Public-Records-Request-Form-6-2024.pdf",
  "07": "https://www.contracosta.ca.gov/6952/Clerk-of-the-Board-Document-Center",
  "21": "https://www.marincounty.gov/departments/county-counsel/public-records",
  "28": "https://www.napacounty.gov/3711/Board-of-Supervisors-Special-Districts-R",
  "38": "https://www.sf.gov/department-office-of-the-clerk-of-the-board-of-supervisors",
  "41": "https://www.smcgov.org/ceo/public-records-act-pra-request-form",
  "43": "https://cob.santaclaracounty.gov/records-and-filings/public-meeting-body-records",
  "48": "https://www.solanocounty.gov/government/clerk-board",
  "49": "https://sonomacounty.gov/california-public-records-act-(cpra)-resource",
};

// The superintendent's transcript and the board's original orders are
// separate records. These links contain no parcel or family information.
export const boundaryContacts: Record<
  string,
  {
    label: string;
    url: string;
    hint: string;
    changes?: { label: string; url: string };
  }
> = {
  "01": {
    label: "Superintendent’s office",
    url: "https://acoe.org/superintendent#stack_content_601844",
    hint: "Under General Inquiries, use Contact Us to reach the superintendent’s office.",
  },
  "07": {
    label: "Boundary committee contacts",
    url: "https://www.cccoe.k12.ca.us/About-CCCOE/County-Board-of-Education/County-Committee-on-School-District-Organization/index.html",
    hint: "Use Public Records Request at the bottom of the page. If the portal is unavailable, call the listed staff contact.",
  },
  "21": {
    label: "County education records form",
    url: "https://www.marinschools.org/public-records-request2/public-records-request-form",
    hint: "Paste this into the description of public records on the education office’s form.",
    changes: {
      label: "County committee meetings",
      url: "https://www.marinschools.org/districts-schools/districts/county-committee-on-school-district-organization",
    },
  },
  "28": {
    label: "Superintendent’s office",
    url: "https://napacoe.org/about/about-the-superintendent/#custom_html-32",
    hint: "Use Contact Details to reach the county superintendent’s office.",
    changes: {
      label: "Education board meetings",
      url: "https://napacoe.org/board-of-education/",
    },
  },
  "38": {
    label: "SFUSD records instructions",
    url: "https://www.sfusd.edu/about-sfusd/contact-us#30671",
    hint: "Expand Requesting Public Records for the email address and contact details to include.",
  },
  "41": {
    label: "Superintendent’s office",
    url: "https://www.smcoe.org/about/county-office/superintendent#fsEl_24786",
    hint: "See Superintendent’s Office Staff for contacts. The county committee also lists recent territory transfers.",
    changes: {
      label: "Territory transfer archive",
      url: "https://www.smcoe.org/schools/school-districts/district-boundaries-ccsdo",
    },
  },
  "43": {
    label: "County education records request",
    url: "https://www.sccoe.org/depts/public-affairs/Pages/CPRA.aspx#headingTwo",
    hint: "Open “How do I make a request?” for the email address and required details.",
    changes: {
      label: "County committee meetings",
      url: "https://www.sccoe.org/executive-services/countycommittee/Pages/Agenda-and-Minutes.aspx",
    },
  },
  "48": {
    label: "County education records request",
    url: "https://www.solanocoe.net/Community-Engagement/#61cba4ba6b774c60b0001c65a14cf0bc",
    hint: "See Public Records Requests for the education office’s email address.",
    changes: {
      label: "County committee meetings",
      url: "https://www.solanocoe.net/Board/County-Committee-of-School-District-Organization/index.html",
    },
  },
  "49": {
    label: "Superintendent’s office",
    url: "https://www.scoe.org/about-scoe/county-superintendent#fsEl_6457",
    hint: "See Contacts for the superintendent’s office. Boundary changes appear in the committee’s meeting records.",
    changes: {
      label: "County committee meetings",
      url: "https://www.scoe.org/about-scoe/school-district-organization",
    },
  },
};

// § 37200 uses July 1 through June 30, including when the family is
// searching from outside California. District classroom calendars vary.
export function currentSchoolYearStart(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Los_Angeles",
    year: "numeric",
    month: "numeric",
  }).formatToParts(now);
  const year = Number(parts.find((part) => part.type === "year")!.value);
  const month = Number(parts.find((part) => part.type === "month")!.value);
  return month < 7 ? year - 1 : year;
}

export function schoolYearLabel(start: number) {
  return start + "–" + String(start + 1).slice(-2);
}

export function boundaryRequest(
  p: Pick<Parcel, "street" | "city" | "zip" | "apn" | "county">,
  start = currentSchoolYearStart(),
) {
  return [
    "Please send the school district boundary records for",
    p.street + ", " + p.city + ", CA" + (p.zip ? " " + p.zip : ""),
    "(" + counties[p.county].name + " County, APN " + p.apn + ")",
    "for the " +
      schoolYearLabel(start) +
      " school year (July 1, " +
      start +
      " through June 30, " +
      (start + 1) +
      ").",
    "Please include the relevant part of the superintendent’s transcript and any applicable board orders, maps, approved changes and effective dates for K–5, 6–8 and 9–12, including grade splits (California Education Code §§ 2600 and 35765).",
  ].join(" ");
}
// County descriptions cover only that county's portion of a joint district.
export function boundaryDocuments({
  county,
  cds,
}: Pick<District, "county" | "cds">) {
  if (county !== "21" || !Object.hasOwn(marin, cds)) return;
  return marin[cds as keyof typeof marin];
}
function statute(section: string, code: "EDC" | "GOV" = "EDC") {
  return (
    "https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?sectionNum=" +
    section +
    ".&lawCode=" +
    code
  );
}

export const officials = {
  marinBill: "https://apps.marincounty.gov/TaxBillOnline",
  marinGuide:
    "https://www.marincounty.gov/departments/finance/property-tax/how-read-your-secured-property-tax-bill",
  marinAssessor:
    "https://arcc.marincounty.gov/general-information/about-our-department/assessors-office/assessor-mapping-division",
  contraCostaGuide:
    "https://www.contracosta.ca.gov/DocumentCenter/View/45682/CCC_SecBill_How-To-Read?bidId=#page=2",
  contraCostaTerms:
    "https://gis.cccounty.us/Downloads/Assessor/Data%20Disclaimer.pdf",
  sanMateoFiles: "https://www.smcgov.org/tsd/gis-data-download",
  gazetteer:
    "https://www.census.gov/geographies/reference-files/time-series/geo/gazetteer-files.html",
  educationCode: statute("2600"),
  boundaryOrders: statute("35765"),
  orderEvidence: statute("35766"),
  completion: statute("35530"),
  effectiveDate: statute("35534"),
  schoolYear: statute("37200"),
  residency: statute("48200"),
  residencyExceptions: statute("48204"),
  residencyEvidence: statute("48204.1"),
  filingContents: statute("54901", "GOV"),
  filingOffices: statute("54902", "GOV"),
  boeRecords: "https://www.boe.ca.gov/info/publicrecords.htm",
  napaHandbook:
    "https://napacoe.org/wp-content/uploads/2026/06/ncoe_governance_team_handbook_final_jJune_2026.pdf#page=7",
  taxAreas: "https://www.boe.ca.gov/proptaxes/sprdcont.htm",
  directory: "https://www.cde.ca.gov/ds/si/ds/pubschls.asp",
  state: "https://www.boe.ca.gov/maps/",
  sonomaTerms:
    "https://socogis.sonomacounty.ca.gov/map/rest/services/CRAPublic/ParcelsPublic/MapServer/info/iteminfo",
  sonomaLicense: "https://creativecommons.org/licenses/by-sa/3.0/us/",
};

const fields: Record<string, string> = {
  "01": "APN,TRAPrimary,TRASecondary,SitusStreetNumber,SitusStreetName,SitusUnit,SitusCity,SitusZip",
  "28": "ASMT,TRA,StreetAddr,FullSitusAddress1,Zip,asmt_status",
  "43": "APN,TRA,HOUSE_NUM,HOUSE_SUFF,ST_DIR,ST_NAME,ST_TYP,UNIT_NUM,CITY,SITUS_ZIP,FEATURE",
  "48": "parcelid,p_address,sitecity,rollyear,tac,d_school,status,situs",
  "49": "APN,TaxRateArea,SitusFormatted1,SitusFormatted2,Value601RollYear,AsmtStatus",
};
export const taxField: Record<string, string> = {
  "41": "TRA",
  "01": "TRAPrimary + TRASecondary",
  "28": "TRA",
  "43": "TRA",
  "48": "tac",
  "49": "TaxRateArea",
  "38": "tax_rate_area_code",
};

function query(url: string, where: string, outFields: string) {
  return (
    url +
    "/query?" +
    new URLSearchParams({
      where,
      outFields,
      returnGeometry: "false",
      f: "pjson",
    })
  );
}

function marinId(apn: string) {
  if (!/^\d{3}-\d{3}-\d{2}$/.test(apn)) throw new Error("Invalid Marin APN");
  return "Parcel='" + apn.replaceAll("-", "") + "'";
}
export function marinAddress(apn: string) {
  return query(
    siteSources["21"].url,
    marinId(apn) + " AND PrimaryID='Y'",
    "Parcel,PropID,Formatted,PrimaryID,MailCity,ZipCode,Unit,UnitCode",
  );
}
export function parcelRecord({ county, apn }: Pick<Parcel, "county" | "apn">) {
  if (county === "21")
    return query(siteSources["21"].parcelUrl!, marinId(apn), "Parcel,Prop_ID");
  if (county === "07") return currentBill(apn);
  if (!rolls[county] || !/^[0-9A-Za-z -]{1,36}$/.test(apn))
    throw new Error("Invalid parcel");
  const { url, year } = rolls[county];
  if (county === "41") return url;
  if (county === "38")
    return (
      url +
      "?" +
      new URLSearchParams({
        parcel_number: apn,
        closed_roll_year: String(year),
        $select:
          "closed_roll_year,parcel_number,property_location,tax_rate_area_code",
      })
    );
  const id = fields[county].split(",")[0];
  return query(url, id + "='" + apn + "'", fields[county]);
}
// Public forms where people can paste the parcel number themselves. Keep
// the referring county pages alongside vendor-hosted forms. Never pass a
// parcel to a vendor, accept terms or read data from these entry points.
export const lookupForms: Record<string, { url: string; referral?: string }> = {
  "01": {
    url: "https://propinfo.acgov.org/",
    referral: "https://www.acassessor.org/homeowners/assessed-value-look-up/",
  },
  "07": { url: agency["07"].url },
  "21": { url: agency["21"].url },
  "28": {
    url: "https://common1.mptsweb.com/mbap/napa/asr",
    referral: "https://www.napacounty.gov/1055/Real-Property",
  },
  "38": {
    url: "https://sfplanninggis.org/pim/?pub=true",
    referral: "https://www.sf.gov/departments--assessor-recorder",
  },
  "41": { url: agency["41"].url },
  "43": {
    url: "https://asr.santaclaracounty.gov/online-services/property-search/real-property",
  },
  "48": {
    url: "https://ca-solano.publicaccessnow.com/Assessor.aspx",
    referral: "https://www.solanocounty.gov/government/assessorrecorder",
  },
  "49": {
    url: "https://common1.mptsweb.com/mbap/SONOMA/asr",
    referral:
      "https://sonomacounty.gov/administrative-support-and-fiscal-services/clerk-recorder-assessor/assessor/real-property/search-parcel-info",
  },
};
export function countyPortal({ county }: Pick<Parcel, "county">) {
  return lookupForms[county].url;
}
export function stateMap(county: string) {
  return "https://www.arcgis.com/home/item.html?id=" + counties[county].item;
}
export function stateRecord(county: string, area: string, roll = year) {
  if (
    !counties[county] ||
    !/^\d{6}$/.test(area) ||
    (roll !== year && !(county === "38" && roll === rolls["38"].year))
  )
    throw new Error("Invalid tax area");
  const url = counties[county].source.replace(
    "_" + year + "_",
    "_" + roll + "_",
  );
  return query(
    url + "/2",
    "TRA='" + area + "' AND DIST_TYPE IN ('02','03','04') AND PARENT='True'",
    "CO,TRA,DISTRICT,DIST_TYPE,DIST_CAT,D_CODE,PARENT",
  );
}

export function directoryRecord({ cds }: District) {
  return (
    "https://sd.cde.ca.gov/SchoolDirectory/details?cdscode=" + cds + "0000000"
  );
}
export function districtSite({ website }: District) {
  if (website.startsWith("http://")) {
    // Legacy HTTP addresses in the directory have current secure homepages.
    return website.replace(/^http:\/\/(?:district\.)?/, "https://www.");
  }
  return website.startsWith("https://") ? website : "https://" + website;
}

export function countyMap(county: string) {
  return (
    "https://www.boe.ca.gov/maps/" +
    counties[county].name.replaceAll(" ", "").toLowerCase() +
    "co.htm"
  );
}
