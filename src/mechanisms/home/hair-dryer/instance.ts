import { reactive } from 'vue'
import type { MechanismInstance, StageContext } from '../../types'
import { buildDryer } from './build'
import { createControls, createReadouts, createShortcuts, createStatus } from './controls'
import { advance, createState, dadKey, flowSet, setScene } from './model'
import { createAudio, decorateParts } from './extras'
import { NS } from './parts'
import { poseDryer } from './pose'
import { MODEL, VIEWS } from './spec'
import { tour } from './tour'

const bool = (v: unknown) => (typeof v === 'boolean' ? v : undefined)
const text = (v: unknown) =>
  typeof v === 'string' || typeof v === 'number' ? String(v) : undefined

export function create(ctx: StageContext): MechanismInstance {
  const sc = buildDryer(ctx.looks)
  const state = reactive(createState())
  const api = { state, t: ctx.t, n: ctx.n }

  poseDryer(sc, state)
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
      const p = {
        speed: text(patch.speed),
        heat: text(patch.heat),
        cool: bool(patch.cool),
        blocked: bool(patch.blocked),
      }
      if (instant) {
        setScene(state, p)
        poseDryer(sc, state)
        return
      }
      if (p.speed !== undefined) state.speed = p.speed
      if (p.heat !== undefined) state.heat = p.heat
      if (p.cool !== undefined) state.cool = p.cool
      if (p.blocked !== undefined) state.blocked = p.blocked
    },
    update(dt) {
      const h = dt * MODEL.timeBase
      advance(state, h)
      poseDryer(sc, state, h)
    },
    audio: createAudio(state),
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
