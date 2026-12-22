// Exploded view offsets, part spec lines and sound. Numbers come from spec.ts.
import type { PartDef } from '../../types'
import type { AudioParams } from '@/stage/audio'
import type { DispenserState } from './model'
import { NS } from './parts'
import { AUDIO, BOTTLE, COLD, EXPLODE, FLOW, HOT } from './spec'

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
    case 'bottle':
      return [spec('capacity', `${BOTTLE.capL} L`)]
    case 'cold-tank':
      return [spec('volume', `${COLD.vol} L`), spec('band', `${COLD.offC}–${COLD.onC} °C`)]
    case 'hot-tank':
      return [spec('volume', `${HOT.vol} L`)]
    case 'compressor':
      return [spec('power', `${COLD.compW} W`)]
    case 'heating-element':
      return [spec('power', `${HOT.heaterW} W`)]
    case 'thermostat':
      return [spec('band', `${HOT.onC}–${HOT.offC} °C`)]
    case 'thermal-fuse':
      return [spec('opens', `${HOT.fuseC} °C`)]
    case 'float-switch':
      return [spec('minFill', `${Math.round(HOT.floatMinFrac * 100)} %`)]
    case 'cold-tap':
    case 'hot-tap':
      return [spec('flow', `${(FLOW.lps * 60).toFixed(1)} L/min`)]
    default:
      return undefined
  }
}

/** Compressor hum, the heater's buzz, the rush of water and thermostat clicks. */
export function createAudio(s: DispenserState): () => AudioParams {
  let seen = s.clicks
  return () => {
    const clicks = s.clicks - seen
    seen = s.clicks
    const tones: NonNullable<AudioParams['tones']> = []
    if (s.compOn) tones.push({ freq: AUDIO.compHz, gain: AUDIO.comp, harmonic2: true })
    if (s.heaterOn) tones.push({ freq: AUDIO.heaterHz, gain: AUDIO.heater })
    return {
      tones,
      friction: AUDIO.pour * Math.max(s.coldFlow, s.hotFlow),
      clicks: Math.max(0, clicks),
    }
  }
}
