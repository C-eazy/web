<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import GridView from '../components/GridView.vue'
import { api } from '../api'
import { boardHref } from '../reportKind'
import type { Dataset, Datasource, QueryResult } from '../types'
import {
  cellKey,
  clearContent,
  deleteCols,
  deleteRows,
  insertCol,
  insertRow,
  mergeSelection,
  normalizeRange,
  normalizeTemplate,
  patchStyle,
  setBinding,
  setCellFields,
  setColWidth,
  setRowHeights,
  setText,
  unmergeSelection,
  type Binding,
  type Cell,
  type CellRule,
  type CellStyle,
  type Merge,
  type Range,
  type ReportChart,
  type ReportLink,
  type ReportParam,
  type ReportPivot,
  type Template,
} from '../grid'

const route = useRoute()
const router = useRouter()
const id = computed(() => Number(route.params.id))
const lockedBoard = ref<string | null>(null)
const isBoardMode = ref(false)
const reportKind = ref<'sheet' | 'board'>('sheet')
const entryPath = ref('')
const name = ref('')
const description = ref('')
const template = ref<Template | null>(null)
const datasources = ref<Datasource[]>([])
const datasets = ref<Dataset[]>([])
const columns = ref<Record<string, string[]>>({})
const trial = ref<QueryResult | null>(null)
const tab = ref<'source' | 'dataset' | 'param' | 'chart'>('dataset')
const error = ref('')
const notice = ref('')
const anchor = ref({ r: 0, c: 0 })
const selection = ref<Range>({ r1: 0, c1: 0, r2: 0, c2: 0 })
const editing = ref<{ r: number; c: number; text: string } | null>(null)
const sourceForm = ref({ id: 0, name: '', jdbcUrl: '', username: 'root', password: '', driverClass: 'com.mysql.cj.jdbc.Driver' })
const datasetForm = ref({ id: 0, name: '', datasourceId: 0, sql: '', kind: 'sql' })
const paramForm = ref<ReportParam>({ name: '', label: '', type: 'text', defaultValue: '', options: '' })
const editingParam = ref<string | null>(null)
const chartForm = ref<ReportChart>({ title: '', type: 'bar', dataset: '', categoryField: '', valueField: '' })
const editingChart = ref<number | null>(null)
const tables = ref<string[]>([])
const tableColumns = ref<string[]>([])
const formatClipboard = ref<CellStyle | null>(null)
const dictForm = ref({ name: '', lines: '' })
const ruleForm = ref<CellRule>({ op: 'gt', value: '', color: '#dc2626', background: '#fee2e2' })
const pivotForm = ref<ReportPivot>({ dataset: '', rowField: '', colField: '', valueField: '', row: 0, col: 0 })
const pivotChild = ref({ row: '', col: '' })
const linkForm = ref<ReportLink>({ masterDataset: '', masterField: '', detailDataset: '', detailField: '' })

const focusCell = computed(() => template.value?.cells[cellKey(anchor.value.r, anchor.value.c)])
const activeDataset = computed(() => datasets.value.find((item) => item.name === focusCell.value?.binding?.dataset))
const fieldOptions = computed(() => {
  const datasetName = focusCell.value?.binding?.dataset || datasetForm.value.name
  return columns.value[datasetName] ?? []
})

function showError(err: unknown, fallback: string) {
  error.value = err instanceof Error ? err.message : fallback
  notice.value = ''
}

function changeTemplate(mutator: (current: Template) => Template) {
  if (!template.value) return
  try {
    template.value = mutator(template.value)
    error.value = ''
  } catch (err) {
    showError(err, '操作失败')
  }
}

function clampSelection() {
  if (!template.value) return
  const box = normalizeRange(selection.value)
  const r1 = Math.min(box.r1, template.value.rowCount - 1)
  const c1 = Math.min(box.c1, template.value.colCount - 1)
  const r2 = Math.min(box.r2, template.value.rowCount - 1)
  const c2 = Math.min(box.c2, template.value.colCount - 1)
  selection.value = { r1, c1, r2, c2 }
  anchor.value = { r: r1, c: c1 }
}

function selectStart(payload: { r: number; c: number; shift: boolean; merge: Merge | null }) {
  commitEdit()
  if (payload.shift) {
    selection.value = normalizeRange({ r1: anchor.value.r, c1: anchor.value.c, r2: payload.r, c2: payload.c })
    return
  }
  if (payload.merge) {
    anchor.value = { r: payload.merge.r, c: payload.merge.c }
    selection.value = {
      r1: payload.merge.r,
      c1: payload.merge.c,
      r2: payload.merge.r + payload.merge.rowSpan - 1,
      c2: payload.merge.c + payload.merge.colSpan - 1,
    }
    return
  }
  anchor.value = { r: payload.r, c: payload.c }
  selection.value = { r1: payload.r, c1: payload.c, r2: payload.r, c2: payload.c }
}

function selectExtend(payload: { r: number; c: number }) {
  selection.value = normalizeRange({ r1: anchor.value.r, c1: anchor.value.c, r2: payload.r, c2: payload.c })
}

function commitEdit() {
  if (!editing.value || !template.value) return
  const current = editing.value
  editing.value = null
  template.value = setText(template.value, current.r, current.c, current.text)
}

function onEdit(payload: { r: number; c: number }) {
  if (!template.value) return
  const cell = template.value.cells[cellKey(payload.r, payload.c)]
  editing.value = { r: payload.r, c: payload.c, text: cell?.binding ? '' : cell?.text ?? '' }
}

function dropField(payload: { r: number; c: number; dataset: string; field: string }) {
  if (!template.value) return
  const binding: Binding = { dataset: payload.dataset, field: payload.field, expand: 'down' }
  template.value = setBinding(template.value, payload.r, payload.c, binding)
  anchor.value = { r: payload.r, c: payload.c }
  selection.value = { r1: payload.r, c1: payload.c, r2: payload.r, c2: payload.c }
}

function stylePatch(patch: Partial<CellStyle>) {
  changeTemplate((current) => patchStyle(current, selection.value, patch))
}

