import { reactive } from 'vue'
import type { MechanismInstance, StageContext } from '../../types'
import { buildGearbox } from './build'
import { createControls, createReadouts, createShortcuts, createStatus } from './controls'
import { advance, createState, dadKey, flowSet, requestGear as request, setGear } from './model'
import { NS } from './parts'
import { poseGearbox } from './pose'
import { audioParams, decorateParts, flowTubes } from './extras'
import { tour } from './tour'
import { GEAR_IDS, MODEL, VIEWS, type Gear } from './spec'

export function create(ctx: StageContext): MechanismInstance {
  const sc = buildGearbox(ctx.looks)
  const state = reactive(createState())
  const requestGear = (g: Gear) => request(state, g)
  const api = { state, requestGear, t: ctx.t, n: ctx.n }

  poseGearbox(sc, state)
  ctx.stage.scene.add(sc.root)
  decorateParts(sc.parts, sc.root)
  let prevGear = state.engaged
  let clicks = 0

  return {
    root: sc.root,
    parts: sc.parts,
    views: VIEWS.map((v) => ({
      id: v.id,
      labelKey: `${NS}.view.${v.id}`,
      position: [...v.position] as [number, number, number],
      target: [...v.target] as [number, number, number],
      tourOnly: 'tourOnly' in v,
    })),
    controls: createControls(api),
    readouts: createReadouts(api),
    shortcuts: createShortcuts(api),
    state: state as unknown as Record<string, unknown>,
    timeScale: MODEL.animDefault,
    tour,
    applyTourState(patch, instant) {
      if (typeof patch.rpm === 'number') state.rpm = patch.rpm
      if (typeof patch.hold === 'boolean') state.hold = patch.hold
      const g = patch.gear
      if (typeof g === 'string' && (g === 'N' || (GEAR_IDS as readonly string[]).includes(g))) {
        if (instant) setGear(state, g as Gear)
        else requestGear(g as Gear)
      }
    },
    update(dt) {
      // model time = scaled dt × timeBase so the default 0.5× animation speed matches the prototype
      advance(state, dt * MODEL.timeBase)
      poseGearbox(sc, state)
      if (state.engaged !== prevGear) {
        prevGear = state.engaged
        clicks++
      }
    },
    audio() {
      const c = clicks
      clicks = 0
      return audioParams(state, c)
    },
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
