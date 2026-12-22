// Exploded-view offsets, part spec lines and sound. Numbers come from spec.ts.
import type { PartDef } from '../../types'
import type { AudioParams } from '@/stage/audio'
import { isWriting, springRate, type PenState } from './model'
import { NS } from './parts'
import { BARREL, EXPLODE, PEN, PHYS, REFILL, SPRING } from './spec'

const S = `${NS}.spec`
const spec = (key: string, value: string) => ({ labelKey: `${S}.${key}`, value })

const TILT = (PEN.tiltDeg * Math.PI) / 180

/** Sets `explode` (world offsets along and across the leaning pen) and `specs` on the parts. */
export function decorateParts(parts: PartDef[]) {
  for (const p of parts) {
    const e = EXPLODE[p.id]
    if (e)
      p.explode = [
        e[0] * Math.cos(TILT) + e[1] * Math.sin(TILT),
        -e[0] * Math.sin(TILT) + e[1] * Math.cos(TILT),
        0,
      ]
    p.specs = specsOf(p.id)
  }
}

function specsOf(id: string): PartDef['specs'] {
  switch (id) {
    case 'upper-barrel':
    case 'lower-barrel':
      return [spec('diameter', `${BARREL.outerR * 2} mm`)]
    case 'plunger':
      return [spec('travel', `${PHYS.pressTravel} mm`)]
    case 'ratchet-cam':
      return [spec('lugs', String(PHYS.lugs)), spec('turn', `${360 / PHYS.slots}°`)]
    case 'fixed-teeth':
      return [spec('slots', String(PHYS.slots))]
    case 'return-spring':
      return [
        spec('rate', `${springRate().toFixed(2)} N/mm`),
        spec('coils', String(PHYS.spring.activeCoils)),
        spec('length', `${SPRING.a1 - SPRING.a0} mm`),
      ]
    case 'refill':
      return [spec('length', `${REFILL.a1 - REFILL.a0} mm`)]
    case 'ball':
      return [spec('diameter', `${PHYS.ball.d} mm`)]
    default:
      return undefined
  }
}

/** A click when the button bottoms out and one when the lugs drop into the next slot; a soft scratch while writing. */
export function createAudio(s: PenState): () => AudioParams {
  let seen = s.clicks
  return () => {
    const clicks = s.clicks - seen
    seen = s.clicks
    return { clicks: Math.max(0, clicks), friction: isWriting(s) ? 0.12 : 0 }
  }
}