function toggleBold() {
  const cell = focusCell.value
  stylePatch({ bold: !cell?.style?.bold })
}

function toggleBorder() {
  const cell = focusCell.value
  stylePatch({ border: !cell?.style?.border })
}

function updateFocusText(text: string) {
  changeTemplate((current) => setText(current, anchor.value.r, anchor.value.c, text))
}

function updateBinding(patch: Partial<Binding>) {
  const current = focusCell.value?.binding
  const binding: Binding = {
    dataset: patch.dataset ?? current?.dataset ?? '',
    field: patch.field ?? current?.field ?? '',
    expand: patch.expand ?? current?.expand ?? 'down',
  }
  if (!binding.dataset || !binding.field) {
    changeTemplate((template) => setBinding(template, anchor.value.r, anchor.value.c, binding.dataset || binding.field ? binding : null))
    return
  }
  changeTemplate((template) => setBinding(template, anchor.value.r, anchor.value.c, binding))
}

async function save() {
  if (!template.value) return
  commitEdit()
  const reportName = name.value.trim()
  if (!reportName) {
    showError(new Error('请填写报表名称'), '请填写报表名称')
    return
  }
  if (reportName.length > 128) {
    showError(new Error('报表名称不能超过 128 个字符'), '请填写报表名称')
    return
  }
  if (reportKind.value === 'board' && entryPath.value.trim() && !entryPath.value.trim().startsWith('/')) {
    showError(new Error('看板地址需要以 / 开头'), '看板地址不合法')
    return
  }
  error.value = ''
  try {
    const saved = await api.updateReport(id.value, {
      name: reportName,
      description: description.value,
      template: template.value,
      kind: reportKind.value,
      entryPath: reportKind.value === 'board' ? entryPath.value.trim() || null : null,
    })
    await applyLoaded(saved, false)
    notice.value = '已保存'
    if (route.query.new) await router.replace({ path: route.path, query: {} })
  } catch (err) {
    showError(err, '保存失败')
  }
}

async function preview() {
  await save()
  if (!error.value && !isBoardMode.value) await router.push(`/preview/${id.value}`)
}

async function savePresentation() {
  const reportName = name.value.trim()
  if (!reportName) {
    showError(new Error('请填写报表名称'), '请填写报表名称')
    return
  }
  if (reportKind.value === 'board' && entryPath.value.trim() && !entryPath.value.trim().startsWith('/')) {
    showError(new Error('看板地址需要以 / 开头'), '看板地址不合法')
    return
  }
  error.value = ''
  try {
    const saved = await api.updateReport(id.value, {
      name: reportName,
      description: description.value,
      kind: reportKind.value,
      entryPath: reportKind.value === 'board' ? entryPath.value.trim() || null : null,
    })
    await applyLoaded(saved, false)
    notice.value = '已保存'
  } catch (err) {
    showError(err, '保存失败')
  }
}

async function applyLoaded(report: Awaited<ReturnType<typeof api.getReport>>, fresh: boolean) {
  name.value = fresh && route.query.new === '1' ? '' : report.name
  description.value = report.description ?? ''
  reportKind.value = report.kind === 'board' ? 'board' : 'sheet'
  entryPath.value = report.entryPath ?? ''
  if (reportKind.value === 'board') {
    isBoardMode.value = true
    lockedBoard.value = boardHref(report)
    template.value = null
    tab.value = 'dataset'
    await loadCatalog()
    showCurrentReport()
    return
  }
  isBoardMode.value = false
  lockedBoard.value = null
  template.value = normalizeTemplate(report.template)
  if (template.value.pivot) {
    pivotForm.value = { ...template.value.pivot }
    pivotChild.value = {
      row: template.value.pivot.rowFields?.[1] || '',
      col: template.value.pivot.colFields?.[1] || '',
    }
  }
}

async function loadCatalog() {
  datasources.value = await api.listDatasources()
  datasets.value = await api.listReportDatasets(id.value)
}

function resetSource() {
  sourceForm.value = { id: 0, name: '', jdbcUrl: '', username: 'root', password: '', driverClass: 'com.mysql.cj.jdbc.Driver' }
}

function resetDataset() {
  datasetForm.value = { id: 0, name: '', datasourceId: datasources.value[0]?.id ?? 0, sql: 'SELECT name, age, salary_money FROM demo', kind: 'sql' }
  trial.value = null
}

async function saveSource() {
  error.value = ''
  notice.value = ''
  const payload: Record<string, string> = {
    name: sourceForm.value.name,
    jdbcUrl: sourceForm.value.jdbcUrl,
    username: sourceForm.value.username,
    driverClass: sourceForm.value.driverClass,
  }
  if (!sourceForm.value.id || sourceForm.value.password) payload.password = sourceForm.value.password
  try {
    if (sourceForm.value.id) await api.updateDatasource(sourceForm.value.id, payload)
    else await api.createDatasource({ ...payload, password: sourceForm.value.password })
    await loadCatalog()
    notice.value = '数据源已保存'
    resetSource()
  } catch (err) {
    showError(err, '保存数据源失败')
  }
}

function editSource(source: Datasource) {
  sourceForm.value = { ...source, password: '' }
}

async function testSource(sourceId?: number) {
  error.value = ''
  try {
    if (sourceId) await api.testDatasource(sourceId)
    else {
      await api.testDraft({
        jdbcUrl: sourceForm.value.jdbcUrl,
        username: sourceForm.value.username,
        password: sourceForm.value.password,
        driverClass: sourceForm.value.driverClass,
      })
    }
    notice.value = '连接成功'
  } catch (err) {
    showError(err, '连接失败')
  }
}

function resizeColumn(column: number, width: number) {
  if (!template.value) return
  template.value = setColWidth(template.value, column, width)
}

function updateRowHeight(height: number) {
  if (!template.value) return
  template.value = setRowHeights(template.value, selection.value.r1, selection.value.r2, height)
}

function onEditInput(text: string) {
  if (editing.value) editing.value.text = text
}

