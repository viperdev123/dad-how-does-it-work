import { reactive } from 'vue'
import type { MechanismInstance, StageContext } from '../../types'
import { buildAc } from './build'
import { createControls, createReadouts, createShortcuts, createStatus } from './controls'
import { advance, createState, dadKey, flowSet, setScene } from './model'
import { audioParams, decorateParts, flowTubes } from './extras'
import { NS } from './parts'
import { poseAc } from './pose'
import { MODEL, VIEWS } from './spec'
import { tour } from './tour'

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined)
const bool = (v: unknown) => (typeof v === 'boolean' ? v : undefined)
const str = (v: unknown) => (typeof v === 'string' ? v : undefined)

export function create(ctx: StageContext): MechanismInstance {
  const sc = buildAc(ctx.looks)
  const state = reactive(createState())
  const api = { state, t: ctx.t, n: ctx.n }

  poseAc(sc, state)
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
          power: bool(patch.power),
          setTemp: num(patch.setTemp),
          outTemp: num(patch.outTemp),
          fan: str(patch.fan),
          roomTemp: num(patch.roomTemp),
          compOn: bool(patch.compOn),
        })
        return
      }
      const power = bool(patch.power)
      if (power !== undefined) state.power = power
      const setTemp = num(patch.setTemp)
      if (setTemp !== undefined) state.setTemp = setTemp
      const outTemp = num(patch.outTemp)
      if (outTemp !== undefined) state.outTemp = outTemp
      const fan = str(patch.fan)
      if (fan !== undefined) state.fan = fan
    },
    update(dt) {
      advance(state, dt * MODEL.timeBase, dt)
      poseAc(sc, state)
    },
    audio() {
      const clicks = state.clicks
      state.clicks = 0
      return audioParams(state, clicks)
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
