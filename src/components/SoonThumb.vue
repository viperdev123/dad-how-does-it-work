<script setup lang="ts">
import { computed } from 'vue'
import { gearOutline } from '@/kit/gears/involute'

// Cover art for mechanisms that are not ready yet: line drawings generated from code.
const props = defineProps<{ id: string }>()

const FAN_IDS = new Set(['electric-fan', 'air-conditioner', 'air-fryer'])
const kind = computed(() =>
  props.id === 'disc-brake' ? 'disc' : FAN_IDS.has(props.id) ? 'fan' : 'gear',
)

const R = 70
function ring(z: number, scale: number) {
  const pts = gearOutline(z, 1)
  const max = Math.max(...pts.map(([x, y]) => Math.hypot(x, y)))
  return (
    pts
      .map(
        ([x, y], i) =>
          `${i ? 'L' : 'M'}${((x / max) * scale).toFixed(2)} ${((y / max) * scale).toFixed(2)}`,
      )
      .join('') + 'Z'
  )
}
const gearPath = ring(20, R)
const smallGear = ring(11, R * 0.55)

function blade(i: number, n: number) {
  const a = (i / n) * Math.PI * 2
  const c = Math.cos(a)
  const s = Math.sin(a)
  const p = (x: number, y: number) => `${(x * c - y * s).toFixed(2)} ${(x * s + y * c).toFixed(2)}`
  return `M${p(8, -4)}C${p(40, -34)} ${p(70, -30)} ${p(R, -4)}C${p(66, 16)} ${p(30, 22)} ${p(8, 6)}Z`
}
const blades = Array.from({ length: 5 }, (_, i) => blade(i, 5))
</script>

<template>
  <svg viewBox="-100 -60 200 120" class="thumb" aria-hidden="true" focusable="false">
    <g fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round">
      <template v-if="kind === 'gear'">
        <path :d="gearPath" transform="translate(-28 0) scale(0.7)" />
        <circle r="9" cx="-28" cy="0" />
        <path :d="smallGear" transform="translate(40 -6) rotate(8)" />
        <circle r="5" cx="40" cy="-6" />
      </template>
      <template v-else-if="kind === 'fan'">
        <circle r="62" cx="0" cy="0" stroke-dasharray="3 4" />
        <path v-for="(d, i) in blades" :key="i" :d="d" transform="scale(0.8)" />
        <circle r="8" />
      </template>
      <template v-else>
        <circle r="56" />
        <circle r="38" stroke-dasharray="2 5" />
        <circle r="10" />
        <circle
          v-for="i in 5"
          :key="i"
          r="3"
          :cx="24 * Math.cos((i / 5) * 6.2832)"
          :cy="24 * Math.sin((i / 5) * 6.2832)"
        />
        <path d="M30 -62 A70 70 0 0 1 62 -30 L48 -22 A56 56 0 0 0 26 -50 Z" />
      </template>
    </g>
  </svg>
</template>

<style scoped>
.thumb {
  width: 100%;
  height: 100%;
  color: var(--mute);
  background:
    repeating-linear-gradient(0deg, transparent 0 19px, var(--line) 19px 20px),
    repeating-linear-gradient(90deg, transparent 0 19px, var(--line) 19px 20px);
  background-color: var(--bg2);
}
</style>