async function removeSource(sourceId: number) {
  if (!window.confirm('删除这个数据源？')) return
  try {
    await api.deleteDatasource(sourceId)
    await loadCatalog()
  } catch (err) {
    showError(err, '删除失败')
  }
}

async function saveDataset() {
  error.value = ''
  const payload = {
    name: datasetForm.value.name,
    datasourceId: datasetForm.value.kind === 'sql' ? Number(datasetForm.value.datasourceId) : null,
    sql: datasetForm.value.sql,
    kind: datasetForm.value.kind,
    reportId: id.value,
  }
  try {
    const saved = datasetForm.value.id
      ? await api.updateDataset(datasetForm.value.id, payload)
      : await api.createDataset(payload)
    datasetForm.value.id = saved.id
    await loadCatalog()
    notice.value = '数据集已保存'
    return true
  } catch (err) {
    showError(err, '保存数据集失败')
    return false
  }
}

async function runDataset(dataset: { id: number } = datasetForm.value) {
  error.value = ''
  trial.value = null
  try {
    const editingForm = !dataset.id || dataset.id === datasetForm.value.id
    if (editingForm && !(await saveDataset())) return
    const targetId = editingForm ? datasetForm.value.id : dataset.id
    if (!targetId) return
    const result = await api.runDataset(targetId)
    const found = datasets.value.find((item) => item.id === targetId)
    if (found) columns.value = { ...columns.value, [found.name]: result.columns }
    if (targetId === datasetForm.value.id) trial.value = result
    notice.value = result.truncated ? '只返回前 2000 行' : '字段已读取'
  } catch (err) {
    showError(err, '试运行失败')
  }
}

function fillDataset(dataset: Dataset) {
  datasetForm.value = {
    id: dataset.id,
    name: dataset.name,
    datasourceId: dataset.datasourceId,
    sql: dataset.sql,
    kind: dataset.kind || 'sql',
  }
  trial.value = null
}

function showCurrentReport() {
  const dataset = datasets.value[0]
  if (dataset) fillDataset(dataset)
  else resetDataset()
  const params = template.value?.params || []
  if (params[0]) chooseParam(params[0])
  else resetParam()
  const charts = template.value?.charts || []
  if (charts[0]) {
    editingChart.value = 0
    chartForm.value = { ...charts[0] }
    error.value = ''
  } else resetChart()
}

async function chooseDataset(dataset: Dataset) {
  fillDataset(dataset)
  if (!columns.value[dataset.name]) await runDataset(dataset)
}

async function removeDataset(datasetId: number) {
  if (!window.confirm('从当前报表移出这个数据集？如果没有其他报表使用，数据集也会删除。')) return
  try {
    await api.detachDataset(id.value, datasetId)
    await loadCatalog()
    if (datasetForm.value.id === datasetId) {
      const next = datasets.value[0]
      if (next) fillDataset(next)
      else resetDataset()
    }
  } catch (err) {
    showError(err, '移出失败')
  }
}

function resetParam() {
  editingParam.value = null
  paramForm.value = { name: '', label: '', type: 'text', defaultValue: '', options: '' }
}

function chooseParam(param: ReportParam) {
  editingParam.value = param.name
  paramForm.value = {
    name: param.name,
    label: param.label,
    type: param.type,
    defaultValue: param.defaultValue || '',
    options: param.options || '',
  }
  error.value = ''
}

function saveParam() {
  if (!template.value) return
  const name = paramForm.value.name.trim()
  if (!/^[A-Za-z_][A-Za-z0-9_]{0,31}$/.test(name)) {
    showError(new Error('参数名需以字母或下划线开头'), '参数无效')
    return
  }
  const params = [...(template.value.params || [])]
  const current = editingParam.value == null ? -1 : params.findIndex((item) => item.name === editingParam.value)
  if (params.some((item, index) => item.name === name && index !== current)) {
    showError(new Error('参数名已存在'), '参数无效')
    return
  }
  const next = {
    name,
    label: paramForm.value.label.trim() || name,
    type: paramForm.value.type,
    defaultValue: paramForm.value.defaultValue?.trim() || '',
    options: paramForm.value.options?.trim() || '',
  }
  if (current >= 0) {
    params[current] = next
    editingParam.value = name
    notice.value = '参数已更新，记得保存报表'
  } else {
    if (params.length >= 20) {
      showError(new Error('查询参数最多 20 个'), '参数无效')
      return
    }
    params.push(next)
    resetParam()
    notice.value = '参数已加入模板，记得保存报表'
  }
  template.value = { ...template.value, params }
  error.value = ''
}

function removeParam(name: string) {
  if (!template.value) return
  template.value = { ...template.value, params: (template.value.params || []).filter((item) => item.name !== name) }
  if (editingParam.value === name) resetParam()
}

async function loadChartFields(keepFields = false) {
  const dataset = datasets.value.find((item) => item.name === chartForm.value.dataset)
  if (!dataset) {
    showError(new Error('请先选择已保存的数据集'), '没有数据集')
    return
  }
  if (!keepFields) {
    chartForm.value.categoryField = ''
    chartForm.value.valueField = ''
  }
  await runDataset(dataset)
}

function resetChart() {
  editingChart.value = null
  chartForm.value = { title: '', type: 'bar', dataset: '', categoryField: '', valueField: '' }
}

async function chooseChart(chart: ReportChart, index: number) {
  editingChart.value = index
  chartForm.value = { ...chart }
  error.value = ''
  if (chart.dataset) await loadChartFields(true)
}

