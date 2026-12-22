import { reactive } from 'vue'
import type { MechanismInstance, StageContext } from '../../types'
import { buildHeater } from './build'
import { createControls, createReadouts, createShortcuts, createStatus } from './controls'
import { advance, createState, dadKey, flowSet, setScene, type ScenePatch } from './model'
import { audioParams, decorateParts, flowTubes } from './extras'
import { NS } from './parts'
import { poseHeater } from './pose'
import { MODEL, VIEWS } from './spec'
import { tour } from './tour'

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined)
const bool = (v: unknown) => (typeof v === 'boolean' ? v : undefined)
const str = (v: unknown) => (typeof v === 'string' ? v : undefined)

export function create(ctx: StageContext): MechanismInstance {
  const sc = buildHeater(ctx.looks)
  const state = reactive(createState())
  const api = { state, t: ctx.t, n: ctx.n }

  poseHeater(sc, state)
  ctx.stage.scene.add(sc.root)
  decorateParts(sc.parts)

  const patchOf = (p: Record<string, unknown>): ScenePatch => ({
    tap: num(p.tap),
    knob: str(p.knob),
    inletTemp: num(p.inletTemp),
    elcbOn: bool(p.elcbOn),
    earthed: bool(p.earthed),
    fault: bool(p.fault),
    jammed: bool(p.jammed),
    testHeld: bool(p.testHeld),
  })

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
        setScene(state, patchOf(patch))
        return
      }
      const p = patchOf(patch)
      for (const [key, value] of Object.entries(p)) {
        if (value !== undefined) (state as unknown as Record<string, unknown>)[key] = value
      }
    },
    update(dt) {
      advance(state, dt * MODEL.timeBase, dt)
      poseHeater(sc, state)
    },
    audio() {
      const clicks = state.clicks
      state.clicks = 0
      return audioParams(state, clicks)
    },
    flowTubes: flowTubes(),
    powerFlow: () => flowSet(state),
    status: createStatus(state),
    dadLine: () => `${NS}.dad.${dadKey(state)}`,
    dispose() {
      ctx.stage.scene.remove(sc.root)
      for (const geo of sc.geometries) geo.dispose()
      sc.drops.dispose()
    },
  }
}
