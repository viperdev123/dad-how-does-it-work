// Exploded view offsets, part spec lines and sound. Numbers come from spec.ts.
import type { PartDef } from '../../types'
import type { AudioParams } from '@/stage/audio'
import type { LockState } from './model'
import { NS } from './parts'
import { AUDIO, BOLT, EXPLODE, KEYS, MODEL, PINS, PLUG, SPRING, TOL, UNIT_MM } from './spec'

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

const mm = (v: number, d = 1) => (v * UNIT_MM).toFixed(d)

function specsOf(id: string): PartDef['specs'] {
  switch (id) {
    case 'lock-housing':
      return [spec('stacks', String(PINS.count))]
    case 'plug':
      return [spec('diameter', `${mm(PLUG.r * 2)} mm`), spec('tolerance', `± ${mm(TOL, 2)} mm`)]
    case 'key-pins':
      return [spec('step', `${mm(PINS.step)} mm`), spec('levels', `0–${PINS.cMax}`)]
    case 'driver-pins':
      return [spec('length', `${mm(PINS.driverLen)} mm`)]
    case 'pin-springs':
      return [spec('coils', String(SPRING.turns))]
    case 'key':
      return [spec('cuts', String(PINS.count)), spec('bittings', String(Object.keys(KEYS).length))]
    case 'latch-bolt':
      return [spec('throw', `${mm(BOLT.travel, 0)} mm`)]
    default:
      return undefined
  }
}

/** A click when a pin sets and when the bolt reaches the end, a soft scrape while the key slides. */
export function createAudio(s: LockState): () => AudioParams {
  let seen = s.clicks
  let lastInsert = s.insertPos
  return () => {
    const clicks = s.clicks - seen
    seen = s.clicks
    const moving = Math.abs(s.insertPos - lastInsert) > 1e-4
    lastInsert = s.insertPos
    return {
      friction: moving && s.insertPos > 0.2 && s.insertPos < MODEL.fullInsert ? AUDIO.scrape : 0,
      clicks: Math.max(0, clicks),
    }
  }
}