function saveChart() {
  if (!template.value) return
  const chart = {
    title: chartForm.value.title.trim() || chartForm.value.dataset,
    type: chartForm.value.type,
    dataset: chartForm.value.dataset.trim(),
    categoryField: chartForm.value.categoryField.trim(),
    valueField: chartForm.value.valueField.trim(),
  }
  if (!/^[A-Za-z_][A-Za-z0-9_]{0,63}$/.test(chart.dataset) || !chart.categoryField || !chart.valueField) {
    showError(new Error('请选择数据集、分类字段和数值字段'), '图表无效')
    return
  }
  const charts = [...(template.value.charts || [])]
  const current = editingChart.value
  if (current != null && current >= 0 && current < charts.length) {
    charts[current] = chart
    notice.value = '图表已更新，记得保存报表'
  } else {
    if (charts.length >= 8) {
      showError(new Error('图表最多 8 个'), '图表无效')
      return
    }
    charts.push(chart)
    resetChart()
    notice.value = '图表已加入模板，记得保存报表'
  }
  template.value = { ...template.value, charts }
  error.value = ''
}

function removeChart(index: number) {
  if (!template.value) return
  template.value = { ...template.value, charts: (template.value.charts || []).filter((_, item) => item !== index) }
  if (editingChart.value === index) resetChart()
  else if (editingChart.value != null && editingChart.value > index) editingChart.value -= 1
}

function setGroupField(field: string) {
  if (!template.value) return
  const trimmed = field.trim()
  if (!trimmed) {
    const next = { ...template.value }
    delete next.group
    template.value = next
    return
  }
  if (!/^[A-Za-z_][A-Za-z0-9_]{0,63}$/.test(trimmed)) {
    showError(new Error('分组字段需以字母或下划线开头'), '分组无效')
    return
  }
  template.value = {
    ...template.value,
    group: {
      field: trimmed,
      fields: template.value.group?.fields?.length ? [trimmed, ...template.value.group.fields.slice(1)] : [trimmed],
      subtotal: template.value.group?.subtotal !== false,
      total: template.value.group?.total !== false,
      subtotalLabel: '小计',
      totalLabel: '合计',
    },
  }
  error.value = ''
}

function setGroupChild(field: string) {
  if (!template.value?.group?.field) return
  const trimmed = field.trim()
  if (trimmed && !/^[A-Za-z_][A-Za-z0-9_]{0,63}$/.test(trimmed)) {
    showError(new Error('下级分组字段无效'), '分组无效')
    return
  }
  const fields = trimmed ? [template.value.group.field, trimmed] : [template.value.group.field]
  template.value = { ...template.value, group: { ...template.value.group, fields } }
  error.value = ''
}

function setGroupFlag(flag: 'subtotal' | 'total', enabled: boolean) {
  if (!template.value?.group?.field) return
  template.value = { ...template.value, group: { ...template.value.group, [flag]: enabled } }
}

function chartTypeLabel(type: string) {
  if (type === 'line') return '折线图'
  if (type === 'pie') return '饼图'
  return '柱状图'
}

function onDragStart(dataset: string, field: string, event: DragEvent) {
  event.dataTransfer?.setData('application/json', JSON.stringify({ dataset, field }))
  event.dataTransfer?.setData('text/plain', `${dataset}.${field}`)
}

function onKey(event: KeyboardEvent) {
  const tag = (event.target as HTMLElement).tagName
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
    event.preventDefault()
    void save()
    return
  }
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'c' && focusCell.value?.style) {
    formatClipboard.value = { ...focusCell.value.style }
    notice.value = '已复制单元格格式'
    return
  }
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'v' && formatClipboard.value && template.value) {
    event.preventDefault()
    template.value = patchStyle(template.value, selection.value, formatClipboard.value)
    notice.value = '已粘贴单元格格式'
    return
  }
  if (event.key === 'Delete' && template.value) {
    template.value = clearContent(template.value, selection.value)
  }
}

function setFreeze(kind: 'freezeRows' | 'freezeCols', value: number) {
  if (!template.value) return
  template.value = { ...template.value, [kind]: Math.max(0, Math.min(8, Math.round(value) || 0)) }
}

function setKind(kind: Cell['kind']) {
  if (!template.value) return
  template.value = setCellFields(template.value, anchor.value.r, anchor.value.c, { kind: !kind || kind === 'text' ? undefined : kind })
}

function setDict(name: string) {
  if (!template.value) return
  template.value = setCellFields(template.value, anchor.value.r, anchor.value.c, { dict: name || undefined })
}

function addRule() {
  if (!template.value || !ruleForm.value.value.trim()) return
  const current = template.value.cells[cellKey(anchor.value.r, anchor.value.c)]
  const rules = [...(current?.rules || []), { ...ruleForm.value, value: ruleForm.value.value.trim() }].slice(0, 4)
  template.value = setCellFields(template.value, anchor.value.r, anchor.value.c, { rules })
}

function addDict() {
  if (!template.value) return
  const name = dictForm.value.name.trim()
  if (!/^[A-Za-z_][A-Za-z0-9_]{0,31}$/.test(name)) {
    showError(new Error('字典名需以字母或下划线开头'), '字典无效')
    return
  }
  const items = dictForm.value.lines.split('\n').map((line) => {
    const [value, label] = line.split('=')
    return { value: (value || '').trim(), label: (label || value || '').trim() }
  }).filter((item) => item.value)
  if (!items.length) {
    showError(new Error('每行写成 原值=显示值'), '字典无效')
    return
  }
  const dicts = (template.value.dicts || []).filter((dict) => dict.name !== name)
  dicts.push({ name, items })
  template.value = { ...template.value, dicts }
  dictForm.value = { name: '', lines: '' }
  notice.value = '字典已加入模板，记得保存报表'
}

function applyPivot() {
  if (!template.value) return
  const pivot = { ...pivotForm.value, row: anchor.value.r, col: anchor.value.c }
  if (!pivot.dataset || !pivot.rowField || !pivot.colField || !pivot.valueField) {
    showError(new Error('交叉表需要数据集和三个字段'), '交叉表无效')
    return
  }
  const rowFields = [pivot.rowField.trim()]
  const colFields = [pivot.colField.trim()]
  if (pivotChild.value.row.trim()) rowFields.push(pivotChild.value.row.trim())
  if (pivotChild.value.col.trim()) colFields.push(pivotChild.value.col.trim())
  template.value = { ...template.value, pivot: { ...pivot, rowFields, colFields } }
  notice.value = '交叉表已放在当前单元格，记得保存报表'
}

