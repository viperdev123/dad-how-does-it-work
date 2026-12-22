import { reactive } from 'vue'
import type { MechanismInstance, StageContext } from '../../types'
import { buildShock } from './build'
import { createControls, createReadouts, createShortcuts, createStatus } from './controls'
import {
  ROAD_TYPES,
  SETTINGS,
  advance,
  approach,
  createState,
  dadKey,
  flowSet,
  setScene,
  type RoadType,
  type Setting,
} from './model'
import { createAudio, decorateParts } from './extras'
import { NS } from './parts'
import { poseShock } from './pose'
import { MODEL, VIEWS } from './spec'
import { tour } from './tour'

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined)
const bool = (v: unknown) => (typeof v === 'boolean' ? v : undefined)
const road = (v: unknown) => ROAD_TYPES.find((r) => r === v) as RoadType | undefined
const setting = (v: unknown) => SETTINGS.find((r) => r === v) as Setting | undefined

export function create(ctx: StageContext): MechanismInstance {
  const sc = buildShock(ctx.looks)
  const state = reactive(createState())
  const api = { state, t: ctx.t, n: ctx.n }

  poseShock(sc, state)
  ctx.stage.scene.add(sc.root)
  decorateParts(sc.parts)
  let lastRoad = state.roadType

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
          roadType: road(patch.roadType),
          speedKmh: num(patch.speedKmh),
          damperOn: bool(patch.damperOn),
          setting: setting(patch.setting),
          preload: num(patch.preload),
          lead: num(patch.lead),
          kickMm: num(patch.kickMm),
        })
        lastRoad = state.roadType
        return
      }
      const r = road(patch.roadType)
      if (r !== undefined) state.roadType = r
      const on = bool(patch.damperOn)
      if (on !== undefined) state.damperOn = on
      const st = setting(patch.setting)
      if (st !== undefined) state.setting = st
      const speed = num(patch.speedKmh)
      if (speed !== undefined) state.speedKmh = speed
      const preload = num(patch.preload)
      if (preload !== undefined) state.preload = preload
    },
    update(dt) {
      // a new road type starts with its first bump a moment away
      if (state.roadType !== lastRoad) {
        lastRoad = state.roadType
        approach(state)
      }
      advance(state, dt * MODEL.timeBase)
      poseShock(sc, state)
    },
    audio: createAudio(state),
    powerFlow: () => flowSet(state),
    status: createStatus(state),
    dadLine: () => `${NS}.dad.${dadKey(state)}`,
    dispose() {
      ctx.stage.scene.remove(sc.root)
      for (const geo of sc.geometries) geo.dispose()
      for (const m of sc.instanced) m.dispose()
    },
  }
}
