import { reactive } from 'vue'
import type { MechanismInstance, StageContext } from '../../types'
import { buildVacuum } from './build'
import { createControls, createReadouts, createShortcuts, createStatus } from './controls'
import { audioParams, decorateParts } from './extras'
import { advance, createState, dadKey, flowSet, setScene } from './model'
import { NS } from './parts'
import { createPath } from './path'
import { createPoseState, poseVac } from './pose'
import { MODEL, VIEWS } from './spec'
import { tour } from './tour'

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined)
const text = (v: unknown) =>
  typeof v === 'string' || typeof v === 'number' ? String(v) : undefined

export function create(ctx: StageContext): MechanismInstance {
  const sc = buildVacuum(ctx.looks)
  const state = reactive(createState())
  const api = { state, t: ctx.t, n: ctx.n }
  const ps = createPoseState(sc, createPath())
  const studio = () => ctx.looks.look === 'studio'

  poseVac(sc, ps, state, studio())
  ctx.stage.scene.add(sc.root)
  decorateParts(sc.parts)

  // the air and dust are cut with the case, so they do not float where the front half used to be
  let cutMode: string | null = null
  const syncClip = () => {
    const cut = ctx.stage.cutaway.mode === 'cut'
    const key = cut ? 'cut' : 'off'
    if (key === cutMode) return
    cutMode = key
    for (const m of sc.extraMaterials) {
      m.clippingPlanes = cut ? [ctx.stage.cutaway.plane] : []
      m.needsUpdate = true
    }
  }
  syncClip()

  return {
    root: sc.root,
    parts: sc.parts,
    views: VIEWS.map((v) => ({
      id: v.id,
      labelKey: `${NS}.view.${v.id}`,
      position: [...v.position] as [number, number, number],
      target: [...v.target] as [number, number, number],
    })),
    controls: createControls(),
    readouts: createReadouts(api),
    shortcuts: createShortcuts(state),
    state: state as unknown as Record<string, unknown>,
    timeScale: MODEL.animDefault,
    tour,
    applyTourState(patch, instant) {
      const level = text(patch.level)
      const floor = text(patch.floor)
      const next = {
        level,
        floor,
        blocked: typeof patch.blocked === 'boolean' ? patch.blocked : undefined,
        clog: num(patch.clog),
        binFill: num(patch.binFill),
      }
      if (instant) {
        setScene(state, next)
        return
      }
      if (next.level !== undefined) state.level = next.level
      if (next.floor !== undefined) state.floor = next.floor
      if (next.blocked !== undefined) state.blocked = next.blocked
      if (next.clog !== undefined) state.clog = next.clog
      if (next.binFill !== undefined) state.binFill = next.binFill
    },
    update(dt) {
      advance(state, dt * MODEL.timeBase)
      syncClip()
      poseVac(sc, ps, state, studio())
    },
    audio: () => audioParams(state),
    powerFlow: () => flowSet(state),
    status: createStatus(state),
    dadLine: () => `${NS}.dad.${dadKey(state)}`,
    dispose() {
      ctx.stage.scene.remove(sc.root)
      for (const geo of sc.geometries) geo.dispose()
      for (const m of sc.extraMaterials) m.dispose()
    },
  }
}
