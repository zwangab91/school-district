import { districtOptions, districts, levels } from "./districts.ts";
import { districtArea, initialState, type SearchState } from "./homes.ts";

export function propertyRequested(params: URLSearchParams) {
  return ["home", "county", "apn", "compare"].some((key) => params.has(key));
}

// District links describe a map view only. Property links always resolve
// independently and never take a district or assignment from the URL.
const bands = levels.map(({ id, grades }) => ({
  id,
  label: grades.replace("–", "-"),
}));

export function openingSearch(params: URLSearchParams): SearchState {
  const state: SearchState = {
    ...initialState,
    outlines: params.get("map") === "tax" ? "tax" : "education",
  };
  if (propertyRequested(params) || params.getAll("district").length !== 1)
    return state;
  const code = params.get("district");
  const district = districtOptions.find(
    (d) => d.district.cds === code,
  )?.district;
  if (!district || params.getAll("grades").length > 1) return state;
  const grades = params.get("grades");
  if (grades === "none") state.levels = [];
  else if (grades !== null) {
    const requested = grades.split(",");
    const selected = bands.filter((b) => requested.includes(b.label));
    if (selected.length !== requested.length) return state;
    state.levels = selected.map((b) => b.id);
  }
  state.filters = { ...state.filters, district: district.code };
  state.area = districtArea(district, state.outlines, state.levels);
  return state;
}

export function districtLink(base: string, search: SearchState) {
  const url = new URL(base);
  const params = url.searchParams;
  const district = districts[search.filters.district];
  if (propertyRequested(params) || (!district && !params.has("district")))
    return url;
  params.delete("district");
  params.delete("grades");
  params.delete("map");
  if (district) {
    params.set("district", district.cds);
    const active = bands.filter((b) => search.levels.includes(b.id));
    if (active.length !== bands.length)
      params.set("grades", active.map((b) => b.label).join(",") || "none");
  }
  if (search.outlines === "tax") params.set("map", "tax");
  return url;
}
