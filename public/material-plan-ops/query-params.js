(function (global) {
  const DEFAULT_START = "2026-10-01";
  const DEFAULT_END = "2026-12-09";

  function fromSearch(search) {
    const q = new URLSearchParams(search == null ? location.search : search);
    return {
      start_date: q.get("start_date") || DEFAULT_START,
      end_date: q.get("end_date") || DEFAULT_END,
      organization_code: q.get("organization_code") || ""
    };
  }

  function toQuery(params) {
    const q = new URLSearchParams();
    if (params.start_date) q.set("start_date", params.start_date);
    if (params.end_date) q.set("end_date", params.end_date);
    if (params.organization_code) q.set("organization_code", params.organization_code);
    return q.toString();
  }

  global.QueryParams = { fromSearch, toQuery, DEFAULT_START, DEFAULT_END };
})(typeof window !== "undefined" ? window : globalThis);