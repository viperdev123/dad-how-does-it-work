import { reactive } from 'vue'
import type { MechanismInstance, StageContext } from '../../types'
import { buildLock } from './build'
import { createControls, createReadouts, createShortcuts, createStatus } from './controls'
import { createAudio, decorateParts } from './extras'
import { advance, createState, dadKey, flowSet, setScene, type LockState, type Mode } from './model'
import { NS } from './parts'
import { poseLock } from './pose'
import { KEY_IDS, MODEL, VIEWS, type KeyId } from './spec'
import { tour } from './tour'

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined)
const bool = (v: unknown) => (typeof v === 'boolean' ? v : undefined)
const mode = (v: unknown): Mode | undefined => (v === 'key' || v === 'pick' ? v : undefined)
const keyId = (v: unknown): KeyId | undefined =>
  KEY_IDS.includes(v as KeyId) ? (v as KeyId) : undefined

export function create(ctx: StageContext): MechanismInstance {
  const sc = buildLock(ctx.looks)
  const state = reactive(createState())
  const api = { state: state as LockState, t: ctx.t, n: ctx.n }

  poseLock(sc, state)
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
          mode: mode(patch.mode),
          keyId: keyId(patch.keyId),
          insert: num(patch.insert),
          turn: num(patch.turn),
          openCmd: bool(patch.openCmd),
          pickPin: num(patch.pickPin),
          pickLift: num(patch.pickLift),
        })
        return
      }
      const m = mode(patch.mode)
      if (m !== undefined) state.mode = m
      const k = keyId(patch.keyId)
      if (k !== undefined) state.keyId = k
      for (const f of ['insert', 'turn', 'pickPin', 'pickLift'] as const) {
        const v = num(patch[f])
        if (v !== undefined) state[f] = v
      }
      const o = bool(patch.openCmd)
      if (o !== undefined) state.openCmd = o
    },
    update(dt) {
      advance(state, dt)
      poseLock(sc, state)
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
