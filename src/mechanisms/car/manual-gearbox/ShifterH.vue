<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import type { GearboxState } from './model'
import { NS } from './parts'
import type { Gear } from './spec'

const props = defineProps<{ state: GearboxState; requestGear: (g: Gear) => void }>()
const { t } = useI18n()

// H-pattern layout in SVG units (manual-gearbox.md §7)
const SLOT: Record<Gear, [number, number]> = {
  '1': [30, 25],
  '2': [30, 145],
  '3': [100, 25],
  '4': [100, 145],
  '5': [170, 25],
  R: [170, 145],
  N: [100, 85],
}
const ORDER: Gear[] = ['N', '1', '2', '3', '4', '5', 'R']
const COLS: Record<number, [Gear, Gear]> = { 30: ['1', '2'], 100: ['3', '4'], 170: ['5', 'R'] }
const NEUTRAL_Y = 85
const LABEL_POS: Record<Gear, [number, number]> = {
  '1': [52, 31],
  '2': [52, 151],
  '3': [122, 31],
  '4': [122, 151],
  '5': [146, 31],
  R: [146, 151],
  N: [138, 76],
}

const gate = ref<SVGSVGElement>()
const kx = ref(100)
const ky = ref(NEUTRAL_Y)
let drag = false
const dragging = ref(false)

const setKnob = (x: number, y: number) => ((kx.value = x), (ky.value = y))
const place = (g: Gear) => !drag && setKnob(...SLOT[g])
watch(() => props.state.target, place)
onMounted(() => place(props.state.target))

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
function svgPoint(e: PointerEvent): [number, number] {
  const r = gate.value!.getBoundingClientRect()
  return [((e.clientX - r.left) / r.width) * 200, ((e.clientY - r.top) / r.height) * 170]
}
function onDown(e: PointerEvent) {
  drag = true
  dragging.value = true
  gate.value!.setPointerCapture(e.pointerId)
}
function onMove(e: PointerEvent) {
  if (!drag) return
  const [px, py] = svgPoint(e)
  if (Math.abs(ky.value - NEUTRAL_Y) < 2) {
    // on the neutral line: slide sideways, enter a gate when close enough to its column
    const sx = [30, 100, 170].reduce((a, b) => (Math.abs(b - px) < Math.abs(a - px) ? b : a))
    if (Math.abs(py - NEUTRAL_Y) > 10 && Math.abs(sx - kx.value) < 24)
      setKnob(sx, clamp(py, 25, 145))
    else setKnob(clamp(px, 30, 170), NEUTRAL_Y)
  } else setKnob(kx.value, clamp(py, 25, 145))
}
function onUp() {
  if (!drag) return
  drag = false
  dragging.value = false
  const col = COLS[kx.value]
  const g: Gear = ky.value < 55 && col ? col[0] : ky.value > 115 && col ? col[1] : 'N'
  if (g === props.state.target) place(g)
  else props.requestGear(g)
}

const labels = computed(() =>
  ORDER.map((g) => ({ g, pos: LABEL_POS[g], on: props.state.target === g })),
)

function onKey(e: KeyboardEvent, g: Gear) {
  const i = ORDER.indexOf(g)
  const next =
    e.key === 'ArrowRight' || e.key === 'ArrowDown'
      ? ORDER[(i + 1) % ORDER.length]
      : e.key === 'ArrowLeft' || e.key === 'ArrowUp'
        ? ORDER[(i + ORDER.length - 1) % ORDER.length]
        : e.key === 'Home'
          ? ORDER[0]
          : e.key === 'End'
            ? ORDER[ORDER.length - 1]
            : e.key === ' ' || e.key === 'Enter'
              ? g
              : null
  if (!next) return
  e.preventDefault()
  e.stopPropagation()
  props.requestGear(next)
  const el = gate.value?.querySelector<SVGElement>(`[data-g="${next}"]`)
  el?.focus()
}
</script>

<template>
  <div class="wrap">
    <h2>{{ t(`${NS}.ctrl.shifterTitle`) }}</h2>
    <svg
      ref="gate"
      viewBox="0 0 200 170"
      role="radiogroup"
      :aria-label="t(`${NS}.ctrl.shifter`)"
      @pointerdown="onDown"
      @pointermove="onMove"
      @pointerup="onUp"
      @pointercancel="onUp"
    >
      <g
        stroke="var(--line)"
        stroke-width="14"
        stroke-linecap="round"
        fill="none"
        aria-hidden="true"
      >
        <path d="M30 85H170M30 25V145M100 25V145M170 25V145" />
      </g>
      <g
        v-for="l in labels"
        :key="l.g"
        role="radio"
        :aria-checked="l.on"
        :aria-label="l.g"
        :data-g="l.g"
        :tabindex="l.on ? 0 : -1"
        class="slot"
        @keydown="onKey($event, l.g)"
        @pointerdown.stop="props.requestGear(l.g)"
      >
        <rect
          :x="l.pos[0] - 14"
          :y="l.pos[1] - 20"
          width="28"
          height="28"
          rx="6"
          fill="transparent"
        />
        <text :x="l.pos[0]" :y="l.pos[1]" text-anchor="middle" :class="{ on: l.on }">
          {{ l.g }}
        </text>
      </g>
      <circle
        :cx="kx"
        :cy="ky"
        r="15"
        fill="var(--acc)"
        stroke="var(--panel)"
        stroke-width="3"
        :class="{ grab: dragging }"
        aria-hidden="true"
      />
    </svg>
  </div>
</template>

<style scoped>
.wrap {
  flex: none;
}
h2 {
  font-size: 13px;
  font-weight: 500;
  color: var(--mute);
  margin: 0 0 8px;
}
svg {
  width: 200px;
  height: 170px;
  display: block;
  touch-action: none;
  user-select: none;
  cursor: grab;
}
.slot {
  cursor: pointer;
  outline: none;
}
.slot:focus-visible rect {
  stroke: var(--acc);
  stroke-width: 2;
}
text {
  font: 600 16px var(--font-head);
  fill: var(--mute);
}
text.on {
  fill: var(--ink);
}
circle {
  cursor: grab;
}
circle.grab {
  cursor: grabbing;
}
</style>
