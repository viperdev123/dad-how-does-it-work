// Exploded view offsets, part spec lines and sound. Numbers come from spec.ts.
import type { PartDef } from '../../types'
import type { AudioParams } from '@/stage/audio'
import { airflow, equilibriumOmega, reduction, rpmOf, slipPct, type FanState } from './model'
import { NS } from './parts'
import { AUDIO, DIMS, EXPLODE, MODEL, OSC, PHYS, UNIT_MM } from './spec'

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

function specsOf(id: string): PartDef['specs'] {
  switch (id) {
    case 'fan-blades':
      return [
        spec('count', String(DIMS.blades.count)),
        spec('diameter', mm(DIMS.blades.R * 2)),
        spec('pitch', `${PHYS.bladePitchDeg}°`),
      ]
    case 'stator-coils':
      return [
        spec(
          'taps',
          PHYS.taps
            .slice(1)
            .map((v) => `${Math.round(v * 100)}%`)
            .join(' / '),
        ),
      ]
    case 'stator':
      return [spec('poles', String(PHYS.polePairs * 2))]
    case 'rotor':
      return [spec('slip', `${Math.round(slipPct(equilibriumOmega(1)))} %`)]
    case 'worm':
      return [spec('starts', String(PHYS.wormStarts))]
    case 'worm-wheel':
      return [spec('teeth', String(PHYS.wheelTeeth))]
    case 'pinion':
      return [spec('teeth', String(PHYS.pinionTeeth))]
    case 'output-gear':
      return [spec('teeth', String(PHYS.outputTeeth)), spec('reduction', `${reduction} : 1`)]
    case 'crank-arm':
      return [spec('radius', mm(OSC.crankR))]
    case 'connecting-rod':
      return [spec('length', mm(OSC.rodLen))]
    case 'tilt-knob':
      return [spec('range', `${MODEL.tiltMin}° … +${MODEL.tiltMax}°`)]
    default:
      return undefined
  }
}

/** A mains hum (100 Hz: twice the mains frequency) and the rush of air, both rising with the speed. */
export function audioParams(s: FanState): AudioParams {
  const k = Math.min(1, s.omega / AUDIO.humFullOmega)
  if (s.omega < 1) return {}
  return {
    tones: [
      { freq: PHYS.supplyHz * 2, gain: AUDIO.hum * k },
      { freq: 40 + rpmOf(s.omega) * 0.05, gain: AUDIO.hum * 0.5 * k },
    ],
    friction: Math.min(1, airflow(s.omega) / 8) * AUDIO.whoosh,
  }
}
