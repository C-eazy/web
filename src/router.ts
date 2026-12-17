import { createRouter, createWebHistory } from 'vue-router'
import { ensureSession, safeRedirect } from './auth'
import Login from './pages/Login.vue'
import ReportList from './pages/ReportList.vue'
import Designer from './pages/Designer.vue'
import Preview from './pages/Preview.vue'
import MpsReport from './pages/MpsReport.vue'
import { checkSession } from './auth'
import Login from './pages/Login.vue'
import Board from './pages/Board.vue'

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/login', component: Login, meta: { public: true } },
    { path: '/', redirect: '/reports' },
    { path: '/login', component: Login },
    { path: '/mps', component: MpsReport },
    { path: '/operations/:id(\\d+)', component: () => import('./pages/OperationsReport.vue') },
    { path: '/material', component: Board },
    { path: '/process', component: () => import('./pages/ProcessReport.vue') },
    { path: '/reports', component: ReportList },
    { path: '/designer/:id', component: Designer },
    { path: '/preview/:id', component: Preview },
  ],
})


router.beforeEach(async (to) => {
  if (to.meta.public) {
    const session = await ensureSession()
    if (session && to.path === '/login') return safeRedirect(to.query.redirect)
    return true
  }
  const session = await ensureSession()
  if (!session) return { path: '/login', query: { redirect: to.fullPath } }
  return true

})
