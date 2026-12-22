// Exploded view offsets, part spec lines, the refrigerant flow tubes and sound. Numbers come from spec.ts.
import type { PartDef } from '../../types'
import type { AudioParams } from '@/stage/audio'
import type { FlowTube } from '@/stage/tubeFlow'
import type { AcState } from './model'
import { NS } from './parts'
import { AUDIO, DIMS, EXPLODE, PATHS, PHYS } from './spec'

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
    case 'compressor':
      return [spec('capacity', `${(PHYS.qNom / 1000).toFixed(1)} kW`)]
    case 'compressor-motor':
      return [spec('efficiency', `${Math.round(PHYS.eta * 100)} %`)]
    case 'evaporator-coil':
      return [spec('fins', String(DIMS.evap.finCount * 2))]
    case 'condenser-coil':
      return [spec('fins', String(DIMS.condenser.finCount))]
    case 'blower-fan':
      return [spec('blades', String(DIMS.blower.blades))]
    case 'condenser-fan':
      return [spec('blades', String(DIMS.fan.blades))]
    case 'expansion-valve':
      return [spec('refrigerant', 'R32')]
    default:
      return undefined
  }
}

/** The refrigerant loop, one tube per stage, shown while the compressor runs. */
export function flowTubes(): FlowTube[] {
  const tube = (id: string, points: [number, number, number][], flow: string) => ({
    id,
    points,
    when: (on: Set<string>) => on.has(flow),
  })
  return [
    tube('tube-valve', PATHS.valveOut, 'valve'),
    tube('tube-evap', PATHS.evap, 'evap'),
    tube('tube-suction', PATHS.suction, 'suction'),
    tube('tube-discharge', PATHS.discharge, 'discharge'),
    tube('tube-cond', PATHS.condenser, 'cond'),
    tube('tube-liquid', PATHS.liquid, 'liquid'),
  ]
}

/** Compressor hum, the rush of air, and the relay click when it starts or stops. */
export function audioParams(s: AcState, clicks: number): AudioParams {
  return {
    tones: s.run > 0.02 ? [{ freq: AUDIO.humFreq, gain: AUDIO.hum * s.run, harmonic2: true }] : [],
    friction: AUDIO.wind * Math.min(1, s.fanIn) * (0.4 + 0.6 * (PHYS.fanFactor[s.fan] ?? 0.8)),
    clicks,
  }
}
