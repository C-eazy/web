<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { api } from '../api'
import { boardEntry, boardHref, isBoard } from '../reportKind'
import type { Category, ReportSummary } from '../types'

const pageSize = 10
const router = useRouter()
const reports = ref<ReportSummary[]>([])
const categories = ref<Category[]>([])
const categoryFilter = ref('all')
const rootOpen = ref(true)
const menu = ref<{ x: number; y: number; id: number | null; mode: 'actions' | 'name'; draft: string; action: 'add' | 'edit' } | null>(null)
const selected = ref<number[]>([])
const moveDialog = ref<HTMLDialogElement | null>(null)
const createDialog = ref<HTMLDialogElement | null>(null)
const createForm = ref({ name: '', kind: 'sheet', entryPath: '' })
const createError = ref('')
const moveTarget = ref('')
const moveError = ref('')
const moving = ref(false)
const expanded = ref<Record<number, boolean>>({})
const recycle = ref(false)
const error = ref('')
const loading = ref(false)
const page = ref(1)

const visible = computed(() => reports.value.filter((report) => {
  if (categoryFilter.value === 'all') return true
  if (categoryFilter.value === 'none') return !report.categoryId
  return String(report.categoryId) === categoryFilter.value
}))

const pageCount = computed(() => Math.max(1, Math.ceil(visible.value.length / pageSize)))
const pageRows = computed(() => {
  const start = (page.value - 1) * pageSize
  return visible.value.slice(start, start + pageSize)
})
const pageAllChecked = computed(() => pageRows.value.length > 0 && pageRows.value.every((report) => selected.value.includes(report.id)))

const folderRows = computed(() => {
  const byParent = new Map<number | null, Category[]>()
  for (const category of categories.value) {
    const key = category.parentId ?? null
    const list = byParent.get(key) ?? []
    list.push(category)
    byParent.set(key, list)
  }
  const rows: Array<Category & { depth: number; hasChildren: boolean }> = []
  const walk = (parentId: number | null, depth: number) => {
    for (const category of byParent.get(parentId) ?? []) {
      const children = byParent.get(category.id) ?? []
      rows.push({ ...category, depth, hasChildren: children.length > 0 })
      if (children.length && expanded.value[category.id] !== false) walk(category.id, depth + 1)
    }
  }
  walk(null, 0)
  return rows
})

const selectedFolder = computed(() => {
  if (categoryFilter.value === 'all' || categoryFilter.value === 'none') return null
  return categories.value.find((category) => String(category.id) === categoryFilter.value) ?? null
})

function categoryLabel(id?: number | null) {
  return categories.value.find((item) => item.id === id)?.name || '未分类'
}

function reportIsBoard(report: ReportSummary) {
  return categoryLabel(report.categoryId) === '主计划报表' || isBoard(report)
}

function clampPage() {
  if (page.value > pageCount.value) page.value = pageCount.value
  if (page.value < 1) page.value = 1
}

async function load() {
  error.value = ''
  categories.value = await api.listCategories()
  reports.value = recycle.value ? await api.listRecycle() : await api.listReports()
  selected.value = []
  clampPage()
}

function openReportBoard(report: ReportSummary) {
  const href = boardHref(report)
  if (href) window.location.href = href
}

function openCreate() {
  const folderIsBoard = selectedFolder.value?.name === '主计划报表'
  createForm.value = { name: '', kind: folderIsBoard ? 'board' : 'sheet', entryPath: '' }
  createError.value = ''
  createDialog.value?.showModal()
}

function closeCreate() {
  if (loading.value) return
  createDialog.value?.close()
}

function onCreateBackdrop(event: MouseEvent) {
  if (event.target === createDialog.value) closeCreate()
}

