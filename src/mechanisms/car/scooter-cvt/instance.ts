import { reactive } from 'vue'
import type { MechanismInstance, StageContext } from '../../types'
import { buildCvt } from './build'
import { createControls, createReadouts, createShortcuts, createStatus } from './controls'
import { audioParams, decorateParts } from './extras'
import { advance, createState, dadKey, flowSet, setScene } from './model'
import { NS } from './parts'
import { poseCvt } from './pose'
import { MODEL, VIEWS } from './spec'
import { tour } from './tour'

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined)

export function create(ctx: StageContext): MechanismInstance {
  const sc = buildCvt(ctx.looks)
  const state = reactive(createState())
  const api = { state, t: ctx.t, n: ctx.n }

  poseCvt(sc, state)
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
      const boost = typeof patch.boost === 'boolean' ? patch.boost : undefined
      if (instant) {
        setScene(state, {
          speed: num(patch.speed),
          throttle: num(patch.throttle),
          slope: num(patch.slope),
          boost,
        })
        return
      }
      if (boost !== undefined) state.boost = boost
      const thr = num(patch.throttle)
      if (thr !== undefined) state.throttle = thr
      const slope = num(patch.slope)
      if (slope !== undefined) state.slope = slope
    },
    update(dt) {
      advance(state, dt * MODEL.timeBase)
      poseCvt(sc, state)
    },
    audio: () => audioParams(state),
    powerFlow: () => flowSet(state),
    status: createStatus(state),
    dadLine: () => `${NS}.dad.${dadKey(state)}`,
    dispose() {
      ctx.stage.scene.remove(sc.root)
      for (const geo of sc.geometries) geo.dispose()
      sc.rollers.dispose()
      sc.belt.cogs.dispose()
    },
  }
}
