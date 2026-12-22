<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import * as THREE from 'three'
import { useI18n } from 'vue-i18n'
import { Stage, webgl2Supported } from '@/stage/Stage'
import { Picking } from '@/stage/picking'
import type { CaseMode } from '@/stage/cutaway'
import type { LookId } from '@/stage/looks'
import { cylX, gearGeometry, latheX, meshAngle } from '@/kit'

// Dev-only page: a helical gear pair meshing inside a clipped case.
const A = 2.6
const M = (2 * A) / 57
const Z_DRIVE = 25
const Z_DRIVEN = 32
const SPEED = 1.2 // rad/s, drive gear

const { t } = useI18n()
const canvas = ref<HTMLCanvasElement>()
const supported = webgl2Supported()
const look = ref<LookId>('studio')
const caseMode = ref<CaseMode>('cut')
const paused = ref(false)
const hovered = ref<string | null>(null)
const selected = ref<string | null>(null)

const looks: LookId[] = ['studio', 'blueprint']
const cases: CaseMode[] = ['cut', 'closed', 'hidden']
const views = ['oblique', 'axial'] as const

let stage: Stage | null = null
let picking: Picking | null = null
let offFrame: (() => void) | null = null
const geos: THREE.BufferGeometry[] = []

function go(v: string) {
  stage?.rig.goView(v)
}
function setLook(l: LookId) {
  look.value = l
  stage?.looks.set(l)
}
function setCase(c: CaseMode) {
  caseMode.value = c
  stage?.cutaway.setMode(c)
}

onMounted(() => {
  if (!supported || !canvas.value) return
  const e2e = new URLSearchParams(location.search).has('e2e')
  const s = (stage = new Stage(canvas.value, { preserveDrawingBuffer: e2e }))
  const keep = <G extends THREE.BufferGeometry>(g: G) => (geos.push(g), g)

  const root = new THREE.Group()
  s.scene.add(root)
  const part = (mesh: THREE.Mesh, id: string) => ((mesh.userData.partId = id), mesh)

  const drive = new THREE.Group()
  const driven = new THREE.Group()
  driven.position.y = -A
  root.add(drive, driven)

  drive.add(
    part(
      s.looks.mesh(
        keep(gearGeometry({ teeth: Z_DRIVE, module: M, width: 0.5, bore: 0.22, hand: 1 })),
        'steel',
        'input',
      ),
      'drive-gear',
    ),
    part(s.looks.mesh(keep(cylX(0.22, 3.6)), 'shaft', 'input'), 'drive-shaft'),
  )
  driven.add(
    part(
      s.looks.mesh(
        keep(
          gearGeometry({ teeth: Z_DRIVEN, module: M, width: 0.5, bore: 0.26, hand: -1, holes: 6 }),
        ),
        'steel',
        'counter',
      ),
      'driven-gear',
    ),
    part(s.looks.mesh(keep(cylX(0.26, 3.6)), 'shaft', 'counter'), 'driven-shaft'),
  )

  const shell = part(
    s.looks.mesh(
      keep(
        latheX([
          [3.3, -1],
          [3.5, -1],
          [3.5, 1],
          [3.3, 1],
          [3.3, -1],
        ]),
      ),
      'case',
      'case',
    ),
    'case',
  )
  shell.position.y = -A / 2
  root.add(shell)
  s.cutaway.register(shell)

  s.rig.setViews([
    { id: 'oblique', labelKey: 'dev.view.oblique', position: [9, 2.5, 8], target: [0, -1.3, 0] },
    { id: 'axial', labelKey: 'dev.view.axial', position: [16, -1.3, 0.01], target: [0, -1.3, 0] },
  ])

  let aIn = 0
  offFrame = s.onFrame((dt) => {
    if (!paused.value) aIn += SPEED * dt
    drive.rotation.x = aIn
    driven.rotation.x = meshAngle(aIn, Z_DRIVE, [0, 0], Z_DRIVEN, [-A, 0])
    picking?.update()
  })

  picking = new Picking(s.canvas, s.camera, () => root, s.cutaway)
  picking.onHover = (hit) => (hovered.value = hit?.partId ?? null)
  picking.onClick = (hit) => (selected.value = hit?.partId ?? null)

  s.start()
  if (import.meta.env.DEV) (window as unknown as { __stage?: Stage }).__stage = s
})

