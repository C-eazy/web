import { createRouter, createWebHistory } from 'vue-router'
import ReportList from './pages/ReportList.vue'
import Designer from './pages/Designer.vue'
import Preview from './pages/Preview.vue'
import MpsReport from './pages/MpsReport.vue'

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', redirect: '/reports' },
    { path: '/mps', component: MpsReport },
    { path: '/reports', component: ReportList },
    { path: '/designer/:id', component: Designer },
    { path: '/preview/:id', component: Preview },
  ],
})
