// Exploded view offsets, part spec lines, the heat tubes and sound. Numbers come from spec.ts.
import type { PartDef } from '../../types'
import type { AudioParams } from '@/stage/audio'
import type { FlowTube } from '@/stage/tubeFlow'
import type { CookerState } from './model'
import { NS } from './parts'
import { AUDIO, EXPLODE, HEAT_TUBES, LEVER, MAGNET, PHYS, TRIP_C, VENT } from './spec'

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
    case 'heating-plate':
      return [spec('power', `${PHYS.cookW} W`)]
    case 'heater-element':
      return [spec('power', `${PHYS.cookW} W`)]
    case 'ferrite-disc':
      return [spec('curie', `${MAGNET.curieC} °C`), spec('trip', `${TRIP_C.toFixed(0)} °C`)]
    case 'magnet':
      return [spec('pull', `${MAGNET.pullCold} N`)]
    case 'release-spring':
      return [spec('force', `${MAGNET.spring} N`)]
    case 'cook-lever':
      return [spec('angle', `${Math.round(((LEVER.rest - LEVER.pressed) * 180) / Math.PI)}°`)]
    case 'warm-thermostat':
      return [spec('band', `${PHYS.warmLowC}–${PHYS.warmHighC} °C`)]
    case 'steam-vent':
      return [spec('bore', `${VENT.boreR * 2 * 100} mm`)]
    default:
      return undefined
  }
}

/** Heat rising from the plate into the pot, shown while the heater is on. */
export function flowTubes(): FlowTube[] {
  return HEAT_TUBES.map((points, i) => ({
    id: `tube-heat-${i}`,
    points,
    when: (on) => on.has('heat'),
  }))
}

/** The sizzle of boiling water and the clicks of the lever and the bimetal. */
export function createAudio(s: CookerState): () => AudioParams {
  let seen = s.clicks
  return () => {
    const clicks = s.clicks - seen
    seen = s.clicks
    return {
      friction: s.evapW > 0 ? AUDIO.boil * Math.min(1, s.evapW / AUDIO.boilFullW) : 0,
      clicks: Math.max(0, clicks),
    }
  }
}
