
<template>
  <div class="login-screen">
    <form class="login-card" @submit.prevent="submit">
      <span class="brand">报表管理平台</span>
      <h1>登录</h1>
      <p class="muted">使用管理员分配的账号进入报表。</p>
      <label>
        用户名
        <input v-model="username" name="username" autocomplete="username" autofocus />
      </label>
      <label>
        密码
        <input v-model="password" name="password" type="password" autocomplete="current-password" />
      </label>
      <p class="login-error" role="alert">{{ error }}</p>
      <button class="primary" type="submit" :disabled="submitting">{{ submitting ? '登录中…' : '登录' }}</button>
    </form>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { login, safeRedirect } from '../auth'

const route = useRoute()
const router = useRouter()
const username = ref('')
const password = ref('')
const error = ref('')
const submitting = ref(false)

async function submit() {
  error.value = ''
  submitting.value = true
  try {
    await login(username.value.trim(), password.value)
    await router.replace(safeRedirect(route.query.redirect))
  } catch (err) {
    error.value = err instanceof Error ? err.message : '登录失败'
  } finally {
    submitting.value = false
  }
}
</script>
