import { reactive } from 'vue'
import type { MechanismInstance, StageContext } from '../../types'
import { buildWasher } from './build'
import { createControls, createReadouts, createShortcuts, createStatus } from './controls'
import { advance, createState, dadKey, flowSet, setScene, type Phase } from './model'
import { createAudio, decorateParts, flowTubes } from './extras'
import { NS } from './parts'
import { poseWasher } from './pose'
import { MODEL, PROGRAM_IDS, VIEWS, type ProgramId } from './spec'
import { tour } from './tour'

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined)
const bool = (v: unknown) => (typeof v === 'boolean' ? v : undefined)
const program = (v: unknown) =>
  PROGRAM_IDS.includes(v as ProgramId) ? (v as ProgramId) : undefined
const phase = (v: unknown) => (typeof v === 'string' ? (v as Phase) : undefined)

export function create(ctx: StageContext): MechanismInstance {
  const sc = buildWasher(ctx.looks)
  const state = reactive(createState())
  const api = { state, t: ctx.t, n: ctx.n }

  poseWasher(sc, state)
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
          running: bool(patch.running),
          program: program(patch.program),
          loadKg: num(patch.loadKg),
          spinRpm: num(patch.spinRpm),
          unbalanced: bool(patch.unbalanced),
          phase: phase(patch.phase),
          level: num(patch.level),
          rpm: num(patch.rpm),
          w: num(patch.w),
          tempC: num(patch.tempC),
        })
        return
      }
      const running = bool(patch.running)
      if (running !== undefined) state.running = running
      const p = program(patch.program)
      if (p !== undefined) state.program = p
      const loadKg = num(patch.loadKg)
      if (loadKg !== undefined) state.loadKg = loadKg
      const spinRpm = num(patch.spinRpm)
      if (spinRpm !== undefined) state.spinRpm = spinRpm
      const unbalanced = bool(patch.unbalanced)
      if (unbalanced !== undefined) state.unbalanced = unbalanced
    },
    update(dt) {
      advance(state, dt * MODEL.timeBase)
      poseWasher(sc, state)
    },
    audio: createAudio(state),
    flowTubes: flowTubes(),
    powerFlow: () => flowSet(state),
    status: createStatus(state),
    dadLine: () => `${NS}.dad.${dadKey(state)}`,
    dispose() {
      ctx.stage.scene.remove(sc.root)
      for (const geo of sc.geometries) geo.dispose()
      sc.water.geometry.dispose()
      for (const m of sc.instanced) m.dispose()
    },
  }
}
