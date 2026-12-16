export interface ReportPresentation {
  id: number
  name: string
  kind?: string | null
  entryPath?: string | null
}

const boardPages: Record<string, string> = {
  运营一致性报表: '/yunying-visual.html?id={id}',
  PR直接释放率: '/material-plan-ops/index.html?tab=pr.html',
  物料预测直接释放率: '/material-plan-ops/index.html?tab=forecast.html',
  叫料计划直接释放率: '/material-plan-ops/index.html?tab=call.html',
  急单数量: '/material-plan-ops/index.html?tab=urgent.html',
  物料计划波动率: '/material-plan-ops/index.html?tab=wave.html',
  物料需求满足率: '/material-plan-ops/index.html?tab=fulfill.html',
  物料承诺达成率: '/material-plan-ops/index.html?tab=commit.html',
  手工RP统计: '/material-plan-ops/index.html?tab=manual-rp.html',
  物料计划准确率: '/material-plan-ops/index.html?tab=mrp-accuracy.html',
  完工率看板: '/process-plan/index.html?tab=completion.html',
  齐套运营看板: '/process-plan/index.html?tab=kitting.html',
  加工计划变革进展看板: '/process-plan/index.html?tab=change.html',
  在制工单执行监控: '/process-plan/index.html?tab=wip.html',
  未完工工单分析看板: '/process-plan/index.html?tab=unfinished.html',
}

export function isBoard(report: ReportPresentation) {
  if (report.kind === 'board') return true
  if (report.kind === 'sheet') return false
  return Boolean(boardPages[report.name]) || report.name.includes('运营一致性')
}

export function boardEntry(report: ReportPresentation) {
  if (!isBoard(report)) return null
  const stored = report.entryPath?.trim()
  if (stored) return stored
  return boardPages[report.name] ?? (report.name.includes('运营一致性') ? '/yunying-visual.html?id={id}' : null)
}

export function boardHref(report: ReportPresentation) {
  const entry = boardEntry(report)
  return entry ? entry.replaceAll('{id}', String(report.id)) : null
}
