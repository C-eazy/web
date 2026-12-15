(function (global) {
  async function runDataset(datasetId, params, signal) {
    const res = await fetch("/api/datasets/" + datasetId + "/run", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(params || {}),
      signal
    });
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      throw new Error("数据集 " + datasetId + " 失败 HTTP " + res.status + (text ? ": " + text.slice(0, 200) : ""));
    }
    const body = await res.json();
    return {
      columns: body.columns || [],
      rows: body.rows || [],
      truncated: !!body.truncated
    };
  }

  global.QueryApi = { runDataset };
})(typeof window !== "undefined" ? window : globalThis);