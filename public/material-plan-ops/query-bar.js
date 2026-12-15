(function () {
  const root = document.getElementById("query");
  root.innerHTML =
    '<div class="filters">' +
    '<label>开始日期<input id="q-start" type="date" value="2026-10-01" /></label>' +
    '<label>结束日期<input id="q-end" type="date" value="2026-12-09" /></label>' +
    '<label>组织<select id="q-org" class="sel"><option value="">全部组织</option></select></label>' +
    '<button type="button" class="btn" id="q-search">查询</button>' +
    '<button type="button" class="btn ghost" id="q-reset">重置</button>' +
    "</div>";

  function readFilters() {
    return {
      start_date: document.getElementById("q-start").value,
      end_date: document.getElementById("q-end").value,
      organization_code: document.getElementById("q-org").value
    };
  }

  function queryStringFromFilters() {
    const f = readFilters();
    const q = new URLSearchParams();
    q.set("embed", "1");
    q.set("start_date", f.start_date);
    q.set("end_date", f.end_date);
    if (f.organization_code) q.set("organization_code", f.organization_code);
    return q.toString();
  }

  window.MpoQueryBar = {
    readFilters,
    queryStringFromFilters
  };

  document.getElementById("q-reset").onclick = () => {
    document.getElementById("q-start").value = "2026-10-01";
    document.getElementById("q-end").value = "2026-12-09";
    document.getElementById("q-org").value = "";
  };

  document.getElementById("q-search").onclick = () => {
    if (typeof window.refreshMpoIframe === "function") window.refreshMpoIframe();
  };
})();