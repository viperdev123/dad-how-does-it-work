// Exploded view offsets, part spec lines, the air-path tubes and sound. Numbers come from spec.ts.
import * as THREE from 'three'
import type { PartDef } from '../../types'
import type { AudioParams } from '@/stage/audio'
import type { FlowTube } from '@/stage/tubeFlow'
import type { BpState } from './model'
import { NS } from './parts'
import { AUDIO, BOARD, CASE, DEVICE, EXPLODE, HOSE, MANIFOLD, PHYS, PUMP, VALVE } from './spec'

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
    case 'air-pump':
      return [
        spec('inflate', `${DEVICE.inflateRate} mmHg/s`),
        spec('target', `SBP + ${DEVICE.targetMargin}`),
      ]
    case 'release-valve':
      return [spec('bleed', `${DEVICE.bleedRate} mmHg/s`)]
    case 'pressure-sensor':
      return [spec('kind', 'piezoresistive')]
    case 'microcontroller':
      return [
        spec('ratioSys', `${PHYS.ratioSys * 100} %`),
        spec('ratioDia', `${PHYS.ratioDia * 100} %`),
      ]
    case 'control-board':
      return [spec('caps', String(BOARD.caps.count))]
    case 'brachial-artery':
      return [spec('drawn', '×5')]
    case 'threshold-lines':
      return [
        spec('ratioSys', `${PHYS.ratioSys * 100} %`),
        spec('ratioDia', `${PHYS.ratioDia * 100} %`),
      ]
    case 'envelope-bars':
      return [spec('amp', `${PHYS.amp0} mmHg`)]
    default:
      return undefined
  }
}

const hosePath = (() => {
  const curve = new THREE.CatmullRomCurve3(
    HOSE.points.map((p) => new THREE.Vector3(...p)),
    false,
    'centripetal',
  )
  return curve.getPoints(28).map((v) => [v.x, v.y, v.z] as [number, number, number])
})()

/** From the cuff to the monitor: the hose, the main air line, the tee and the valve to the vent. */
const monitorLine: [number, number, number][] = [
  ...hosePath,
  [MANIFOLD.xIn, MANIFOLD.y, MANIFOLD.z],
  [MANIFOLD.xTee, MANIFOLD.y, MANIFOLD.z],
]
const pumpLine: [number, number, number][] = [
  [MANIFOLD.xPump, PUMP.y + PUMP.headR - 0.1, MANIFOLD.z],
  [MANIFOLD.xPump, MANIFOLD.y, MANIFOLD.z],
  [MANIFOLD.xTee, MANIFOLD.y, MANIFOLD.z],
]
const ventLine: [number, number, number][] = [
  [MANIFOLD.xTee, MANIFOLD.y, MANIFOLD.z],
  [VALVE.x[1], MANIFOLD.y, MANIFOLD.z],
  [CASE.x[1] - 0.1, MANIFOLD.y, MANIFOLD.z],
]

/** Glowing tubes: air goes pump → hose → cuff while inflating, cuff → hose → valve → vent while bleeding. */
export function flowTubes(): FlowTube[] {
  const toCuff = [...pumpLine, ...[...monitorLine].reverse()]
  const fromCuff = [...monitorLine, ...ventLine]
  return [
    { id: 'tube-inflate', points: toCuff, when: (on) => on.has('inflate') },
    { id: 'tube-bleed', points: fromCuff, when: (on) => on.has('bleed') },
  ]
}

/** Pump hum, the hiss of the valve, a thump at every beat while the blood is squeezing through, the beep. */
export function createAudio(s: BpState): () => AudioParams {
  let seen = s.thumps
  return () => {
    const clicks = s.thumps - seen
    seen = s.thumps
    const tones: NonNullable<AudioParams['tones']> = []
    if (s.pump > 0.02)
      tones.push({
        freq: AUDIO.pumpBaseHz + AUDIO.pumpSpanHz * s.pump,
        gain: AUDIO.pump * s.pump,
        harmonic2: true,
      })
    if (s.ding > 0.01)
      tones.push({ freq: AUDIO.beepHz, gain: AUDIO.beep * Math.min(1, s.ding * 3) })
    return {
      tones,
      friction: AUDIO.hiss * s.valve * (s.phase === 'release' ? 1 : 0.25),
      clicks: Math.max(0, clicks),
    }
  }
}
