/**
 * 物料计划准确率：页面控件 ↔ 表 mpo_mrp_accuracy_detail 映射。
 * 数据集 id=6：run 传 start_date / end_date / series_key；期次在浏览器过滤。
 */
(function (global) {
  const TABLE = "mpo_mrp_accuracy_detail";

  /** @type {Record<string, { api?: string, column: string, scope: 'run'|'client' }>} */
  const CONTROL_MAP = {
    start_date: { api: "start_date", column: "filter_start_date", scope: "run" },
    end_date: { api: "end_date", column: "filter_end_date", scope: "run" },
    organization_code: { column: "organization_code", scope: "client" },
    "f-period": { column: "attrs.planning_period_code", scope: "client" },
    "dim-figure": { api: "series_key", column: "series_key", scope: "run" }
  };

  function periodFromPage() {
    const el = document.getElementById("f-period");
    return (el && el.value) || "";
  }

  function orgFromPage() {
    const el = document.getElementById("f-org");
    return (el && el.value) || "";
  }

  /** POST /api/datasets/6/run */
  function buildRunBody(seriesKey) {
    const url = QueryParams.fromSearch();
    return {
      start_date: url.start_date,
      end_date: url.end_date,
      series_key: seriesKey || "DUN-WEEK"
    };
  }

  function rowPeriod(row) {
    const a = row.attrs;
    if (!a || typeof a !== "object") return "";
    return a.planning_period_code || "";
  }

  /** 兜底：按 series_key 剔除其它维度行 */
  function filterRowsBySeriesKey(rows, seriesKey) {
    const sk = seriesKey || "DUN-WEEK";
    return BoardAssembler.norm(rows || []).filter(
      (r) => r.grain === "org_code" || r.series_key === sk
    );
  }

  function rowsForFigure(allRows, figureCode, periodCode) {
    const period = periodCode != null ? periodCode : periodFromPage();
    const fig = figureCode || "DUN-WEEK";
    const list = BoardAssembler.norm(allRows || []);
    return list.filter((r) => {
      if (r.grain === "org_code") return true;
      if (r.series_key !== fig) return false;
      if (period) {
        const p = rowPeriod(r);
        if (p && p !== period) return false;
      }
      return true;
    });
  }

  global.MpoMrpAccuracyQuery = {
    TABLE,
    CONTROL_MAP,
    buildRunBody,
    filterRowsBySeriesKey,
    rowsForFigure,
    periodFromPage,
    orgFromPage
  };
})(typeof window !== "undefined" ? window : globalThis);