async function create() {
  const kind = createForm.value.kind === 'board' ? 'board' : 'sheet'
  const entryPath = kind === 'board' ? createForm.value.entryPath.trim() : ''
  if (entryPath && !entryPath.startsWith('/')) {
    createError.value = '看板地址需要以 / 开头'
    return
  }
  loading.value = true
  createError.value = ''
  error.value = ''
  try {
    const categoryId = selectedFolder.value?.id ?? null
    const report = await api.createReport(createForm.value.name.trim() || '未命名报表', '', categoryId, kind, entryPath || null)
    createDialog.value?.close()
    await router.push(`/designer/${report.id}`)
  } catch (err) {
    createError.value = err instanceof Error ? err.message : '创建失败'
  } finally {
    loading.value = false
  }
}

async function duplicate(id: number) {
  error.value = ''
  try {
    const detail = await api.getReport(id)
    const copyName = `${detail.name} 副本`.slice(0, 128)
    const created = await api.createReport(
      copyName,
      detail.description ?? '',
      detail.categoryId ?? null,
      reportIsBoard(detail) ? 'board' : 'sheet',
      boardEntry(detail),
    )
    await api.updateReport(created.id, {
      name: copyName,
      description: detail.description,
      template: detail.template,
    })
    await api.copyReportDatasets(created.id, id)
    await load()
  } catch (err) {
    error.value = err instanceof Error ? err.message : '复制失败'
  }
}

async function removeSelected() {
  if (!selected.value.length) return
  if (!window.confirm(`把所选 ${selected.value.length} 张报表移入回收站？`)) return
  error.value = ''
  try {
    for (const id of selected.value) await api.deleteReport(id)
    await load()
  } catch (err) {
    error.value = err instanceof Error ? err.message : '删除失败'
  }
}

async function restore(id: number) {
  error.value = ''
  try {
    await api.restoreReport(id)
    await load()
  } catch (err) {
    error.value = err instanceof Error ? err.message : '还原失败'
  }
}

async function purge(id: number) {
  if (!window.confirm('彻底删除后不能恢复。继续？')) return
  error.value = ''
  try {
    await api.purgeReport(id)
    await load()
  } catch (err) {
    error.value = err instanceof Error ? err.message : '删除失败'
  }
}

function openMenu(event: MouseEvent, id: number | null) {
  selectFolder(id == null ? 'all' : String(id))
  menu.value = {
    x: Math.max(8, Math.min(event.clientX, window.innerWidth - 168)),
    y: Math.max(8, Math.min(event.clientY, window.innerHeight - 132)),
    id,
    mode: 'actions',
    draft: '',
    action: 'add',
  }
}

function closeMenu() {
  menu.value = null
}

function onDocumentClick(event: MouseEvent) {
  const target = event.target as HTMLElement | null
  if (target?.closest('.tree-menu')) return
  closeMenu()
}

function beginAdd() {
  if (!menu.value) return
  menu.value = { ...menu.value, mode: 'name', action: 'add', draft: '' }
}

function beginEdit() {
  if (!menu.value?.id) return
  const current = categories.value.find((category) => category.id === menu.value?.id)
  menu.value = { ...menu.value, mode: 'name', action: 'edit', draft: current?.name ?? '' }
}

async function submitMenu() {
  if (!menu.value) return
  const { id, action, draft } = menu.value
  const name = draft.trim()
  if (!name) return
  error.value = ''
  closeMenu()
  try {
    if (action === 'edit' && id != null) {
      await api.renameCategory(id, name)
    } else {
      await api.createCategory(name, id)
      rootOpen.value = true
      if (id != null) expanded.value = { ...expanded.value, [id]: true }
    }
    await load()
  } catch (err) {
    error.value = err instanceof Error ? err.message : action === 'edit' ? '重命名失败' : '文件夹创建失败'
  }
}

async function removeFromMenu() {
  const id = menu.value?.id
  closeMenu()
  if (id != null) await removeCategory(id)
}

async function removeCategory(id: number) {
  if (!window.confirm('删除文件夹后，里面的报表会变为未分类，子文件夹会上移。继续？')) return
  error.value = ''
  try {
    await api.deleteCategory(id)
    if (categoryFilter.value === String(id)) categoryFilter.value = 'all'
    await load()
  } catch (err) {
    error.value = err instanceof Error ? err.message : '删除文件夹失败'
  }
}

