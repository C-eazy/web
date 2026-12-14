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
  // shortcut: 静态页，查询不改 iframe 里的数字，只保留这里的条件
  document.getElementById("q-reset").onclick = () => {
    document.getElementById("q-start").value = "2026-10-01";
    document.getElementById("q-end").value = "2026-12-09";
    document.getElementById("q-org").value = "";
  };
})();