function clearPivot() {
  if (!template.value) return
  const next = { ...template.value }
  delete next.pivot
  template.value = next
}

function applyLink() {
  if (!template.value) return
  const link = { ...linkForm.value }
  if (!link.masterDataset || !link.masterField || !link.detailDataset || !link.detailField) {
    showError(new Error('主从需要主表、明细和各自的关联字段'), '主从无效')
    return
  }
  template.value = { ...template.value, link }
  notice.value = '主从表已设置。主表行的下一行放明细，并都使用向下扩展。'
}

function clearLink() {
  if (!template.value) return
  const next = { ...template.value }
  delete next.link
  template.value = next
}

async function showTables() {
  if (!sourceForm.value.id) {
    showError(new Error('先保存数据源'), '没有数据源')
    return
  }
  try {
    tables.value = await api.listTables(sourceForm.value.id)
    tableColumns.value = []
    notice.value = `读取到 ${tables.value.length} 张表`
  } catch (err) {
    showError(err, '读取表清单失败')
  }
}

async function showTableColumns(table: string) {
  if (!sourceForm.value.id) return
  try {
    tableColumns.value = await api.listColumns(sourceForm.value.id, table)
    if (!datasetForm.value.id) {
      datasetForm.value.sql = `SELECT * FROM ${table}`
      datasetForm.value.kind = 'sql'
      datasetForm.value.datasourceId = sourceForm.value.id
    }
    notice.value = `${table} 有 ${tableColumns.value.length} 个字段`
  } catch (err) {
    showError(err, '读取字段失败')
  }
}

function openBoard() {
  if (lockedBoard.value) window.location.href = lockedBoard.value
}

function paramTypeLabel(type: string) {
  if (type === 'number') return '数字'
  if (type === 'date') return '日期'
  if (type === 'select') return '下拉'
  if (type === 'range') return '范围'
  return '文本'
}

onMounted(async () => {
  window.addEventListener('keydown', onKey)
  try {
    const report = await api.getReport(id.value)
    await applyLoaded(report, true)
    if (!isBoardMode.value) {
      await loadCatalog()
      showCurrentReport()
    }
  } catch (err) {
    showError(err, '加载报表失败')
  }
})

onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <div class="page">
    <header class="topbar">
      <a href="#" @click.prevent="router.push('/reports')">{{ isBoardMode ? '返回列表' : '报表设计' }}</a>
      <input v-model="name" placeholder="报表名称" aria-label="报表名称" />
      <select v-model="reportKind" aria-label="类型">
        <option value="sheet">普通报表</option>
        <option value="board">可视化看板</option>
      </select>
      <input v-if="reportKind === 'board'" v-model="entryPath" placeholder="看板地址，例如 /yunying-visual.html?id={id}" aria-label="看板地址" />
      <span class="spacer"></span>
      <template v-if="isBoardMode">
        <button type="button" @click="savePresentation">保存</button>
        <button class="primary" type="button" :disabled="!lockedBoard" @click="openBoard">打开看板</button>
      </template>
      <template v-else>
        <button @click="save">保存</button>
        <button class="primary" @click="preview">预览</button>
      </template>
    </header>
    <p v-if="error" class="banner">{{ error }}</p>
    <p v-else-if="notice" class="banner ok">{{ notice }}</p>
    <div v-if="isBoardMode || template" class="designer-body" :class="{ 'catalog-only': isBoardMode }">
      <aside class="side">
        <div class="tabs">
          <button :class="{ active: tab === 'dataset' }" @click="tab = 'dataset'">数据集</button>
          <button :class="{ active: tab === 'source' }" @click="tab = 'source'">数据源</button>
          <button v-if="!isBoardMode" :class="{ active: tab === 'param' }" @click="tab = 'param'">参数</button>
          <button v-if="!isBoardMode" :class="{ active: tab === 'chart' }" @click="tab = 'chart'">图表</button>
        </div>
        <form v-if="tab === 'source'" class="form" @submit.prevent="saveSource">
          <label>名称<input v-model="sourceForm.name" /></label>
          <label>JDBC 地址<input v-model="sourceForm.jdbcUrl" placeholder="jdbc:mysql://127.0.0.1:3306/jimureport?useSSL=false&characterEncoding=UTF-8&serverTimezone=Asia/Shanghai" /></label>
          <label>用户名<input v-model="sourceForm.username" /></label>
          <label>密码<input v-model="sourceForm.password" type="password" placeholder="留空则保持原密码" /></label>
          <label>驱动<input v-model="sourceForm.driverClass" /></label>
          <div class="inline">
            <button class="primary">保存</button>
            <button type="button" @click="testSource(sourceForm.id || undefined)">测试连接</button>
            <button type="button" @click="showTables">表清单</button>
            <button type="button" @click="resetSource">新建</button>
          </div>
          <div v-if="tables.length" class="chips">
            <button v-for="table in tables" :key="table" type="button" class="chip" @click="showTableColumns(table)">{{ table }}</button>
          </div>
          <p v-if="tableColumns.length" class="help">{{ tableColumns.join(', ') }}。新建数据集时，点表名会把 SELECT * FROM 表名 填进 SQL。</p>
          <div class="card-list">
            <div v-for="source in datasources" :key="source.id" class="card" :class="{ selected: source.id === sourceForm.id }" @click="editSource(source)">
              <b>{{ source.name }}</b>
              <span class="muted">{{ source.username }}</span>
              <div class="inline">
                <button type="button" @click.stop="testSource(source.id)">测试</button>
                <button type="button" class="danger" @click.stop="removeSource(source.id)">删除</button>
              </div>
            </div>
          </div>
        </form>
        <form v-else-if="tab === 'dataset'" class="form" @submit.prevent="saveDataset">
          <p class="help">打开报表时会带出这张报表的数据集、参数和图表。新建的数据集保存在当前报表下。SQL 用 :参数名。读取字段会先保存当前语句。</p>
          <label>名称<input v-model="datasetForm.name" placeholder="staff" /></label>
          <label>类型
            <select v-model="datasetForm.kind">
              <option value="sql">SQL</option>
              <option value="api">接口</option>
              <option value="csv">CSV</option>
              <option value="bean">JavaBean</option>
            </select>
          </label>
          <label v-if="datasetForm.kind === 'sql'">数据源
            <select v-model.number="datasetForm.datasourceId">
              <option :value="0" disabled>请选择</option>
              <option v-for="source in datasources" :key="source.id" :value="source.id">{{ source.name }}</option>
            </select>
          </label>
          <label>{{ datasetForm.kind === 'sql' ? 'SQL' : datasetForm.kind === 'api' ? '接口地址' : datasetForm.kind === 'csv' ? 'CSV 内容' : 'Bean 名称' }}
            <textarea v-model="datasetForm.sql" />
          </label>
          <div class="inline">
            <button class="primary">保存</button>
            <button type="button" @click="runDataset()">读取字段</button>
            <button type="button" @click="resetDataset">新建</button>
          </div>
          <div v-if="columns[datasetForm.name]?.length" class="chips">
            <span v-for="field in columns[datasetForm.name]" :key="field" class="chip" draggable="true" @dragstart="onDragStart(datasetForm.name, field, $event)">{{ field }}</span>
          </div>
          <div v-if="trial" class="trial">
            <table class="table">
              <thead>
                <tr><th v-for="column in trial.columns" :key="column">{{ column }}</th></tr>
              </thead>
              <tbody>
                <tr v-for="(row, index) in trial.rows.slice(0, 8)" :key="index">
                  <td v-for="column in trial.columns" :key="column">{{ row[column] ?? '' }}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <div class="card-list">
            <div v-for="dataset in datasets" :key="dataset.id" class="card" :class="{ selected: dataset.id === datasetForm.id }" @click="chooseDataset(dataset)">
              <b>{{ dataset.name }}</b>
              <span class="muted">{{ dataset.kind && dataset.kind !== 'sql' ? dataset.kind : dataset.datasourceName }}</span>
              <div class="chips">
                <span v-for="field in columns[dataset.name] || []" :key="field" class="chip" draggable="true" @dragstart.stop="onDragStart(dataset.name, field, $event)">{{ field }}</span>
              </div>
              <button type="button" class="danger" @click.stop="removeDataset(dataset.id)">移出</button>
            </div>
          </div>
        </form>
        <form v-else-if="tab === 'param'" class="form" @submit.prevent="saveParam">
          <p class="help">参数名对应 SQL 里的 :参数名。点下面的卡片可以修改。预览时留空会使用默认值；默认值也留空则按 NULL 查询。改完要点上方的保存。</p>
          <label>参数名<input v-model="paramForm.name" placeholder="minAge" /></label>
          <label>显示名<input v-model="paramForm.label" placeholder="最小年龄" /></label>
          <label>类型
            <select v-model="paramForm.type">
              <option value="text">文本</option>
              <option value="number">数字</option>
              <option value="date">日期</option>
              <option value="select">下拉</option>
              <option value="range">范围</option>
            </select>
          </label>
          <label v-if="paramForm.type === 'select'">选项<textarea v-model="paramForm.options" placeholder="一行一个，或用逗号分隔" /></label>
          <label>默认值<input v-model="paramForm.defaultValue" :placeholder="paramForm.type === 'range' ? '起,止' : ''" /></label>
          <div class="inline">
            <button class="primary">{{ editingParam ? '保存修改' : '添加参数' }}</button>
            <button type="button" @click="resetParam">新建</button>
          </div>
          <div class="card-list">
            <div v-for="param in template.params || []" :key="param.name" class="card" :class="{ selected: editingParam === param.name }" @click="chooseParam(param)">
              <b>:{{ param.name }}</b>
              <span class="muted">{{ param.label }} · {{ paramTypeLabel(param.type) }}<template v-if="param.defaultValue"> · 默认 {{ param.defaultValue }}</template></span>
              <button type="button" class="danger" @click.stop="removeParam(param.name)">删除</button>
            </div>
          </div>
        </form>
        <form v-else class="form" @submit.prevent="saveChart">
          <p class="help">图表使用数据集的查询结果。点下面的卡片可以修改。分类字段做横轴或扇区，数值字段做高度或占比。柱状图、折线图最多 50 项，饼图最多 30 项。</p>
          <label>标题<input v-model="chartForm.title" placeholder="工资分布" /></label>
          <label>类型
            <select v-model="chartForm.type">
              <option value="bar">柱状图</option>
              <option value="line">折线图</option>
              <option value="pie">饼图</option>
            </select>
          </label>
          <label>数据集
            <select v-model="chartForm.dataset" @change="loadChartFields(false)">
              <option value="" disabled>请选择</option>
              <option v-for="dataset in datasets" :key="dataset.id" :value="dataset.name">{{ dataset.name }}</option>
            </select>
          </label>
          <label>分类字段
            <select v-if="(columns[chartForm.dataset] || []).length" v-model="chartForm.categoryField">
              <option value="" disabled>请选择</option>
              <option v-for="field in columns[chartForm.dataset]" :key="field" :value="field">{{ field }}</option>
            </select>
            <input v-else v-model="chartForm.categoryField" placeholder="name" />
          </label>
          <label>数值字段
            <select v-if="(columns[chartForm.dataset] || []).length" v-model="chartForm.valueField">
              <option value="" disabled>请选择</option>
              <option v-for="field in columns[chartForm.dataset]" :key="field" :value="field">{{ field }}</option>
            </select>
            <input v-else v-model="chartForm.valueField" placeholder="salary_money" />
          </label>
          <div class="inline">
            <button class="primary">{{ editingChart != null ? '保存修改' : '添加图表' }}</button>
            <button type="button" @click="loadChartFields(false)">读取字段</button>
            <button type="button" @click="resetChart">新建</button>
          </div>
          <div class="card-list">
            <div v-for="(chart, index) in template.charts || []" :key="`${chart.title}-${index}`" class="card" :class="{ selected: editingChart === index }" @click="chooseChart(chart, index)">
              <b>{{ chart.title }}</b>
              <span class="muted">{{ chartTypeLabel(chart.type) }} · {{ chart.dataset }}.{{ chart.categoryField }} / {{ chart.valueField }}</span>
              <button type="button" class="danger" @click.stop="removeChart(index)">删除</button>
            </div>
          </div>
        </form>
      </aside>
      <section v-if="!isBoardMode && template" class="stage">
        <div class="toolbar">
          <div class="tool-group">
            <button @click="changeTemplate((current) => mergeSelection(current, selection))">合并</button>
            <button @click="changeTemplate((current) => unmergeSelection(current, selection))">取消合并</button>
          </div>
          <div class="tool-group">
            <button @click="changeTemplate((current) => insertRow(current, selection.r1)); clampSelection()">上方插入行</button>
            <button @click="changeTemplate((current) => insertRow(current, selection.r2 + 1)); clampSelection()">下方插入行</button>
            <button @click="changeTemplate((current) => insertCol(current, selection.c1)); clampSelection()">左侧插入列</button>
            <button @click="changeTemplate((current) => insertCol(current, selection.c2 + 1)); clampSelection()">右侧插入列</button>
            <button @click="changeTemplate((current) => deleteRows(current, selection.r1, selection.r2)); clampSelection()">删除行</button>
            <button @click="changeTemplate((current) => deleteCols(current, selection.c1, selection.c2)); clampSelection()">删除列</button>
          </div>
          <div class="tool-group">
            <button :class="{ active: focusCell?.style?.bold }" @click="toggleBold">加粗</button>
            <button :class="{ active: focusCell?.style?.border }" @click="toggleBorder">边框</button>
            <button :class="{ active: (focusCell?.style?.align ?? 'left') === 'left' }" @click="stylePatch({ align: 'left' })">左</button>
            <button :class="{ active: focusCell?.style?.align === 'center' }" @click="stylePatch({ align: 'center' })">中</button>
            <button :class="{ active: focusCell?.style?.align === 'right' }" @click="stylePatch({ align: 'right' })">右</button>
            <button :class="{ active: (focusCell?.style?.valign ?? 'middle') === 'top' }" @click="stylePatch({ valign: 'top' })">顶</button>
            <button :class="{ active: (focusCell?.style?.valign ?? 'middle') === 'middle' }" @click="stylePatch({ valign: 'middle' })">垂直居中</button>
            <button :class="{ active: focusCell?.style?.valign === 'bottom' }" @click="stylePatch({ valign: 'bottom' })">底</button>
            <button :class="{ active: focusCell?.style?.wrap }" @click="stylePatch({ wrap: !focusCell?.style?.wrap })">换行</button>
          </div>
          <div class="tool-group">
            <label class="mini">冻结行<input type="number" min="0" max="8" :value="template.freezeRows || 0" @change="setFreeze('freezeRows', Number(($event.target as HTMLInputElement).value))" /></label>
            <label class="mini">冻结列<input type="number" min="0" max="8" :value="template.freezeCols || 0" @change="setFreeze('freezeCols', Number(($event.target as HTMLInputElement).value))" /></label>
          </div>
        </div>
        <GridView
          :template="template"
          :selection="selection"
          :editing="editing"
          @select-start="selectStart"
          @select-extend="selectExtend"
          @edit="onEdit"
          @edit-input="onEditInput"
          @commit-edit="commitEdit"
          @cancel-edit="editing = null"
          @drop-field="dropField"
          @resize-col="resizeColumn($event.c, $event.width)"
        />
      </section>
      <aside v-if="!isBoardMode && template" class="props">
        <details open>
          <summary>单元格</summary>
        <div class="form">
          <label>文本
            <input :value="focusCell?.binding ? '' : focusCell?.text ?? ''" @change="updateFocusText(($event.target as HTMLInputElement).value)" />
          </label>
          <label>字号
            <select :value="focusCell?.style?.fontSize ?? 12" @change="stylePatch({ fontSize: Number(($event.target as HTMLSelectElement).value) })">
              <option v-for="size in [12, 14, 16, 18, 20, 24]" :key="size" :value="size">{{ size }}</option>
            </select>
          </label>
          <label>字体色
            <span class="color-row"><input type="color" :value="focusCell?.style?.color || '#111827'" @input="stylePatch({ color: ($event.target as HTMLInputElement).value })" /></span>
          </label>
          <label>背景色
            <span class="color-row">
              <input type="color" :value="focusCell?.style?.background || '#ffffff'" @input="stylePatch({ background: ($event.target as HTMLInputElement).value })" />
              <button type="button" @click="stylePatch({ background: '' })">无</button>
            </span>
          </label>
          <label>行高
            <input type="number" min="20" max="200" :value="template.rowHeights[anchor.r]" @change="updateRowHeight(Number(($event.target as HTMLInputElement).value))" />
          </label>
          <label>小数位
            <input type="number" min="0" max="6" :value="focusCell?.style?.decimals ?? ''" @change="stylePatch({ decimals: ($event.target as HTMLInputElement).value === '' ? undefined : Number(($event.target as HTMLInputElement).value) })" />
          </label>
          <label>背景图
            <input :value="focusCell?.style?.image ?? ''" placeholder="https:// 或 data:image" @change="stylePatch({ image: ($event.target as HTMLInputElement).value })" />
          </label>
          <label>内容
            <select :value="focusCell?.kind || 'text'" @change="setKind(($event.target as HTMLSelectElement).value as Cell['kind'])">
              <option value="text">文本</option>
              <option value="image">图片</option>
              <option value="qrcode">二维码</option>
              <option value="barcode">条码</option>
              <option value="chart">单元格图表</option>
            </select>
          </label>
          <label>字典
            <select :value="focusCell?.dict || ''" @change="setDict(($event.target as HTMLSelectElement).value)">
              <option value="">无</option>
              <option v-for="dict in template.dicts || []" :key="dict.name" :value="dict.name">{{ dict.name }}</option>
            </select>
          </label>
        </div>
        </details>
        <details open>
          <summary>数据绑定</summary>
        <div class="form">
          <label>数据集
            <select :value="focusCell?.binding?.dataset ?? ''" @change="updateBinding({ dataset: ($event.target as HTMLSelectElement).value })">
              <option value="">无</option>
              <option v-for="dataset in datasets" :key="dataset.id" :value="dataset.name">{{ dataset.name }}</option>
            </select>
          </label>
          <label>字段
            <input :value="focusCell?.binding?.field ?? ''" list="field-options" @change="updateBinding({ field: ($event.target as HTMLInputElement).value })" />
            <datalist id="field-options">
              <option v-for="field in fieldOptions" :key="field" :value="field" />
            </datalist>
            <datalist id="dataset-options">
              <option v-for="dataset in datasets" :key="dataset.id" :value="dataset.name" />
            </datalist>
          </label>
          <label>扩展
            <select :value="focusCell?.binding?.expand ?? 'down'" @change="updateBinding({ expand: ($event.target as HTMLSelectElement).value as Binding['expand'] })">
              <option value="down">向下扩展</option>
              <option value="right">向右扩展</option>
              <option value="value">取首行</option>
            </select>
          </label>
          <button type="button" @click="changeTemplate((current) => setBinding(current, anchor.r, anchor.c, null))">清除绑定</button>
          <p class="help" v-if="activeDataset">拖拽左侧字段到单元格，明细字段使用向下扩展，表头汇总字段使用取首行。</p>
        </div>
        </details>
        <details open>
          <summary>分组</summary>
        <div class="form">
          <label>分组字段
            <input :value="template.group?.field ?? ''" list="field-options" placeholder="dept" @change="setGroupField(($event.target as HTMLInputElement).value)" />
          </label>
          <label>下级字段
            <input :value="template.group?.fields?.[1] ?? ''" list="field-options" placeholder="city" @change="setGroupChild(($event.target as HTMLInputElement).value)" />
          </label>
          <div class="inline">
            <label class="check"><input type="checkbox" :checked="template.group?.subtotal !== false" :disabled="!template.group?.field" @change="setGroupFlag('subtotal', ($event.target as HTMLInputElement).checked)" /> 小计</label>
            <label class="check"><input type="checkbox" :checked="template.group?.total !== false" :disabled="!template.group?.field" @change="setGroupFlag('total', ($event.target as HTMLInputElement).checked)" /> 合计</label>
          </div>
          <details>
            <summary>可用公式</summary>
            <p class="help">=ROW()、=SUM()、=AVG()、=MAX()、=MIN()、=COUNT()、=UPPER()、=LOWER()、=TRIM()、=LEN()、=LEFT(staff.name,2)、=RIGHT()、=YEAR()、=MONTH()、=DAY()、=ROUND(staff.salary_money,2)、=IF(staff.age>=18,成年,未成年)。数值列在小计和合计里自动相加。</p>
          </details>
        </div>
        </details>
        <details>
          <summary>条件</summary>
        <div class="form">
          <label>比较
            <select v-model="ruleForm.op">
              <option value="gt">大于</option>
              <option value="gte">大于等于</option>
              <option value="lt">小于</option>
              <option value="lte">小于等于</option>
              <option value="eq">等于</option>
              <option value="ne">不等于</option>
              <option value="contains">包含</option>
            </select>
          </label>
          <label>值<input v-model="ruleForm.value" /></label>
          <button type="button" @click="addRule">添加条件样式</button>
          <p class="help">{{ (focusCell?.rules || []).map((rule) => `${rule.op} ${rule.value}`).join('，') || '当前单元格还没有条件样式' }}</p>
        </div>
        </details>
        <details>
          <summary>字典</summary>
        <div class="form">
          <label>名称<input v-model="dictForm.name" placeholder="gender" /></label>
          <label>项目<textarea v-model="dictForm.lines" placeholder="1=男&#10;2=女" /></label>
          <button type="button" @click="addDict">添加字典</button>
        </div>
        </details>
        <details>
          <summary>交叉表</summary>
        <div class="form">
          <label>数据集<input v-model="pivotForm.dataset" list="dataset-options" /></label>
          <label>行分组<input v-model="pivotForm.rowField" list="field-options" /></label>
          <label>行下级<input v-model="pivotChild.row" list="field-options" placeholder="可选" /></label>
          <label>列分组<input v-model="pivotForm.colField" list="field-options" /></label>
          <label>列下级<input v-model="pivotChild.col" list="field-options" placeholder="可选" /></label>
          <label>数值字段<input v-model="pivotForm.valueField" list="field-options" /></label>
          <div class="inline">
            <button type="button" @click="applyPivot">放到当前格</button>
            <button type="button" @click="clearPivot">清除</button>
          </div>
          <p v-if="template.pivot" class="help">{{ template.pivot.dataset }}：{{ (template.pivot.rowFields?.length ? template.pivot.rowFields : [template.pivot.rowField]).join(' / ') }} × {{ (template.pivot.colFields?.length ? template.pivot.colFields : [template.pivot.colField]).join(' / ') }}</p>
        </div>
        </details>
        <details>
          <summary>主从</summary>
        <div class="form">
          <label>主数据集<input v-model="linkForm.masterDataset" /></label>
          <label>主字段<input v-model="linkForm.masterField" /></label>
          <label>明细数据集<input v-model="linkForm.detailDataset" /></label>
          <label>明细字段<input v-model="linkForm.detailField" /></label>
          <div class="inline">
            <button type="button" @click="applyLink">设置</button>
            <button type="button" @click="clearLink">清除</button>
          </div>
          <p class="help">主表行紧挨着下一行明细，两行都用向下扩展。Ctrl+C / Ctrl+V 复制和粘贴单元格格式。</p>
        </div>
        </details>
      </aside>
    </div>
  </div>
</template>
