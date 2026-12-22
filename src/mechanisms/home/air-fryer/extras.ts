// Exploded view offsets, part spec lines, the hot-air tubes and sound. Numbers come from spec.ts.
import type { PartDef } from '../../types'
import type { AudioParams } from '@/stage/audio'
import type { FlowTube } from '@/stage/tubeFlow'
import type { FryerState } from './model'
import { NS } from './parts'
import { AIR_LOOPS, AUDIO, BASKET, COIL, EXPLODE, FAN, FOOD, MODEL, PHYS } from './spec'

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
    case 'heating-element':
      return [spec('power', `${PHYS.elementW} W`), spec('turns', String(COIL.turns))]
    case 'fan':
      return [spec('blades', String(FAN.blades.count))]
    case 'basket':
      return [spec('holes', String(BASKET.holes.count ** 2))]
    case 'food':
      return [spec('chips', String(FOOD.count))]
    case 'temp-dial':
      return [spec('range', `${MODEL.tempMin}–${MODEL.tempMax} °C`)]
    case 'timer-dial':
      return [spec('range', `1–${MODEL.timerMax} min`)]
    case 'temp-sensor':
      return [spec('band', `± ${PHYS.hyst} °C`)]
    default:
      return undefined
  }
}

/** The hot-air loop (right and left halves), shown while the fan runs. */
export function flowTubes(): FlowTube[] {
  return AIR_LOOPS.map((points, i) => ({
    id: `tube-air-${i}`,
    points,
    when: (on) => on.has('air'),
  }))
}

/** Fan hum that rises with speed, the sizzle of boiling water, thermostat clicks and the bell. */
export function createAudio(s: FryerState): () => AudioParams {
  let seen = s.clicks
  return () => {
    const clicks = s.clicks - seen
    seen = s.clicks
    const tones: NonNullable<AudioParams['tones']> = []
    if (s.fan > 0.02)
      tones.push({
        freq: AUDIO.fanBaseHz + AUDIO.fanSpanHz * s.fan,
        gain: AUDIO.fan * s.fan,
        harmonic2: true,
      })
    if (s.ding > 0.01) tones.push({ freq: AUDIO.dingHz, gain: AUDIO.ding * s.ding })
    return {
      tones,
      friction: s.evapW > 0 ? AUDIO.sizzle * Math.min(1, s.evapW / 150) : 0,
      clicks: Math.max(0, clicks),
    }
  }
}
