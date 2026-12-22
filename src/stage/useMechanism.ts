import { onBeforeUnmount, reactive, ref, shallowRef, watch, type Ref } from 'vue'
import { useI18n } from 'vue-i18n'
import * as THREE from 'three'
import { findMechanism } from '@/mechanisms/registry'
import type { MechanismInstance, PartDef, StatusChip } from '@/mechanisms/types'
import { Stage, webgl2Supported } from './Stage'
import { Picking, type PickHit } from './picking'
import { PowerFlow } from './powerFlow'
import { FocusFx } from './focus'
import { Explode } from './explode'
import { TubeFlow } from './tubeFlow'
import { AudioEngine } from './audio'
import { useUiStore } from '@/stores/ui'
import { TourEngine } from './tour/TourEngine'
import type { TourHost, TourSnapshot } from './tour/types'
import type { CaseMode } from './cutaway'
import type { LookId } from './looks'

const NO_TOUR: TourSnapshot = {
  active: false,
  index: 0,
  total: 0,
  titleKey: '',
  bubbles: [],
  detailKey: null,
  waiting: false,
  hintKey: null,
}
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
    explode: false,
    tubes: true,
  })
  const store = useUiStore()
  const hover = ref<Hover | null>(null)
  const selected = ref<PartDef | null>(null)
  const readouts = ref<
    { id: string; label: string; value: string; big: boolean; detailOnly: boolean }[]
  >([])
  const chips = ref<{ label: string; hot: boolean }[]>([])
  const dad = ref<string | null>(null)
  const tourUi = ref<TourSnapshot>(NO_TOUR)
  const hasTour = ref(false)

  let stage: Stage | null = null
  let picking: Picking | null = null
  let flow: PowerFlow | null = null
  let fx: FocusFx | null = null
  let engine: TourEngine | null = null
  let explode: Explode | null = null
  let tubes: TubeFlow | null = null
  const audio = new AudioEngine()
  let userSpeed: number | null = null
  let off: (() => void) | null = null
  let disposed = false
  const keys = new Map<string, () => void>() // pending key-ups

  watch(selected, (p) => fx?.setSelected(p?.id ?? null))
  watch(
    () => store.sound,
    (on) => void (on ? audio.enable() : audio.disable()),
  )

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
      fx = new FocusFx(inst.parts, s.cutaway, s.post)
      explode = new Explode(inst.parts, s.scene)
      if (inst.flowTubes?.length) tubes = new TubeFlow(inst.flowTubes, s.scene)
      if (inst.tour?.length) {
        hasTour.value = true
        engine = new TourEngine(
          inst.tour,
          tourHost(inst, s),
          onTour,
          matchMedia('(prefers-reduced-motion: reduce)').matches,
        )
      }

      picking = new Picking(s.canvas, s.camera, () => inst.root, s.cutaway)
      picking.onHover = (hit: PickHit | null, e) => {
        const part = hit && byId.get(hit.partId)
        const r = s.canvas.getBoundingClientRect()
        hover.value =
          part && e && ui.labels ? { part, x: e.clientX - r.left, y: e.clientY - r.top } : null
        fx?.setHover(part ? part.id : null)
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
        explode?.before()
        if (!ui.paused) inst.update(dt * ui.speed)
        explode?.after()
        engine?.update(dt)
        const on = inst.powerFlow?.() ?? null
        flow!.update(elapsed, on, s.looks.look)
        tubes?.update(elapsed, on, s.looks.look)
        audio.update(ui.paused ? null : (inst.audio?.() ?? null))
        picking!.update()
        acc += dt
        if (acc >= TICK) {
          acc = 0
          refreshUi()
        }
      })
      refreshUi()
      s.start()
      const hash = /^#tour(?:-(\d+))?$/.exec(location.hash)
      if (hash && engine) engine.start(hash[1] ? Number(hash[1]) - 1 : 0)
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

  function tourHost(inst: MechanismInstance, s: Stage): TourHost {
    return {
      applyState: (patch, instant) => {
        if (inst.applyTourState) inst.applyTourState(patch, instant)
        else Object.assign(inst.state, patch)
      },
      getState: (key) => inst.state[key],
      view: (v, instant) =>
        typeof v === 'string'
          ? s.rig.goView(v, instant)
          : s.rig.goTo(v.position, v.target, instant),
      focus: (ids) => fx?.setFocus(ids),
      dim: (on) => fx?.setDim(on),
      isolate: (ids) => fx?.setIsolate(ids),
      caseMode: (m) => setCase(m),
      explode: (on) => setExplode(on),
      timeScale: (v) => {
        if (v === null) {
          if (userSpeed !== null) ui.speed = userSpeed
          userSpeed = null
        } else {
          userSpeed ??= ui.speed
          ui.speed = v
        }
      },
    }
  }
  function onTour(snap: TourSnapshot) {
    tourUi.value = snap
    const url = location.pathname + location.search + (snap.active ? `#tour-${snap.index + 1}` : '')
    history.replaceState(history.state, '', url)
  }
  const tour = {
    start: (i = 0) => engine?.start(i, false),
    next: () => engine?.next(),
    prev: () => engine?.prev(),
    goto: (i: number) => engine?.goto(i),
    replay: () => engine?.replay(),
    stop: () => engine?.stop(),
    toggle: () => (engine?.active ? engine.stop() : engine?.start(0, false)),
  }

  function setCase(m: CaseMode) {
    ui.caseMode = m
    stage?.cutaway.setMode(m)
  }
  function setLook(l: LookId) {
    ui.look = l
    stage?.looks.set(l)
  }
  function setExplode(v: boolean) {
    ui.explode = v
    explode?.set(v)
  }
  function setTubes(v: boolean) {
    ui.tubes = v
    if (tubes) tubes.enabled = v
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
    e: () => setExplode(!ui.explode),
    t: () => tour.toggle(),
    arrowright: () => engine?.active && engine.next(),
    arrowleft: () => engine?.active && engine.prev(),
    escape: () => engine?.active && engine.stop(),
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
    if (engine?.active && (k === 'arrowright' || k === 'arrowleft')) e.preventDefault()
  }
  function onKeyUp(e: KeyboardEvent) {
    const k = e.key.toLowerCase()
    keys.get(k)?.()
    keys.delete(k)
  }
  /** `#tour-N` typed by hand, or back/forward: follow it */
  function onHashChange() {
    if (!engine) return
    const m = /^#tour(?:-(\d+))?$/.exec(location.hash)
    if (m) engine.start(m[1] ? Number(m[1]) - 1 : 0)
    else if (engine.active) engine.stop()
  }
  addEventListener('hashchange', onHashChange)
  addEventListener('keydown', onKeyDown)
  addEventListener('keyup', onKeyUp)

  onBeforeUnmount(() => {
    disposed = true
    removeEventListener('hashchange', onHashChange)
    removeEventListener('keydown', onKeyDown)
    removeEventListener('keyup', onKeyUp)
    off?.()
    picking?.dispose()
    flow?.dispose()
    tubes?.dispose()
    explode?.dispose()
    audio.dispose()
    fx?.dispose()
    engine?.dispose()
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
    tourUi,
    hasTour,
    tour,
    mount,
    setCase,
    setLook,
    setFlow,
    setExplode,
    setTubes,
    goView,
  }
}
