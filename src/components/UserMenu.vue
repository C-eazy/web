<template>
  <div class="account">
    <span class="account-name">{{ sessionUser?.displayName || sessionUser?.username }}</span>
    <button type="button" @click="onLogout">退出</button>
  </div>
</template>

<script setup lang="ts">
import { useRouter } from 'vue-router'
import { logout, sessionUser } from '../auth'

const router = useRouter()

async function onLogout() {
  await logout()
  await router.replace('/login')
}
</script>