onBeforeUnmount(() => {
  offFrame?.()
  picking?.dispose()
  for (const g of geos) g.dispose()
  stage?.dispose()
  stage = null
  if (import.meta.env.DEV) delete (window as unknown as { __stage?: Stage }).__stage
})
</script>

<template>
  <section>
    <h1>{{ t('dev.title') }}</h1>
    <p class="hint">{{ t('dev.hint') }}</p>
    <p v-if="!supported" role="alert">{{ t('dev.noWebgl') }}</p>
    <div class="stage kit-stage" :class="{ off: !supported }">
      <canvas ref="canvas" :aria-label="t('dev.canvas')" data-testid="kit-canvas"></canvas>
    </div>
    <div class="bar">
      <div class="seg" role="group" :aria-label="t('dev.look')">
        <button v-for="l in looks" :key="l" :aria-pressed="look === l" @click="setLook(l)">
          {{ t(`dev.looks.${l}`) }}
        </button>
      </div>
      <div class="seg" role="group" :aria-label="t('dev.case')">
        <button
          v-for="c in cases"
          :key="c"
          :aria-pressed="caseMode === c"
          :data-testid="`case-${c}`"
          @click="setCase(c)"
        >
          {{ t(`dev.cases.${c}`) }}
        </button>
      </div>
      <div class="seg" role="group" :aria-label="t('dev.views')">
        <button v-for="v in views" :key="v" @click="go(v)">{{ t(`dev.view.${v}`) }}</button>
      </div>
      <button class="seg-btn" :aria-pressed="paused" @click="paused = !paused">
        {{ paused ? t('dev.play') : t('dev.pause') }}
      </button>
    </div>
    <p class="read" aria-live="polite">
      {{ t('dev.hover') }}:
      <b data-testid="hovered">{{ hovered ? t(`dev.part.${hovered}`) : '–' }}</b>
      · {{ t('dev.selected') }}:
      <b data-testid="selected">{{ selected ? t(`dev.part.${selected}`) : '–' }}</b>
    </p>
  </section>
</template>

<style scoped>
h1 {
  font: 600 clamp(22px, 3vw, 30px) / 1.2 var(--font-head);
}
.hint,
.read {
  color: var(--mute);
}
.stage {
  position: relative;
  height: 60vh;
  min-height: 320px;
  border: 1px solid var(--line);
  border-radius: 16px;
  overflow: hidden;
  background: radial-gradient(120% 90% at 40% 35%, #252a33 0%, #111317 70%);
}
.stage.off {
  display: none;
}
canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  display: block;
  touch-action: none;
}
.bar {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin: 12px 0;
}
.seg {
  display: flex;
  background: var(--chip);
  border-radius: 12px;
  padding: 3px;
  gap: 3px;
}
button {
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  min-height: 44px;
  padding: 0 14px;
  border-radius: 9px;
  cursor: pointer;
}
button[aria-pressed='true'] {
  background: var(--panel);
  box-shadow: 0 1px 4px #0003;
  font-weight: 600;
}
.seg-btn {
  background: var(--chip);
  border-radius: 12px;
}
</style>

<style>
[data-look='blueprint'] .kit-stage {
  background-color: #eef3f9;
  background-image:
    linear-gradient(#d6e0ec 1px, transparent 1px),
    linear-gradient(90deg, #d6e0ec 1px, transparent 1px),
    linear-gradient(#e3eaf3 1px, transparent 1px),
    linear-gradient(90deg, #e3eaf3 1px, transparent 1px);
  background-size:
    120px 120px,
    120px 120px,
    24px 24px,
    24px 24px;
}
</style>
