// Exploded view offsets, part spec lines, the water flow tubes and sound. Numbers come from spec.ts.
import type { PartDef } from '../../types'
import type { AudioParams } from '@/stage/audio'
import type { FlowTube } from '@/stage/tubeFlow'
import { motorRpm, type WasherState } from './model'
import { NS } from './parts'
import {
  AUDIO,
  DAMPER,
  DRUM,
  EXPLODE,
  FLOW_TUBES,
  LIFTER,
  MODEL,
  PHYS,
  PUMP,
  PULLEY,
  RATIO,
  SPRING,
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
    case 'drum':
      return [
        spec('holes', String(DRUM.patches * DRUM.rows)),
        spec('radius', `${Math.round(PHYS.drumR * 1000)} mm`),
      ]
    case 'lifters':
      return [spec('count', String(LIFTER.count))]
    case 'drum-pulley':
      return [spec('diameter', `${PULLEY.drumMm * 2} mm`)]
    case 'motor-pulley':
      return [spec('diameter', `${PULLEY.motorMm * 2} mm`), spec('ratio', `${RATIO} : 1`)]
    case 'springs':
      return [spec('count', String(SPRING.x.length))]
    case 'dampers':
      return [spec('count', String(DAMPER.x.length))]
    case 'heater':
      return [spec('power', `${PHYS.heaterW} W`)]
    case 'inlet-valve':
      return [spec('flow', `${Math.round(PHYS.inflowLps * 60)} L/min`)]
    case 'drain-pump':
      return [
        spec('flow', `${Math.round(PHYS.pumpLps * 60)} L/min`),
        spec('vanes', String(PUMP.impeller.vanes)),
      ]
    case 'outer-tub':
      return [spec('volume', `${Math.round(Math.PI * PHYS.tubR ** 2 * PHYS.tubLen * 1000)} L`)]
    default:
      return undefined
  }
}

/** Water coming in and going out, shown while the valve or the pump is on. */
export function flowTubes(): FlowTube[] {
  return [
    { id: 'tube-fill', points: FLOW_TUBES.fill.map((p) => [...p]), when: (on) => on.has('fill') },
    {
      id: 'tube-drain',
      points: FLOW_TUBES.drain.map((p) => [...p]),
      when: (on) => on.has('drain'),
    },
  ]
}

/** Motor hum that rises with its speed, running water, the pump, clicks and the end bell. */
export function createAudio(s: WasherState): () => AudioParams {
  let seen = s.clicks
  return () => {
    const clicks = s.clicks - seen
    seen = s.clicks
    const tones: NonNullable<AudioParams['tones']> = []
    const rpm = motorRpm(s)
    if (rpm > 1) {
      const k = Math.min(1, rpm / MODEL.motorMaxRpm)
      tones.push({
        freq: AUDIO.motorMinHz + (AUDIO.motorMaxHz - AUDIO.motorMinHz) * k,
        gain: AUDIO.motor * (0.4 + 0.6 * k),
        harmonic2: true,
      })
    }
    if (s.pump) tones.push({ freq: AUDIO.pumpHz, gain: AUDIO.pump })
    if (s.ding > 0.01) tones.push({ freq: AUDIO.dingHz, gain: AUDIO.ding * s.ding })
    return { tones, friction: s.valve ? AUDIO.water : 0, clicks: Math.max(0, clicks) }
  }
}
