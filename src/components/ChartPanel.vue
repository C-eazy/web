<script setup lang="ts">
import { computed } from 'vue'
import type { ChartView } from '../types'

const props = defineProps<{ chart: ChartView; compact?: boolean }>()
const width = 520
const height = 240
const pad = { l: 52, r: 16, t: 16, b: 36 }
const palette = ['#1E40AF', '#D97706', '#0F766E', '#DC2626', '#334155', '#3B82F6', '#B45309', '#475569']

const max = computed(() => Math.max(1, ...props.chart.values.map((value) => Number(value) || 0)))
const typeLabel = computed(() => ({ bar: '柱状图', line: '折线图', pie: '饼图' })[props.chart.type] || '图表')

const labelStep = computed(() => {
  const count = props.chart.values.length
  const maxLabels = props.compact ? 4 : 8
  return Math.max(1, Math.ceil(count / maxLabels))
})

const yTicks = computed(() => {
  const innerH = height - pad.t - pad.b
  const steps = props.compact ? 2 : 4
  return Array.from({ length: steps + 1 }, (_, index) => {
    const ratio = index / steps
    const value = max.value * (1 - ratio)
    return {
      y: pad.t + innerH * ratio,
      label: formatNum(value),
    }
  })
})

const bars = computed(() => {
  const count = Math.max(props.chart.values.length, 1)
  const innerW = width - pad.l - pad.r
  const innerH = height - pad.t - pad.b
  const slot = innerW / count
  const gap = Math.min(12, slot * 0.3)
  return props.chart.values.map((value, index) => {
    const number = Number(value) || 0
    const h = (number / max.value) * innerH
    return {
      x: pad.l + index * slot + gap / 2,
      y: pad.t + innerH - h,
      w: Math.max(2, slot - gap),
      h,
      value: number,
      label: props.chart.categories[index] ?? '',
      showLabel: index % labelStep.value === 0,
    }
  })
})

const linePoints = computed(() => {
  const count = props.chart.values.length
  const innerW = width - pad.l - pad.r
  const innerH = height - pad.t - pad.b
  return props.chart.values.map((value, index) => {
    const number = Number(value) || 0
    const x = pad.l + (count <= 1 ? innerW / 2 : (index / (count - 1)) * innerW)
    const y = pad.t + innerH - (number / max.value) * innerH
    return {
      x,
      y,
      value: number,
      label: props.chart.categories[index] ?? '',
      showLabel: index % labelStep.value === 0,
    }
  })
})

const linePath = computed(() => linePoints.value.map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x} ${point.y}`).join(' '))

const slices = computed(() => {
  const total = props.chart.values.reduce((sum, value) => sum + Math.max(Number(value) || 0, 0), 0) || 1
  let angle = -Math.PI / 2
  const cx = 110
  const cy = 120
  const radius = 82
  return props.chart.values.map((value, index) => {
    const number = Math.max(Number(value) || 0, 0)
    const portion = number / total
    const pct = `${(portion * 100).toFixed(1)}%`
    const start = angle
    const end = angle + portion * Math.PI * 2
    angle = end
    const color = palette[index % palette.length]
    if (portion >= 0.999) {
      return { d: `M ${cx} ${cy - radius} A ${radius} ${radius} 0 1 1 ${cx - 0.01} ${cy - radius} Z`, color, label: props.chart.categories[index] ?? '', value: number, pct }
    }
    const x1 = cx + radius * Math.cos(start)
    const y1 = cy + radius * Math.sin(start)
    const x2 = cx + radius * Math.cos(end)
    const y2 = cy + radius * Math.sin(end)
    const large = end - start > Math.PI ? 1 : 0
    return { d: `M ${cx} ${cy} L ${x1} ${y1} A ${radius} ${radius} 0 ${large} 1 ${x2} ${y2} Z`, color, label: props.chart.categories[index] ?? '', value: number, pct }
  })
})

function short(text: string, limit = 6) {
  return text.length > limit ? `${text.slice(0, limit)}…` : text
}

function formatNum(value: number) {
  if (Math.abs(value) >= 10000) return `${(value / 10000).toFixed(1)}w`
  if (Math.abs(value) >= 1000) return `${(value / 1000).toFixed(1)}k`
  return Number.isInteger(value) ? String(value) : value.toFixed(1)
}
</script>

<template>
  <article class="chart-card" :class="{ compact }">
    <h3>{{ chart.title || '图表' }} <span class="muted">{{ typeLabel }}</span></h3>
    <p v-if="!chart.categories.length" class="chart-empty">没有数据</p>
    <svg v-else-if="chart.type === 'pie'" class="chart-svg" :viewBox="`0 0 ${width} ${height}`">
      <path v-for="(slice, index) in slices" :key="index" :d="slice.d" :fill="slice.color">
        <title>{{ slice.label }}: {{ slice.value }} ({{ slice.pct }})</title>
      </path>
      <g v-for="(slice, index) in slices.slice(0, 8)" :key="`legend-${index}`">
        <rect :x="230" :y="20 + index * 24" width="12" height="12" rx="2" :fill="slice.color" />
        <text :x="248" :y="30 + index * 24">{{ short(slice.label, 10) }} · {{ formatNum(slice.value) }} ({{ slice.pct }})</text>
      </g>
    </svg>
    <svg v-else class="chart-svg" :viewBox="`0 0 ${width} ${height}`">
      <g v-for="(tick, index) in yTicks" :key="`y-${index}`">
        <line :x1="pad.l" :y1="tick.y" :x2="width - pad.r" :y2="tick.y" stroke="#e2e8f0" stroke-dasharray="3 3" />
        <text :x="pad.l - 6" :y="tick.y + 4" text-anchor="end">{{ tick.label }}</text>
      </g>
      <line :x1="pad.l" :y1="pad.t" :x2="pad.l" :y2="height - pad.b" stroke="#cbd5e1" />
      <line :x1="pad.l" :y1="height - pad.b" :x2="width - pad.r" :y2="height - pad.b" stroke="#cbd5e1" />
      <template v-if="chart.type === 'line'">
        <path :d="linePath" fill="none" stroke="#2563eb" stroke-width="2" />
        <circle v-for="(point, index) in linePoints" :key="index" :cx="point.x" :cy="point.y" r="3.5" fill="#2563eb">
          <title>{{ point.label }}: {{ point.value }}</title>
        </circle>
        <template v-for="(point, index) in linePoints" :key="`label-${index}`">
          <text v-if="point.showLabel" :x="point.x" :y="height - 12" text-anchor="middle">{{ short(point.label) }}</text>
        </template>
      </template>
      <template v-else>
        <rect v-for="(bar, index) in bars" :key="index" :x="bar.x" :y="bar.y" :width="bar.w" :height="bar.h" rx="2" fill="#2563eb">
          <title>{{ bar.label }}: {{ bar.value }}</title>
        </rect>
        <template v-for="(bar, index) in bars" :key="`label-${index}`">
          <text v-if="bar.showLabel" :x="bar.x + bar.w / 2" :y="height - 12" text-anchor="middle">{{ short(bar.label) }}</text>
        </template>
      </template>
    </svg>
  </article>
</template>
