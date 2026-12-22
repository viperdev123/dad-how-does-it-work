// Exploded view offsets, part spec lines, the oil-path tube and sound. Numbers come from spec.ts.
import type { PartDef } from '../../types'
import type { AudioParams } from '@/stage/audio'
import type { FlowTube } from '@/stage/tubeFlow'
import { decelG, type BrakeState } from './model'
import { NS } from './parts'
import { AUDIO, DIMS, EXPLODE, MODEL, OIL_PATH, PHYS } from './spec'

const S = `${NS}.spec`
const spec = (key: string, value: string) => ({ labelKey: `${S}.${key}`, value })
const mm = (m: number) => `${Math.round(m * 1000)} mm`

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
    case 'disc':
      return [
        spec('diameter', mm(DIMS.disc.ro * 2 * 0.0636)),
        spec('vanes', String(DIMS.disc.vanes.count)),
      ]
    case 'piston':
      return [spec('bore', mm(PHYS.pistonBoreM))]
    case 'master-piston':
    case 'master-cylinder':
      return [spec('bore', mm(PHYS.masterBoreM))]
    case 'brake-pedal':
      return [spec('lever', `${PHYS.pedalLever} : 1`)]
    case 'pad-inner':
    case 'pad-outer':
      return [spec('mu', PHYS.mu.toFixed(2))]
    default:
      return undefined
  }
}

/** The oil path, shown while the line is under pressure. */
export function flowTubes(): FlowTube[] {
  return [{ id: 'tube-oil', points: OIL_PATH, when: (on) => on.has('hyd') }]
}

/** Tyre hum that rises with speed, and the rub of the pads. */
export function audioParams(s: BrakeState): AudioParams {
  const hum = Math.min(1, s.speed / AUDIO.humFullSpeed)
  const rub = s.braking && s.speed > MODEL.stopSpeed ? Math.min(1, decelG(s) * 2) : 0
  return {
    tones: s.speed > 0.5 ? [{ freq: 60 + s.speed * 5, gain: AUDIO.hum * hum }] : [],
    friction: rub * AUDIO.squeal,
  }
}
