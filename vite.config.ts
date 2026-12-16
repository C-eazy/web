import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { mockApiPlugin } from './mock/devApi'

const useMock = process.env.VITE_USE_MOCK === '1'

export default defineConfig({
  plugins: [vue(), useMock ? mockApiPlugin() : null].filter(Boolean),
  server: {
    // Windows 上默认 localhost 会只绑 [::1]，而本机 IPv6 回环不可用，
    // 浏览器访问 127.0.0.1 会得到 ERR_CONNECTION_REFUSED。
    host: '127.0.0.1',
    port: 5173,
    proxy: useMock ? undefined : { '/api': 'http://127.0.0.1:8086' },
  },
})
