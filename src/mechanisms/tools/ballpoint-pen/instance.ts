import { reactive } from 'vue'
import type { MechanismInstance, StageContext } from '../../types'
import { buildPen } from './build'
import { createControls, createReadouts, createShortcuts, createStatus } from './controls'
import { createAudio, decorateParts } from './extras'
import { advance, createState, dadKey, setScene, type PenKind } from './model'
import { NS } from './parts'
import { posePen } from './pose'
import { MODEL, VIEWS } from './spec'
import { tour } from './tour'

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined)
const bool = (v: unknown) => (typeof v === 'boolean' ? v : undefined)
const PENS: readonly string[] = [
  'retracted',
  'locked',
  'bottom-from-retracted',
  'bottom-from-locked',
]
const pen = (v: unknown) => (typeof v === 'string' && PENS.includes(v) ? (v as PenKind) : undefined)

export function create(ctx: StageContext): MechanismInstance {
  const sc = buildPen(ctx.looks)
  const state = reactive(createState())
  const api = { state, t: ctx.t, n: ctx.n }

  posePen(sc, state)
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
          pen: pen(patch.pen),
          write: num(patch.write),
          pressing: bool(patch.pressing),
          slow: bool(patch.slow),
        })
        return
      }
      const pressing = bool(patch.pressing)
      if (pressing !== undefined) state.pressing = pressing
      const write = num(patch.write)
      if (write !== undefined) state.write = write
      const slow = bool(patch.slow)
      if (slow !== undefined) state.slow = slow
    },
    update(dt) {
      advance(state, dt)
      posePen(sc, state)
    },
    audio: createAudio(state),
    status: createStatus(state),
    dadLine: () => `${NS}.dad.${dadKey(state)}`,
    dispose() {
      ctx.stage.scene.remove(sc.root)
      for (const geo of sc.geometries) geo.dispose()
      for (const mesh of sc.instanced) mesh.dispose()
    },
  }
}
