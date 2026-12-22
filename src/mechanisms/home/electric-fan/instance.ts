import { reactive } from 'vue'
import type { MechanismInstance, StageContext } from '../../types'
import { buildFan } from './build'
import { createControls, createReadouts, createShortcuts, createStatus } from './controls'
import { advance, createState, dadKey, flowSet, setScene } from './model'
import { audioParams, decorateParts } from './extras'
import { NS } from './parts'
import { poseFan } from './pose'
import { MODEL, VIEWS } from './spec'
import { tour } from './tour'

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined)
const text = (v: unknown) =>
  typeof v === 'string' || typeof v === 'number' ? String(v) : undefined

export function create(ctx: StageContext): MechanismInstance {
  const sc = buildFan(ctx.looks)
  const state = reactive(createState())
  const api = { state, t: ctx.t, n: ctx.n }

  poseFan(sc, state)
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
          level: text(patch.level),
          oscillate: typeof patch.oscillate === 'boolean' ? patch.oscillate : undefined,
          tilt: num(patch.tilt),
        })
        return
      }
      const level = text(patch.level)
      if (level !== undefined) state.level = level
      if (typeof patch.oscillate === 'boolean') state.oscillate = patch.oscillate
      const tilt = num(patch.tilt)
      if (tilt !== undefined) state.tilt = tilt
    },
    update(dt) {
      advance(state, dt * MODEL.timeBase)
      poseFan(sc, state)
    },
    audio: () => audioParams(state),
    powerFlow: () => flowSet(state),
    status: createStatus(state),
    dadLine: () => `${NS}.dad.${dadKey(state)}`,
    dispose() {
      ctx.stage.scene.remove(sc.root)
      for (const geo of sc.geometries) geo.dispose()
      for (const m of sc.extraMaterials) m.dispose()
    },
  }
}
