import { reactive } from 'vue'
import type { MechanismInstance, StageContext } from '../../types'
import { buildDispenser } from './build'
import { createControls, createReadouts, createShortcuts, createStatus } from './controls'
import { createAudio, decorateParts } from './extras'
import { advance, createState, dadKey, flowSet, setScene } from './model'
import { NS } from './parts'
import { poseDispenser } from './pose'
import { MODEL, VIEWS } from './spec'
import { tour } from './tour'

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined)
const bool = (v: unknown) => (typeof v === 'boolean' ? v : undefined)

export function create(ctx: StageContext): MechanismInstance {
  const sc = buildDispenser(ctx.looks)
  const state = reactive(createState())
  const api = { state, t: ctx.t, n: ctx.n }

  poseDispenser(sc, state)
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
          ambientC: num(patch.ambientC),
          hotC: num(patch.hotC),
          coldC: num(patch.coldC),
          bottleL: num(patch.bottleL),
          coldOpen: bool(patch.coldOpen),
          hotOpen: bool(patch.hotOpen),
          lockReleased: bool(patch.lockReleased),
          stuck: bool(patch.stuck),
        })
        return
      }
      for (const key of ['coldOpen', 'hotOpen', 'lockReleased', 'stuck'] as const) {
        const v = bool(patch[key])
        if (v !== undefined) state[key] = v
      }
      const ambient = num(patch.ambientC)
      if (ambient !== undefined) state.ambientC = ambient
    },
    update(dt) {
      advance(state, dt * MODEL.timeBase)
      poseDispenser(sc, state)
    },
    audio: createAudio(state),
    powerFlow: () => flowSet(state),
    status: createStatus(state),
    dadLine: () => `${NS}.dad.${dadKey(state)}`,
    dispose() {
      ctx.stage.scene.remove(sc.root)
      sc.dispose()
    },
  }
}
