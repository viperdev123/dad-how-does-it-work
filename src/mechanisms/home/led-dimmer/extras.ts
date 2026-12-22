// Exploded view offsets, part spec lines and the lamp's hum. Numbers come from spec.ts.
import type { AudioParams } from '@/stage/audio'
import type { PartDef } from '../../types'
import { frac, type DimmerState } from './model'
import { NS } from './parts'
import { AUDIO, BULBS, CHIPS, DIMMER, EXPLODE, PHYS, SINK } from './spec'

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
    case 'screw-base':
      return [spec('thread', 'E27')]
    case 'heat-sink':
      return [spec('fins', String(SINK.fins.count))]
    case 'led-chips':
      return [
        spec('count', String(CHIPS.rings.reduce((n, [k]) => n + k, 0))),
        spec('efficacy', `${BULBS.led.efficacy} lm/W`),
      ]
    case 'bridge-rectifier':
      return [spec('diodes', '4')]
    case 'wave-mains':
      return [spec('mains', `${PHYS.mainsV} V · ${PHYS.mainsHz} Hz`)]
    case 'dimmer-knob':
      return [spec('sweep', `${Math.round((DIMMER.sweep * 360) / Math.PI)}°`)]
    case 'triac':
      return [spec('alpha', `0–${Math.round((PHYS.alphaMax * 180) / Math.PI)}°`)]
    default:
      return undefined
  }
}

/** A faint 100 Hz buzz that grows as the lamp is dimmed. */
export function createAudio(s: DimmerState): () => AudioParams {
  return () => {
    const f = frac(s)
    if (f <= 0 || s.mode === 'pwm') return { tones: [] }
    return { tones: [{ freq: AUDIO.hum, gain: AUDIO.humGain * (1 - f), harmonic2: true }] }
  }
}
