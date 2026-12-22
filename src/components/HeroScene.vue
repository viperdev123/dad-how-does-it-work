<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { findMechanism } from '@/mechanisms/registry'
import type { Stage } from '@/stage/Stage'

// Showcase (SPEC §4.1): the mechanism's own scene, slowly turning, no UI. Falls back to its cover image.
const props = defineProps<{ category: string; id: string }>()
const { t, locale } = useI18n()
const canvas = ref<HTMLCanvasElement>()
const live = ref(false)
let stage: Stage | null = null
let dispose: (() => void) | null = null
let gone = false
const EVENTS = ['pointerdown', 'pointermove', 'keydown', 'scroll', 'touchstart']

onMounted(async () => {
  const phone = innerWidth < 700 // keep phones light: the cover image only
  const mod = findMechanism(props.category, props.id)
  if (phone || !canvas.value || !mod?.load) return
  // The cover image paints first; the live scene starts once the visitor interacts (or after 8 s) so it
  // never competes with first paint and input.
  await new Promise<void>((r) => {
    const go = () => {
      clearTimeout(timer)
      for (const e of EVENTS) removeEventListener(e, go)
      r()
    }
    const timer = setTimeout(go, 8000)
    for (const e of EVENTS) addEventListener(e, go, { once: true, passive: true })
  })
  if (gone) return
  try {
    const { Stage, webgl2Supported } = await import('@/stage/Stage')
    if (!webgl2Supported()) return
    const { create } = await mod.load()
    if (gone || !canvas.value) return
    const s = (stage = new Stage(canvas.value!, { noPost: true }))
    const inst = create({
      stage: s,
      looks: s.looks,
      t,
      n: (v, o) => new Intl.NumberFormat(locale.value, o).format(v),
      mode: 'showcase',
    })
    const pose = inst.tour?.at(-1)?.state // the tour's summary pose looks best
    if (pose) inst.applyTourState?.(pose, true)
    s.rig.setViews(inst.views)
    s.rig.controls.enabled = false
    const off = s.onFrame((dt) => {
      inst.update(dt * 0.5)
      void s.rig.controls.rotate(dt * 0.12, 0, false)
    })
    s.start()
    live.value = true
    dispose = () => {
      off()
      inst.dispose()
      s.dispose()
    }
  } catch (e) {
    console.error(e)
  }
})

onBeforeUnmount(() => {
  gone = true
  dispose?.()
  if (!dispose) stage?.dispose()
})
</script>

<template>
  <div class="hero-scene stage-bg">
    <img
      v-show="!live"
      :src="`/thumbs/${id}.webp`"
      :alt="t('home.heroAlt', { name: t(`mech.${id}.name`) })"
      width="1200"
      height="630"
      fetchpriority="high"
    />
    <canvas
      v-show="live"
      ref="canvas"
      role="img"
      :aria-label="t('home.heroAlt', { name: t(`mech.${id}.name`) })"
    ></canvas>
  </div>
</template>

<style scoped>
.hero-scene {
  position: relative;
  aspect-ratio: 16 / 9;
  border-radius: 20px;
  overflow: hidden;
  border: 1px solid var(--line);
}
img,
canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  pointer-events: none;
}
</style>
