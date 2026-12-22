// Exploded view offsets, part spec lines and sound. Numbers come from spec.ts.
import type { PartDef } from '../../types'
import type { AudioParams } from '@/stage/audio'
import type { WatchState } from './model'
import { NS } from './parts'
import { AUDIO, BEAT, BRIDGES, EXPLODE, HAIR, SPRING, TEETH, WIND } from './spec'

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

const teeth = (z: number, p?: number) => spec('teeth', p ? `${z} / ${p}` : String(z))

function specsOf(id: string): PartDef['specs'] {
  switch (id) {
    case 'barrel':
      return [teeth(TEETH.barrel), spec('turns', `${WIND.fullTurns}`), spec('hours', '8')]
    case 'mainspring':
      return [spec('turns', String(SPRING.turns)), spec('reserve', `${WIND.fullTurns * 8} h`)]
    case 'centre-wheel':
      return [teeth(TEETH.centre, TEETH.centrePinion), spec('rate', '1 / h')]
    case 'third-wheel':
      return [teeth(TEETH.third, TEETH.thirdPinion), spec('ratio', '60 : 8')]
    case 'fourth-wheel':
      return [teeth(TEETH.fourth, TEETH.fourthPinion), spec('rate', '1 / min')]
    case 'escape-wheel':
      return [teeth(TEETH.escape, TEETH.escapePinion), spec('rate', '3.75 s')]
    case 'pallet-fork':
      return [spec('stones', '2'), spec('swing', '≈ 15°')]
    case 'balance-wheel':
      return [
        spec('beat', `${BEAT.vph.toLocaleString('en-US')} vph`),
        spec('freq', `${BEAT.hz} Hz`),
      ]
    case 'hairspring':
      return [spec('turns', String(HAIR.turns))]
    case 'cannon-pinion':
      return [teeth(TEETH.cannon), spec('ratio', '1 : 1')]
    case 'minute-wheel':
      return [
        teeth(TEETH.minuteWheel, TEETH.minutePinion),
        spec('ratio', `${TEETH.minuteWheel / TEETH.cannon} : 1`),
      ]
    case 'hour-wheel':
      return [teeth(TEETH.hourWheel), spec('ratio', '12 : 1')]
    case 'ratchet-wheel':
      return [teeth(TEETH.ratchet)]
    case 'crown-wheel':
      return [teeth(TEETH.crownWheel)]
    case 'jewels':
      return [
        spec(
          'count',
          String(Object.values(BRIDGES).flatMap((b) => b.nodes.filter((n) => n.jewel)).length * 2),
        ),
      ]
    case 'screws':
      return [
        spec(
          'count',
          String(Object.values(BRIDGES).flatMap((b) => b.nodes.filter((n) => n.screw)).length),
        ),
      ]
    default:
      return undefined
  }
}

/** A tick at every beat while the speed is slow enough to hear, and ratchet clicks while winding. */
export function createAudio(s: WatchState): () => AudioParams {
  let seen = s.clicks
  return () => {
    const clicks = s.clicks - seen
    seen = s.clicks
    return { clicks: Math.min(AUDIO.maxTicksPerFrame, Math.max(0, clicks)) }
  }
}
