import { reactive } from 'vue'
import type { MechanismInstance, StageContext } from '../../types'
import { buildEngine } from './build'
import { createControls, createReadouts, createShortcuts, createStatus } from './controls'
import { advance, createState, dadKey, flowSet, setScene } from './model'
import { audioParams, decorateParts, flowTubes } from './extras'
import { NS } from './parts'
import { poseEngine } from './pose'
import { MODEL, VIEWS } from './spec'
import { tour } from './tour'

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined)
const bool = (v: unknown) => (typeof v === 'boolean' ? v : undefined)

export function create(ctx: StageContext): MechanismInstance {
  const sc = buildEngine(ctx.looks)
  const state = reactive(createState())
  const api = { state, t: ctx.t, n: ctx.n }

  poseEngine(sc, state, ctx.stage)
  ctx.stage.scene.add(sc.root)
  decorateParts(sc.parts)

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
      const patchState = {
        throttle: num(patch.throttle),
        highlightBypass: bool(patch.highlightBypass),
        showAirflow: bool(patch.showAirflow),
      }
      if (instant) {
        setScene(state, patchState)
        return
      }
      // animated: the lever moves and the spools follow with their own lag
      if (patchState.throttle !== undefined) state.throttle = patchState.throttle
      if (patchState.highlightBypass !== undefined)
        state.highlightBypass = patchState.highlightBypass
      if (patchState.showAirflow !== undefined) state.showAirflow = patchState.showAirflow
    },
    update(dt) {
      advance(state, dt * MODEL.timeBase)
      poseEngine(sc, state, ctx.stage)
    },
    audio: () => audioParams(state),
    flowTubes: flowTubes(),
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
