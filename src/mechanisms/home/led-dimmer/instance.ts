import { reactive } from 'vue'
import type { MechanismInstance, StageContext } from '../../types'
import { buildLamp } from './build'
import { createControls, createReadouts, createShortcuts, createStatus } from './controls'
import { createAudio, decorateParts } from './extras'
import { step, createState, dadKey, flowSet, setScene } from './model'
import { NS } from './parts'
import { poseLamp } from './pose'
import { BULB_TYPES, MODEL, VIEWS, type BulbType, type DimMode } from './spec'
import { tour } from './tour'

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined)
const bool = (v: unknown) => (typeof v === 'boolean' ? v : undefined)
const mode = (v: unknown): DimMode | undefined => (v === 'phase' || v === 'pwm' ? v : undefined)
const bulb = (v: unknown): BulbType | undefined => BULB_TYPES.find((b) => b === v)

export function create(ctx: StageContext): MechanismInstance {
  const sc = buildLamp(ctx.looks)
  const state = reactive(createState())
  const api = { state, t: ctx.t, n: ctx.n }

  poseLamp(sc, state)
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
      // every change is a smooth one here, so instant and animated are the same
      setScene(state, {
        on: bool(patch.on),
        level: num(patch.level),
        mode: mode(patch.mode),
        bulb: bulb(patch.bulb),
        pwmHz: num(patch.pwmHz),
      })
    },
    update(dt) {
      step(state, dt)
      poseLamp(sc, state)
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
