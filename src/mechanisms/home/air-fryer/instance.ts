import { reactive } from 'vue'
import type { MechanismInstance, StageContext } from '../../types'
import { buildFryer } from './build'
import { createControls, createReadouts, createShortcuts, createStatus } from './controls'
import { advance, createState, dadKey, flowSet, setScene } from './model'
import { createAudio, decorateParts, flowTubes } from './extras'
import { NS } from './parts'
import { poseFryer } from './pose'
import { MODEL, VIEWS } from './spec'
import { tour } from './tour'

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined)
const bool = (v: unknown) => (typeof v === 'boolean' ? v : undefined)

export function create(ctx: StageContext): MechanismInstance {
  const sc = buildFryer(ctx.looks)
  const state = reactive(createState())
  const api = { state, t: ctx.t, n: ctx.n }

  poseFryer(sc, state)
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
          running: bool(patch.running),
          setC: num(patch.setC),
          timerMin: num(patch.timerMin),
          basketIn: bool(patch.basketIn),
          airC: num(patch.airC),
          foodC: num(patch.foodC),
          dry: num(patch.dry),
          brown: num(patch.brown),
        })
        return
      }
      const running = bool(patch.running)
      if (running !== undefined) state.running = running
      const basketIn = bool(patch.basketIn)
      if (basketIn !== undefined) state.basketIn = basketIn
      const setC = num(patch.setC)
      if (setC !== undefined) state.setC = setC
      const timerMin = num(patch.timerMin)
      if (timerMin !== undefined) state.timerMin = timerMin
    },
    update(dt) {
      advance(state, dt * MODEL.timeBase)
      poseFryer(sc, state)
    },
    audio: createAudio(state),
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
