import { reactive } from 'vue'
import type { MechanismInstance, StageContext } from '../../types'
import { buildEngine } from './build'
import { createControls, createReadouts, createShortcuts, createStatus } from './controls'
import { audioParams, decorateParts, flowTubes } from './extras'
import { advance, createState, dadKey, flowSet, setScene, type RunMode } from './model'
import { NS } from './parts'
import { poseEngine } from './pose'
import { MODEL, VIEWS } from './spec'
import { tour } from './tour'

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined)
const mode = (v: unknown): RunMode | undefined => (v === 'run' || v === 'step' ? v : undefined)

export function create(ctx: StageContext): MechanismInstance {
  const sc = buildEngine(ctx.looks)
  const state = reactive(createState())
  const api = { state, t: ctx.t, n: ctx.n }

  poseEngine(sc, state)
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
    applyTourState(patch) {
      setScene(state, {
        rpm: num(patch.rpm),
        throttle: num(patch.throttle),
        ignition: typeof patch.ignition === 'boolean' ? patch.ignition : undefined,
        mode: mode(patch.mode),
        angle: num(patch.angle),
        stepLeft: num(patch.stepLeft),
      })
    },
    update(dt) {
      advance(state, dt * MODEL.timeBase)
      poseEngine(sc, state)
    },
    audio: () => audioParams(state),
    flowTubes: flowTubes(),
    powerFlow: () => flowSet(state),
    status: createStatus(state),
    dadLine: () => `${NS}.dad.${dadKey(state)}`,
    dispose() {
      ctx.stage.scene.remove(sc.root)
      for (const geo of sc.geometries) geo.dispose()
      sc.belt.teeth.dispose()
    },
  }
}
