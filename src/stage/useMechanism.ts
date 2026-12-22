import { onBeforeUnmount, reactive, ref, shallowRef, type Ref } from 'vue'
import { useI18n } from 'vue-i18n'
import * as THREE from 'three'
import { findMechanism } from '@/mechanisms/registry'
import type { MechanismInstance, PartDef, StatusChip } from '@/mechanisms/types'
import { Stage, webgl2Supported } from './Stage'
import { Picking, type PickHit } from './picking'
import { PowerFlow } from './powerFlow'
import type { CaseMode } from './cutaway'
import type { LookId } from './looks'

const TICK = 1 / 12 // UI refresh rate for readouts, chips and dad's line

export interface Hover {
  part: PartDef
  x: number
  y: number
}

/** Mounts a mechanism onto a Stage and exposes everything the generic page renders. */
export function useMechanism(
  category: string,
  id: string,
  canvas: Ref<HTMLCanvasElement | undefined>,
) {
  const { t, locale } = useI18n()
  const supported = webgl2Supported()
  const loading = ref(true)
  const failed = ref(false)
  const instance = shallowRef<MechanismInstance | null>(null)
  const ui = reactive({
    paused: false,
    speed: 0.5,
    caseMode: 'cut' as CaseMode,
    look: 'studio' as LookId,
    flow: true,
    labels: true,
  })
  const hover = ref<Hover | null>(null)
  const selected = ref<PartDef | null>(null)
  const readouts = ref<
    { id: string; label: string; value: string; big: boolean; detailOnly: boolean }[]
  >([])
  const chips = ref<{ label: string; hot: boolean }[]>([])
  const dad = ref<string | null>(null)

  let stage: Stage | null = null
  let picking: Picking | null = null
  let flow: PowerFlow | null = null
  let off: (() => void) | null = null
  let disposed = false
  const keys = new Map<string, () => void>() // pending key-ups

  const nf = (v: number, o?: Intl.NumberFormatOptions) =>
    new Intl.NumberFormat(locale.value, o).format(v)

  function refreshUi() {
    const inst = instance.value
    if (!inst) return
    readouts.value = inst.readouts.map((r) => ({
      id: r.id,
      label: t(r.labelKey),
      value: r.get(),
      big: !!r.big,
      detailOnly: !!r.detailOnly,
    }))
    const raw: StatusChip[] = inst.status?.() ?? []
    chips.value = raw.map((c) => ({ label: t(c.labelKey), hot: !!c.hot }))
    const key = inst.dadLine?.()
    dad.value = key ? t(key) : null
  }

  async function mount() {
    const mod = findMechanism(category, id)
    if (!supported || !canvas.value || !mod?.load) {
      loading.value = false
      return
    }
    try {
      const { create } = await mod.load()
      if (disposed || !canvas.value) return
      const e2e = new URLSearchParams(location.search).has('e2e')
      const s = (stage = new Stage(canvas.value, { preserveDrawingBuffer: e2e }))
      const inst = create({ stage: s, looks: s.looks, t, n: nf, mode: 'full' })
      instance.value = inst
      ui.speed = inst.timeScale ?? 0.5
      s.rig.setViews(inst.views)
      for (const p of inst.parts) if (p.clip) s.cutaway.register(p.object)
      flow = new PowerFlow()
      flow.setParts(inst.parts)
      const byId = new Map(inst.parts.map((p) => [p.id, p]))

      picking = new Picking(s.canvas, s.camera, () => inst.root, s.cutaway)
      picking.onHover = (hit: PickHit | null, e) => {
        const part = hit && byId.get(hit.partId)
        const r = s.canvas.getBoundingClientRect()
        hover.value =
          part && e && ui.labels ? { part, x: e.clientX - r.left, y: e.clientY - r.top } : null
      }
      picking.onClick = (hit) => {
        const part = hit ? (byId.get(hit.partId) ?? null) : null
        selected.value = part
        if (part) {
          const c = new THREE.Box3().setFromObject(part.object).getCenter(new THREE.Vector3())
          void s.rig.controls.moveTo(
            c.x,
            c.y,
            c.z,
            !matchMedia('(prefers-reduced-motion: reduce)').matches,
          )
        }
      }

      let acc = TICK
      off = s.onFrame((dt, elapsed) => {
        if (!ui.paused) inst.update(dt * ui.speed)
        flow!.update(elapsed, inst.powerFlow?.() ?? null, s.looks.look)
        picking!.update()
        acc += dt
        if (acc >= TICK) {
          acc = 0
          refreshUi()
        }
      })
      refreshUi()
      s.start()
      if (import.meta.env.DEV) (window as unknown as { __stage?: Stage }).__stage = s
      // test hook, only with ?e2e in the URL
      ;(window as unknown as { __mech?: unknown }).__mech = e2e
        ? {
            state: inst.state,
            stage: s,
            instance: inst,
            pick: (x: number, y: number) => {
              const h = picking?.pickAt({ clientX: x, clientY: y })
              return h ? { id: h.partId, z: h.point.z } : null
            },
          }
        : undefined
    } catch (err) {
      console.error(err)
      failed.value = true
    } finally {
      loading.value = false
    }
  }

  function setCase(m: CaseMode) {
    ui.caseMode = m
    stage?.cutaway.setMode(m)
  }
  function setLook(l: LookId) {
    ui.look = l
    stage?.looks.set(l)
  }
  function setFlow(v: boolean) {
    ui.flow = v
    if (flow) flow.enabled = v
  }
  function goView(vid: string) {
    stage?.rig.goView(vid)
  }

  const CENTRAL: Record<string, () => void> = {
    c: () => setCase(({ cut: 'closed', closed: 'hidden', hidden: 'cut' } as const)[ui.caseMode]),
    p: () => (ui.paused = !ui.paused),
    l: () => (ui.labels = !ui.labels),
  }
  function onKeyDown(e: KeyboardEvent) {
    const el = e.target as HTMLElement | null
    if (el?.matches?.('input, textarea, select')) return
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return
    const k = e.key.toLowerCase()
    const sc = instance.value?.shortcuts.find((s) => s.key === k)
    if (sc) {
      e.preventDefault()
      sc.down()
      if (sc.up) keys.set(k, sc.up)
      return
    }
    CENTRAL[k]?.()
  }
  function onKeyUp(e: KeyboardEvent) {
    const k = e.key.toLowerCase()
    keys.get(k)?.()
    keys.delete(k)
  }
  addEventListener('keydown', onKeyDown)
  addEventListener('keyup', onKeyUp)

  onBeforeUnmount(() => {
    disposed = true
    removeEventListener('keydown', onKeyDown)
    removeEventListener('keyup', onKeyUp)
    off?.()
    picking?.dispose()
    flow?.dispose()
    instance.value?.dispose()
    stage?.dispose()
    stage = null
    instance.value = null
    if (import.meta.env.DEV) delete (window as unknown as { __stage?: Stage }).__stage
    ;(window as unknown as { __mech?: unknown }).__mech = undefined
  })

  return {
    supported,
    loading,
    failed,
    instance,
    ui,
    hover,
    selected,
    readouts,
    chips,
    dad,
    mount,
    setCase,
    setLook,
    setFlow,
    goView,
  }
}
