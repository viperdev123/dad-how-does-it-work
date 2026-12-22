import { reactive } from 'vue'
import type { MechanismInstance, StageContext } from '../../types'
import { buildGearbox } from './build'
import { createControls, createReadouts, createShortcuts, createStatus } from './controls'
import { advance, createState, dadKey, flowSet, requestGear as request } from './model'
import { NS } from './parts'
import { poseGearbox } from './pose'
import { MODEL, VIEWS, type Gear } from './spec'

export function create(ctx: StageContext): MechanismInstance {
  const sc = buildGearbox(ctx.looks)
  const state = reactive(createState())
  const requestGear = (g: Gear) => request(state, g)
  const api = { state, requestGear, t: ctx.t, n: ctx.n }

  poseGearbox(sc, state)
  ctx.stage.scene.add(sc.root)

  return {
    root: sc.root,
    parts: sc.parts,
    views: VIEWS.map((v) => ({
      id: v.id,
      labelKey: `${NS}.view.${v.id}`,
      position: [...v.position] as [number, number, number],
      target: [...v.target] as [number, number, number],
    })),
    controls: createControls(api),
    readouts: createReadouts(api),
    shortcuts: createShortcuts(api),
    state: state as unknown as Record<string, unknown>,
    timeScale: MODEL.animDefault,
    update(dt) {
      // model time = scaled dt × timeBase so the default 0.5× animation speed matches the prototype
      advance(state, dt * MODEL.timeBase)
      poseGearbox(sc, state)
    },
    powerFlow: () => flowSet(state),
    status: createStatus(state),
    dadLine: () => `${NS}.dad.${dadKey(state)}`,
    dispose() {
      ctx.stage.scene.remove(sc.root)
      for (const geo of sc.geometries) geo.dispose()
    },
  }
}
