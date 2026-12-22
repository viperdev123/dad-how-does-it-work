// Exploded view offsets, part spec lines and sound. Numbers come from spec.ts.
import type { PartDef } from '../../types'
import type { AudioParams } from '@/stage/audio'
import { FINAL_RATIO, RATIO_LAUNCH, RATIO_TOP, SHOE_SPRING_N, type CvtState } from './model'
import { NS } from './parts'
import { AUDIO, BELT, CLUTCH, EXPLODE, GEARS, ROLLER } from './spec'

const S = `${NS}.spec`
const spec = (key: string, value: string) => ({ labelKey: `${S}.${key}`, value })

export function decorateParts(parts: PartDef[]) {
  for (const p of parts) {
    const off = EXPLODE[p.id]
    if (off) p.explode = [...off]
    p.specs = specsOf(p.id)
  }
}

function specsOf(id: string): PartDef['specs'] {
  switch (id) {
    case 'weight-rollers':
      return [
        spec('count', String(ROLLER.count)),
        spec('mass', `${(ROLLER.massKg * 1000).toFixed(1)} g`),
      ]
    case 'drive-belt':
      return [spec('width', `${BELT.width} mm`), spec('angle', `${BELT.faceHalfAngleDeg * 2}°`)]
    case 'drive-sliding-face':
    case 'drive-fixed-face':
      return [spec('range', `${BELT.driveMin}–${BELT.driveMax} mm`)]
    case 'driven-sliding-face':
    case 'driven-fixed-face':
      return [spec('ratio', `${RATIO_LAUNCH.toFixed(1)} → ${RATIO_TOP.toFixed(2)}`)]
    case 'clutch-shoes':
      return [
        spec('shoes', String(CLUTCH.shoes)),
        spec('engage', `${CLUTCH.engageRpm} rpm`),
        spec('spring', `${Math.round(SHOE_SPRING_N)} N`),
      ]
    case 'reduction-pinion':
      return [spec('teeth', `${GEARS.z1} : ${GEARS.z2}`)]
    case 'counter-pinion':
      return [spec('teeth', `${GEARS.z3} : ${GEARS.z4}`)]
    case 'wheel-gear':
      return [spec('final', `${FINAL_RATIO.toFixed(2)} : 1`)]
    default:
      return undefined
  }
}

/** The engine note; the clutch is never "pressed", so load stays 0. */
export function audioParams(s: CvtState): AudioParams {
  return { engine: { rpm: s.rpm, load: AUDIO.engineLoad } }
}