function openMove() {
  if (!selected.value.length || moving.value) return
  closeMenu()
  moveTarget.value = ''
  moveError.value = ''
  moveDialog.value?.showModal()
}

function closeMove() {
  if (moving.value) return
  moveDialog.value?.close()
}

function onMoveCancel(event: Event) {
  if (moving.value) event.preventDefault()
}

function onMoveBackdrop(event: MouseEvent) {
  if (event.target === moveDialog.value) closeMove()
}

async function confirmMove() {
  if (!selected.value.length || moveTarget.value === '' || moving.value) return
  moveError.value = ''
  moving.value = true
  const categoryId = moveTarget.value === 'none' ? null : Number(moveTarget.value)
  try {
    await api.moveReports(selected.value, categoryId)
    categoryFilter.value = categoryId == null ? 'none' : String(categoryId)
    moveTarget.value = ''
    moveDialog.value?.close()
    await load()
  } catch (err) {
    moveError.value = err instanceof Error ? err.message : '移动失败'
  } finally {
    moving.value = false
  }
}

function toggle(id: number, checked: boolean) {
  selected.value = checked ? [...selected.value, id] : selected.value.filter((item) => item !== id)
}

function togglePage(checked: boolean) {
  const ids = pageRows.value.map((report) => report.id)
  selected.value = checked
    ? [...new Set([...selected.value, ...ids])]
    : selected.value.filter((id) => !ids.includes(id))
}

function selectFolder(id: string) {
  categoryFilter.value = id
  page.value = 1
}

function toggleExpand(id: number) {
  expanded.value = { ...expanded.value, [id]: expanded.value[id] === false }
}

function showRecycle(next: boolean) {
  recycle.value = next
  page.value = 1
  load().catch((err: Error) => {
    error.value = err.message
  })
}

onMounted(() => {
  document.addEventListener('click', onDocumentClick)
  load().catch((err: Error) => {
    error.value = err.message
  })
})

onBeforeUnmount(() => document.removeEventListener('click', onDocumentClick))
</script>

