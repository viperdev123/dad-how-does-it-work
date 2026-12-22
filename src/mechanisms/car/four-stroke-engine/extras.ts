// Exploded view offsets, part spec lines, the gas-path tubes and sound. Numbers come from spec.ts.
import type { PartDef } from '../../types'
import type { AudioParams } from '@/stage/audio'
import type { FlowTube } from '@/stage/tubeFlow'
import { isMoving, type EngineState } from './model'
import { NS } from './parts'
import {
  AUDIO,
  BELT,
  DIMS,
  DISPLACEMENT,
  ENGINE,
  EXPLODE,
  STROKE,
  TIMING,
  UNIT_MM,
  VALVE,
  CAM,
  CYCLE_DEG,
  STROKE_DEG,
} from './spec'

/** the exhaust valve opens this many degrees before the bottom of the power stroke */
const EXHAUST_BBDC = 3 * STROKE_DEG - TIMING.exhaust.open

const S = `${NS}.spec`
const spec = (key: string, value: string) => ({ labelKey: `${S}.${key}`, value })
const mm = (u: number) => `${Math.round(u * UNIT_MM)} mm`
const cc = (u3: number) => `${Math.round((u3 * UNIT_MM ** 3) / 1000)} cc`

/** Sets `explode` and `specs` on the parts. */
export function decorateParts(parts: PartDef[]) {
  for (const p of parts) {
    const off = EXPLODE[p.id]
    if (off) p.explode = [...off]
    p.specs = specsOf(p.id)
  }
}

function specsOf(id: string): PartDef['specs'] {
  switch (id) {
    case 'cylinder':
      return [
        spec('bore', mm(ENGINE.bore)),
        spec('stroke', mm(STROKE)),
        spec('displacement', cc(DISPLACEMENT)),
      ]
    case 'piston':
      return [
        spec('bore', mm(ENGINE.bore)),
        spec('ratio', `${ENGINE.compressionRatio} : 1`),
        spec('rings', String(DIMS.piston.rings.length)),
      ]
    case 'connecting-rod':
      return [spec('length', mm(ENGINE.rodLen))]
    case 'crankshaft':
      return [spec('throw', mm(ENGINE.crankR))]
    case 'intake-valve':
      return [spec('opensBefore', `${CYCLE_DEG - TIMING.intake.open}°`), spec('lift', mm(CAM.lift))]
    case 'exhaust-valve':
      return [spec('opensBefore', `${EXHAUST_BBDC}°`), spec('lift', mm(CAM.lift))]
    case 'intake-camshaft':
    case 'exhaust-camshaft':
      return [spec('camRatio', '1 : 2'), spec('lift', mm(CAM.lift))]
    case 'crank-sprocket':
      return [spec('teeth', String(BELT.crankTeeth))]
    case 'timing-belt':
      return [spec('teeth', `${BELT.crankTeeth} → ${BELT.camTeeth}`)]
    case 'spark-plug':
      return [spec('advance', `${CYCLE_DEG / 2 - TIMING.spark}°`)]
    case 'cylinder-head':
      return [spec('valves', '2'), spec('seat', mm(VALVE.seatR * 2))]
    default:
      return undefined
  }
}

/** Where the air and the exhaust gas travel, shown while the valve is open. */
export function flowTubes(): FlowTube[] {
  const xyz = (p: readonly number[]) => [p[0], p[1], 0] as [number, number, number]
  const ip = DIMS.intake.points
  const ep = DIMS.exhaust.points
  const m = DIMS.exhaust.muffler
  return [
    {
      id: 'tube-intake',
      points: [[DIMS.filter.x0 + DIMS.filter.inset, ip[1][1]], ip[2], ip[1], ip[0]].map(xyz),
      when: (on) => on.has('intake'),
    },
    {
      id: 'tube-exhaust',
      points: [...ep, [m.x1, m.y]].map(xyz),
      when: (on) => on.has('exhaust'),
    },
  ]
}

/** The engine note while the crank is turning. */
export function audioParams(s: EngineState): AudioParams {
  if (!isMoving(s)) return {}
  return { engine: { rpm: s.rpm, load: Math.max(AUDIO.loadMin, 1 - s.throttle / 100) } }
}
