import { reactive } from 'vue'
import type { MechanismInstance, StageContext } from '../../types'
import { buildWatch } from './build'
import { createControls, createReadouts, createShortcuts, createStatus } from './controls'
import { createAudio, decorateParts } from './extras'
import { advance, createState, dadKey, flowSet, setScene, speedValue } from './model'
import { NS } from './parts'
import { poseWatch } from './pose'
import { SPEEDS, VIEWS } from './spec'
import { tour } from './tour'

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined)
const bool = (v: unknown) => (typeof v === 'boolean' ? v : undefined)
const speed = (v: unknown) =>
  typeof v === 'string' && (SPEEDS as readonly string[]).includes(v) ? v : undefined

export function create(ctx: StageContext): MechanismInstance {
  const sc = buildWatch(ctx.looks)
  const state = reactive(createState())
  const api = { state, t: ctx.t, n: ctx.n }

  poseWatch(sc, state)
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
    // the watch has its own time scale, so the central animation speed stays at real time
    timeScale: 1,
    tour,
    applyTourState(patch, instant) {
      const sp = speed(patch.speed)
      if (instant) {
        setScene(state, {
          running: bool(patch.running),
          winding: bool(patch.winding),
          speed: sp,
          bridges: bool(patch.bridges),
          turns: num(patch.turns),
          clock: num(patch.clock),
        })
        return
      }
      const running = bool(patch.running)
      if (running !== undefined) state.running = running
      const winding = bool(patch.winding)
      if (winding !== undefined) state.winding = winding
      const bridges = bool(patch.bridges)
      if (bridges !== undefined) state.bridges = bridges
      if (sp !== undefined) state.speed = sp
      const turns = num(patch.turns)
      if (turns !== undefined) state.turns = turns
    },
    update(dt) {
      advance(state, dt * speedValue(state))
      poseWatch(sc, state)
    },
    audio: createAudio(state),
    powerFlow: () => flowSet(state),
    status: createStatus(state),
    dadLine: () => `${NS}.dad.${dadKey(state)}`,
    dispose() {
      ctx.stage.scene.remove(sc.root)
      for (const geo of sc.geometries) geo.dispose()
    },
  }
}