<template>
  <div class="page">
    <header class="topbar">
      <span class="brand">报表管理平台</span>
      <span class="spacer"></span>
      <button :class="{ active: !recycle }" @click="showRecycle(false)">报表</button>
      <button :class="{ active: recycle }" @click="showRecycle(true)">回收站</button>
    </header>
    <p v-if="error" class="banner">{{ error }}</p>
    <div class="browser">
      <aside class="folder-tree" @contextmenu.prevent>
        <ul class="tree">
          <li>
            <div class="tree-node" :class="{ active: categoryFilter === 'all' }" @click="selectFolder('all')" @contextmenu.stop.prevent="openMenu($event, null)">
              <button type="button" class="tree-caret" :aria-label="rootOpen ? '收起' : '展开'" @click.stop="rootOpen = !rootOpen">{{ rootOpen ? '▾' : '▸' }}</button>
              <svg class="folder-icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M1.5 3.5A1.5 1.5 0 0 1 3 2h3.2L7.5 3.6H13A1.5 1.5 0 0 1 14.5 5.1v6.8a1.5 1.5 0 0 1-1.5 1.5H3a1.5 1.5 0 0 1-1.5-1.5z" /></svg>
              <span>文件夹</span>
            </div>
            <ul v-show="rootOpen">
              <li v-for="folder in folderRows" :key="folder.id">
                <div class="tree-node" :class="{ active: categoryFilter === String(folder.id) }" :style="{ paddingLeft: `${8 + folder.depth * 16}px` }" @click="selectFolder(String(folder.id))" @contextmenu.stop.prevent="openMenu($event, folder.id)">
                  <button v-if="folder.hasChildren" type="button" class="tree-caret" :aria-label="expanded[folder.id] === false ? '展开' : '收起'" @click.stop="toggleExpand(folder.id)">{{ expanded[folder.id] === false ? '▸' : '▾' }}</button>
                  <span v-else class="tree-caret"></span>
                  <svg class="folder-icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M1.5 3.5A1.5 1.5 0 0 1 3 2h3.2L7.5 3.6H13A1.5 1.5 0 0 1 14.5 5.1v6.8a1.5 1.5 0 0 1-1.5 1.5H3a1.5 1.5 0 0 1-1.5-1.5z" /></svg>
                  <span>{{ folder.name }}</span>
                </div>
              </li>
            </ul>
          </li>
          <li>
            <div class="tree-node" :class="{ active: categoryFilter === 'none' }" @click="selectFolder('none')">
              <span class="tree-caret"></span>
              <svg class="folder-icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M1.5 3.5A1.5 1.5 0 0 1 3 2h3.2L7.5 3.6H13A1.5 1.5 0 0 1 14.5 5.1v6.8a1.5 1.5 0 0 1-1.5 1.5H3a1.5 1.5 0 0 1-1.5-1.5z" /></svg>
              <span>未分类</span>
            </div>
          </li>
        </ul>
        <div v-if="menu" class="tree-menu" :style="{ left: `${menu.x}px`, top: `${menu.y}px` }" @click.stop @contextmenu.prevent>
          <template v-if="menu.mode === 'actions'">
            <button type="button" @click="beginAdd"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 2.5v11M2.5 8h11" /></svg>添加下级</button>
            <button v-if="menu.id != null" type="button" @click="beginEdit"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M11.2 2.4l2.4 2.4L5.6 13H3.2v-2.4z" /></svg>编辑</button>
            <button v-if="menu.id != null" type="button" @click="removeFromMenu"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 4.5h10M6.2 4.5V3.2h3.6v1.3M4.4 4.5l.6 8.3h5.9l.6-8.3" /></svg>删除</button>
          </template>
          <form v-else class="tree-menu-form" @submit.prevent="submitMenu">
            <input v-model="menu.draft" :placeholder="menu.action === 'add' ? '下级文件夹名称' : '文件夹名称'" :aria-label="menu.action === 'add' ? '下级文件夹名称' : '文件夹名称'" />
            <button class="primary">确定</button>
          </form>
        </div>
      </aside>
      <main class="list-wrap">
        <div v-if="!recycle" class="inline">
          <button class="primary" :disabled="loading" @click="openCreate">新建</button>
          <button class="primary" :disabled="!selected.length" @click="openMove">移动</button>
          <button type="button" class="danger" :disabled="!selected.length" @click="removeSelected">删除</button>
        </div>
        <section class="panel">
          <table class="table">
            <thead>
              <tr>
                <th v-if="!recycle"><input type="checkbox" :checked="pageAllChecked" aria-label="选择本页" @change="togglePage(($event.target as HTMLInputElement).checked)" /></th>
                <th>名称</th>
                <th>分类</th>
                <th>类型</th>
                <th>说明</th>
                <th>{{ recycle ? '删除时间' : '更新时间' }}</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              <tr v-if="pageRows.length === 0">
                <td :colspan="recycle ? 6 : 7" class="muted">{{ recycle ? '回收站是空的。' : '还没有报表。' }}</td>
              </tr>
              <tr v-for="report in pageRows" :key="report.id">
                <td v-if="!recycle"><input type="checkbox" :checked="selected.includes(report.id)" :aria-label="`选择${report.name}`" @change="toggle(report.id, ($event.target as HTMLInputElement).checked)" /></td>
                <td>{{ report.name }}</td>
                <td>{{ categoryLabel(report.categoryId) }}</td>
                <td><span class="kind-tag" :class="{ board: reportIsBoard(report) }">{{ reportIsBoard(report) ? '可视化看板' : '普通报表' }}</span></td>
                <td>{{ report.description }}</td>
                <td>{{ recycle ? report.deletedAt : report.updatedAt }}</td>
                <td>
                  <div class="row-actions">
                    <template v-if="recycle">
                      <button @click="restore(report.id)">还原</button>
                      <button class="danger" @click="purge(report.id)">彻底删除</button>
                    </template>
                    <template v-else>
                      <button v-if="reportIsBoard(report)" @click="router.push(`/designer/${report.id}`)">编辑</button>
                      <button v-if="!reportIsBoard(report)" @click="router.push(`/designer/${report.id}`)">设计</button>
                      <button v-if="!reportIsBoard(report)" @click="router.push(`/preview/${report.id}`)">预览</button>
                      <button v-if="boardHref(report)" @click="openReportBoard(report)">看板</button>
                      <button @click="duplicate(report.id)">复制</button>
                    </template>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
          <div class="pager">
            <button type="button" :disabled="page <= 1" @click="page--">上一页</button>
            <span class="muted">第 {{ page }} / {{ pageCount }} 页，共 {{ visible.length }} 条</span>
            <button type="button" :disabled="page >= pageCount" @click="page++">下一页</button>
          </div>
        </section>
      </main>
    </div>
    <dialog ref="createDialog" class="move-dialog" aria-labelledby="create-title" @click="onCreateBackdrop">
      <form class="move-dialog-card" @submit.prevent="create">
        <h2 id="create-title">新建报表</h2>
        <label>名称<input v-model="createForm.name" placeholder="未命名报表" aria-label="报表名称" /></label>
        <label>类型
          <select v-model="createForm.kind" aria-label="类型">
            <option value="sheet">普通报表</option>
            <option value="board">可视化看板</option>
          </select>
        </label>
        <label v-if="createForm.kind === 'board'">看板地址<input v-model="createForm.entryPath" placeholder="/yunying-visual.html?id={id}" aria-label="看板地址" /></label>
        <p v-if="createError" class="banner">{{ createError }}</p>
        <div class="inline move-actions">
          <button type="button" :disabled="loading" @click="closeCreate">取消</button>
          <button class="primary" :disabled="loading">确定</button>
        </div>
      </form>
    </dialog>
    <dialog ref="moveDialog" class="move-dialog" aria-labelledby="move-title" @click="onMoveBackdrop" @cancel="onMoveCancel">
      <div class="move-dialog-card">
        <h2 id="move-title">移动到</h2>
        <p class="muted">已选 {{ selected.length }} 张报表</p>
        <div class="move-folders" role="listbox" aria-label="文件夹">
          <button type="button" class="tree-node" role="option" :aria-selected="moveTarget === 'none'" :class="{ active: moveTarget === 'none' }" @click="moveTarget = 'none'">
            <span class="tree-caret"></span>
            <svg class="folder-icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M1.5 3.5A1.5 1.5 0 0 1 3 2h3.2L7.5 3.6H13A1.5 1.5 0 0 1 14.5 5.1v6.8a1.5 1.5 0 0 1-1.5 1.5H3a1.5 1.5 0 0 1-1.5-1.5z" /></svg>
            <span>未分类</span>
          </button>
          <button v-for="folder in folderRows" :key="folder.id" type="button" class="tree-node" role="option" :aria-selected="moveTarget === String(folder.id)" :class="{ active: moveTarget === String(folder.id) }" :style="{ paddingLeft: `${8 + folder.depth * 16}px` }" @click="moveTarget = String(folder.id)">
            <span class="tree-caret"></span>
            <svg class="folder-icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M1.5 3.5A1.5 1.5 0 0 1 3 2h3.2L7.5 3.6H13A1.5 1.5 0 0 1 14.5 5.1v6.8a1.5 1.5 0 0 1-1.5 1.5H3a1.5 1.5 0 0 1-1.5-1.5z" /></svg>
            <span>{{ folder.name }}</span>
          </button>
        </div>
        <p v-if="moveError" class="banner">{{ moveError }}</p>
        <div class="inline move-actions">
          <button type="button" :disabled="moving" @click="closeMove">取消</button>
          <button type="button" class="primary" :disabled="moveTarget === '' || moving" @click="confirmMove">确定</button>
        </div>
      </div>
    </dialog>
  </div>
</template>
