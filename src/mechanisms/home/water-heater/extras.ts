// Exploded view offsets, part spec lines, the water-path flow tubes and sound. Numbers come from spec.ts.
import type { PartDef } from '../../types'
import type { AudioParams } from '@/stage/audio'
import type { FlowTube } from '@/stage/tubeFlow'
import { knobPower, resistanceOf, type HeaterState } from './model'
import { NS } from './parts'
import { AUDIO, EXPLODE, PATHS, PHYS } from './spec'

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
  const kw = (w: number) => `${(w / 1000).toFixed(1)} kW`
  switch (id) {
    case 'heating-element':
      return [
        spec('powerA', `${kw(knobPower('low'))} · ${resistanceOf(knobPower('low')).toFixed(1)} Ω`),
        spec('powerB', `${kw(knobPower('mid'))} · ${resistanceOf(knobPower('mid')).toFixed(1)} Ω`),
      ]
    case 'reed-switch':
      return [spec('switchOn', `${PHYS.switchOn} L/min`)]
    case 'thermal-cutout':
      return [spec('cutout', `${PHYS.cutoutOpen} °C → ${PHYS.cutoutClose} °C`)]
    case 'relief-valve':
      return [spec('relief', `${PHYS.reliefTemp} °C`)]
    case 'elcb':
      return [spec('trip', `${PHYS.elcbTripMa} mA`)]
    default:
      return undefined
  }
}

/** The water path, shown while water flows. */
export function flowTubes(): FlowTube[] {
  const tube = (id: string, points: [number, number, number][]) => ({
    id,
    points,
    when: (on: Set<string>) => on.has('water'),
  })
  return [
    tube('tube-in', PATHS.inlet),
    tube('tube-chamber', PATHS.chamber),
    tube('tube-out', PATHS.outlet),
  ]
}

/** Water rushing, the element's hum while it heats, and the click of the breaker or cut-out. */
export function audioParams(s: HeaterState, clicks: number): AudioParams {
  return {
    tones: s.heating
      ? [{ freq: AUDIO.humFreq, gain: AUDIO.hum * (s.power / 4500), harmonic2: true }]
      : [],
    friction: AUDIO.water * Math.min(1, s.flow / PHYS.qMax),
    clicks,
  }
}
