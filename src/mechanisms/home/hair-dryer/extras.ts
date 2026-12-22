// Exploded view offsets, part spec lines and sound. Numbers come from spec.ts.
import type { PartDef } from '../../types'
import type { AudioParams } from '@/stage/audio'
import { airSpeed, rpmOf, equilibriumOmega, type DryerState } from './model'
import { NS } from './parts'
import { AUDIO, EXPLODE, FAN, FILTER, HEATER, MOTOR, PHYS, UNIT_MM, CAP } from './spec'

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
    case 'intake-cap':
      return [spec('slots', String(CAP.slots.count))]
    case 'intake-filter':
      return [spec('diameter', mm(FILTER.radius * 2))]
    case 'armature':
      return [
        spec('slots', String(MOTOR.armature.slots)),
        spec('rpm', `${Math.round(rpmOf(equilibriumOmega(1)) / 100) * 100}`),
      ]
    case 'commutator':
      return [spec('bars', String(MOTOR.commutator.bars))]
    case 'fan-blades':
      return [spec('count', String(FAN.blades.count)), spec('diameter', mm(FAN.blades.rTip * 2))]
    case 'heating-coil':
      return [
        spec('power', `${PHYS.coilW[1]} / ${PHYS.coilW[2]} W`),
        spec('turns', String(Math.round(HEATER.coil.outer.turns))),
      ]
    case 'thermostat':
      return [spec('trip', `${PHYS.tripC} °C`), spec('reset', `${PHYS.resetC} °C`)]
    case 'thermal-fuse':
      return [spec('melts', `${PHYS.fuseC} °C`)]
    case 'rectifier':
      return [spec('diodes', '4 + 1')]
    case 'power-cord':
      return [spec('mains', `${PHYS.mainsV} V`)]
    case 'nozzle':
      return [spec('mouth', `${Math.round(PHYS.nozzleD * 1000)} mm`)]
    default:
      return undefined
  }
}

/** A high whine that rises with the motor, the rush of air, and clicks from the thermostat. */
export function createAudio(s: DryerState): () => AudioParams {
  let seen = s.clicks
  return () => {
    const clicks = s.clicks - seen
    seen = s.clicks
    const k = Math.min(1, s.omega / equilibriumOmega(1))
    if (s.omega < 1) return { clicks: Math.max(0, clicks) }
    return {
      tones: [
        {
          freq: AUDIO.whineBaseHz + AUDIO.whineSpanHz * k,
          gain: AUDIO.whine * k,
          harmonic2: true,
        },
      ],
      friction: Math.min(1, airSpeed(s.omega, s.blocked) / AUDIO.rushFullMs) * AUDIO.rush,
      clicks: Math.max(0, clicks),
    }
  }
}
