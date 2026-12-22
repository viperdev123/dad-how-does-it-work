import { reactive } from 'vue'
import type { MechanismInstance, StageContext } from '../../types'
import { buildCooker } from './build'
import { createControls, createReadouts, createShortcuts, createStatus } from './controls'
import { createAudio, decorateParts, flowTubes } from './extras'
import { advance, createState, dadKey, flowSet, setScene } from './model'
import { NS } from './parts'
import { poseCooker } from './pose'
import { MODEL, VIEWS } from './spec'
import { tour } from './tour'

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined)
const bool = (v: unknown) => (typeof v === 'boolean' ? v : undefined)

export function create(ctx: StageContext): MechanismInstance {
  const sc = buildCooker(ctx.looks)
  const state = reactive(createState())
  const api = { state, t: ctx.t, n: ctx.n }

  poseCooker(sc, state)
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
          waterG: num(patch.waterG),
          riceG: num(patch.riceG),
          cook: bool(patch.cook),
          lidOpen: bool(patch.lidOpen),
          tempC: num(patch.tempC),
          absorb: num(patch.absorb),
          gel: num(patch.gel),
          freeG: num(patch.freeG),
          warm: bool(patch.warm),
        })
        return
      }
      const cook = bool(patch.cook)
      if (cook !== undefined) state.cook = cook
      const lidOpen = bool(patch.lidOpen)
      if (lidOpen !== undefined) state.lidOpen = lidOpen
    },
    update(dt) {
      advance(state, dt * MODEL.timeBase)
      poseCooker(sc, state)
    },
    audio: createAudio(state),
    flowTubes: flowTubes(),
    powerFlow: () => flowSet(state),
    status: createStatus(state),
    dadLine: () => `${NS}.dad.${dadKey(state)}`,
    dispose() {
      ctx.stage.scene.remove(sc.root)
      sc.grains.dispose()
      sc.steam.dispose()
      for (const geo of sc.geometries) geo.dispose()
    },
  }
}
