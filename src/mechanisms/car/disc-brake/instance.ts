import { reactive } from 'vue'
import type { MechanismInstance, StageContext } from '../../types'
import { buildBrake } from './build'
import { createControls, createReadouts, createShortcuts, createStatus } from './controls'
import { advance, createState, dadKey, flowSet, setScene } from './model'
import { audioParams, decorateParts, flowTubes } from './extras'
import { NS } from './parts'
import { poseBrake } from './pose'
import { MODEL, VIEWS } from './spec'
import { tour } from './tour'

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined)

export function create(ctx: StageContext): MechanismInstance {
  const sc = buildBrake(ctx.looks)
  const state = reactive(createState())
  const api = { state, t: ctx.t, n: ctx.n }

  poseBrake(sc, state)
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
      if (instant) {
        setScene(state, {
          speed: num(patch.speed),
          cruise: num(patch.cruise),
          temp: num(patch.temp),
          force: num(patch.force),
          hold: typeof patch.hold === 'boolean' ? patch.hold : undefined,
        })
        return
      }
      if (typeof patch.hold === 'boolean') state.hold = patch.hold
      const force = num(patch.force)
      if (force !== undefined) state.force = force
      const cruise = num(patch.cruise)
      if (cruise !== undefined) state.cruise = cruise
    },
    update(dt) {
      advance(state, dt * MODEL.timeBase)
      poseBrake(sc, state)
    },
    audio: () => audioParams(state),
    flowTubes: flowTubes(),
    powerFlow: () => flowSet(state),
    status: createStatus(state),
    dadLine: () => `${NS}.dad.${dadKey(state)}`,
    dispose() {
      ctx.stage.scene.remove(sc.root)
      for (const geo of sc.geometries) geo.dispose()
    },
  }
}
