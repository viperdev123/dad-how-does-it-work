// Exploded view offsets, part spec lines and sound. Numbers come from spec.ts.
import type { PartDef } from '../../types'
import type { AudioParams } from '@/stage/audio'
import { accelG, cutSizeUm, flowLps, operating, type VacState } from './model'
import { NS } from './parts'
import { AUDIO, BIN, CYCLONE, EXPLODE, FAN, FILTERS, HOSE, INLET, PHYS, UNIT_MM } from './spec'

const S = `${NS}.spec`
const spec = (key: string, value: string) => ({ labelKey: `${S}.${key}`, value })
const mm = (units: number) => `${Math.round(units * UNIT_MM)} mm`

/** Sets `explode` and `specs` on the parts. */
export function decorateParts(parts: PartDef[]) {
  for (const p of parts) {
    const off = EXPLODE[p.id]
    if (off) p.explode = [...off]
    p.specs = specsOf(p.id)
  }
}

const rated: VacState = {
  level: '3',
  blocked: false,
  clog: 0,
  floor: 'hard',
  speed: 1,
  angle: 0,
  brush: 0,
  flow: 0,
  binFill: 0,
}

function specsOf(id: string): PartDef['specs'] {
  const q = operating(rated).q
  switch (id) {
    case 'hose':
      return [spec('diameter', mm(HOSE.r * 2))]
    case 'tangential-inlet':
      return [
        spec('diameter', mm(INLET.r * 2)),
        spec('speed', `${(q / PHYS.inletArea).toFixed(0)} m/s`),
      ]
    case 'dust-bin':
      return [spec('diameter', mm(BIN.outerR * 2))]
    case 'cyclone-cone':
      return [
        spec('diameter', mm(BIN.chamberR * 2)),
        spec('accel', `${Math.round(accelG(q))} g`),
        spec('cut', `${cutSizeUm(q).toFixed(1)} µm`),
      ]
    case 'vortex-finder':
      return [spec('diameter', mm(CYCLONE.finder.r * 2))]
    case 'pre-filter':
      return [spec('diameter', mm(FILTERS.pre.r * 2))]
    case 'hepa-filter':
      return [spec('diameter', mm(FILTERS.hepa.r * 2)), spec('hepa', '99.97 % @ 0.3 µm')]
    case 'impeller':
      return [spec('vanes', String(FAN.vanes)), spec('diameter', mm(FAN.r * 2))]
    case 'motor':
      return [spec('rpm', `${PHYS.maxRpm.toLocaleString('en-US')} rpm`)]
    case 'motor-shaft':
      return [spec('flow', `${(q * 1000).toFixed(0)} L/s`)]
    default:
      return undefined
  }
}

/** A whine that rises with the motor speed (and a bit more when nothing flows: no load), and the rush of air. */
export function audioParams(s: VacState): AudioParams {
  if (s.speed < 0.02) return {}
  const unloaded = 1 - Math.min(1, flowLps(s) / (PHYS.qRef * 1000))
  const freq = AUDIO.baseHz + AUDIO.spanHz * s.speed + 150 * unloaded * s.speed
  return {
    tones: [
      { freq, gain: AUDIO.whine * s.speed, harmonic2: true },
      { freq: freq * 0.5, gain: AUDIO.whine * 0.5 * s.speed },
    ],
    friction: Math.min(1, operating(s).q / PHYS.qRef) * AUDIO.whoosh,
  }
}
