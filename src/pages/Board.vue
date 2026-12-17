<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'

const route = useRoute()
const frame = ref<HTMLIFrameElement>()
const source = computed(() => `/material-plan-ops/index.html?workspace=1&tab=${encodeURIComponent(String(route.query.tab || ''))}`)
function refresh() {
  frame.value?.contentWindow?.location.reload()
}
</script>

<template>
  <Teleport defer to="#workspace-actions">
    <span class="spacer"></span>
    <button @click="refresh">刷新数据</button>
  </Teleport>
  <iframe ref="frame" :src="source" title="运营指标报表" />
</template>

<style scoped>
iframe { flex:1; min-height:0; width:100%; border:none; }
</style>
