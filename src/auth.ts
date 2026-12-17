
import { computed, ref } from 'vue'

export interface CurrentUser {
  username: string
  displayName: string
}

export const sessionUser = ref<CurrentUser | null>(null)
export const displayName = computed(() => sessionUser.value?.displayName || sessionUser.value?.username || '')

let loaded = false
let inflight: Promise<CurrentUser | null> | null = null

export function ensureSession(): Promise<CurrentUser | null> {
  if (loaded) return Promise.resolve(sessionUser.value)
  if (!inflight) {
    inflight = fetch('/api/auth/me')
      .then(async (response) => {
        if (response.status === 401) {
          sessionUser.value = null
          loaded = true
          return null
        }
        if (!response.ok) {
          const body = await response.json().catch(() => null)
          throw new Error(body?.message || '无法确认登录状态')
        }
        const body = await response.json()
        sessionUser.value = { username: body.username, displayName: body.displayName }
        loaded = true
        return sessionUser.value
      })
      .finally(() => {
        inflight = null
      })
  }
  return inflight
}

export function markLoggedOut() {
  sessionUser.value = null
  loaded = true
}

export async function login(username: string, password: string): Promise<CurrentUser> {
  const response = await fetch('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  })
  const body = await response.json().catch(() => null)
  if (!response.ok) {
    throw new Error(body?.message || '登录失败')
  }
  sessionUser.value = { username: body.username, displayName: body.displayName }
  loaded = true
  return sessionUser.value
}

export async function logout() {
  await fetch('/api/auth/logout', { method: 'POST' }).catch(() => undefined)
  markLoggedOut()
}

export function safeRedirect(value: unknown) {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//') || value.startsWith('/login')) {
    return '/reports'
  }
  return value

}
