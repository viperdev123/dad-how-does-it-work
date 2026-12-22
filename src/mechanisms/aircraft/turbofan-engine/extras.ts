// Exploded view offsets, part spec lines, the bypass tube and sound. Numbers come from spec.ts.
import type { PartDef } from '../../types'
import type { AudioParams } from '@/stage/audio'
import type { FlowTube } from '@/stage/tubeFlow'
import { engine, type EngineState } from './model'
import { NS } from './parts'
import {
  AUDIO,
  BYPASS_TUBE,
  DESIGN,
  EXPLODE,
  FAN,
  HPC,
  LPC,
  LPT,
  OGV,
  COMBUSTOR,
  UNIT_M,
} from './spec'

const S = `${NS}.spec`
const spec = (key: string, value: string) => ({ labelKey: `${S}.${key}`, value })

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
        spec('blades', String(FAN.blade.count)),
        spec('diameter', `${(FAN.tipR * 2 * UNIT_M).toFixed(1)} m`),
      ]
    case 'bypass-vanes':
      return [spec('vanes', String(OGV.count))]
    case 'lp-compressor-rotor':
      return [spec('stages', String(LPC.rotors.length)), spec('pr', `${DESIGN.lpcPr} : 1`)]
    case 'hp-compressor-rotor':
      return [spec('stages', String(HPC.rotors.length)), spec('pr', `${DESIGN.hpcPr} : 1`)]
    case 'fuel-nozzles':
      return [spec('nozzles', String(COMBUSTOR.nozzles.count))]
    case 'lp-turbine-rotor':
      return [spec('stages', String(LPT.rotors.length))]
    case 'hp-turbine':
      return [spec('pr', `${DESIGN.hptPr} : 1`)]
    default:
      return undefined
  }
}

/** The bypass duct, lit while "highlight bypass" is on. */
export function flowTubes(): FlowTube[] {
  return [
    { id: 'tube-bypass-top', points: BYPASS_TUBE, when: (on) => on.has('bypass') },
    {
      id: 'tube-bypass-bottom',
      points: BYPASS_TUBE.map(([x, y, z]) => [x, -y, z] as [number, number, number]),
      when: (on) => on.has('bypass'),
    },
  ]
}

/** The fan's whine rises with N1; the jet roars with the thrust. */
export function audioParams(s: EngineState): AudioParams {
  const c = engine(s)
  const roar = Math.min(1, c.thrust / (DESIGN.mdotFan * 300))
  return {
    tones: [
      { freq: AUDIO.whineBase + AUDIO.whineSpan * s.n1, gain: AUDIO.whine * s.n1, harmonic2: true },
    ],
    friction: roar * AUDIO.roar,
  }
}
