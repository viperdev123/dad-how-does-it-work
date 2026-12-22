import { reactive } from 'vue'
import type { MechanismInstance, StageContext } from '../../types'
import { buildBloodPressure } from './build'
import { createControls, createReadouts, createShortcuts, createStatus } from './controls'
import { createAudio, decorateParts, flowTubes } from './extras'
import { advance, createState, dadKey, flowSet, setScene } from './model'
import { NS } from './parts'
import { createPoser } from './pose'
import { MODEL, VIEWS } from './spec'
import { tour } from './tour'

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined)
const bool = (v: unknown) => (typeof v === 'boolean' ? v : undefined)

export function create(ctx: StageContext): MechanismInstance {
  const sc = buildBloodPressure(ctx.looks)
  const state = reactive(createState())
  const api = { state, t: ctx.t, n: ctx.n }
  const poser = createPoser(sc)

  poser.update(state)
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
          sbp: num(patch.sbp),
          dbp: num(patch.dbp),
          hr: num(patch.hr),
          tight: num(patch.tight),
          cuffP: num(patch.cuffP),
          inflating: bool(patch.inflating),
          running: bool(patch.running),
        })
        poser.invalidate()
        return
      }
      const running = bool(patch.running)
      if (running !== undefined) state.running = running
      for (const key of ['sbp', 'dbp', 'hr', 'tight'] as const) {
        const v = num(patch[key])
        if (v !== undefined) state[key] = v
      }
    },
    update(dt) {
      advance(state, dt)
      poser.update(state)
    },
    audio: createAudio(state),
    flowTubes: flowTubes(),
    powerFlow: () => flowSet(state),
    status: createStatus(state),
    dadLine: () => `${NS}.dad.${dadKey(state)}`,
    dispose() {
      ctx.stage.scene.remove(sc.root)
      for (const geo of sc.geometries) geo.dispose()
      for (const m of sc.instanced) m.dispose()
    },
  }
}
