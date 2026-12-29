// The Assessor includes a check digit. The official bill URL uses only the
// nine-digit body, with separators. Verify all ten digits on the document.
export const currentBill = (apn: string) => {
  if (!/^\d{3}-\d{3}-\d{3}-\d$/.test(apn))
    throw new Error("Invalid Contra Costa parcel");
  return (
    "https://taxcolp.contracosta.ca.gov/PTS_TaxbillsHtmlCY?APN=" +
    apn.slice(0, -2)
  );
};
export const billPath = "api/contra-costa/bill";
export interface Bill {
  apn: string;
  year: number;
  address: string;
  area: string;
}
