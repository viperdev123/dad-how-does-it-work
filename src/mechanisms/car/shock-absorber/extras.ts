// Exploded view offsets, part spec lines and sound. Numbers come from spec.ts.
import type { PartDef } from '../../types'
import type { AudioParams } from '@/stage/audio'
import { GAS, DAMPER, AUDIO, EXPLODE, MODEL, PHYS, SHIMS, SPRING } from './spec'
import type { ShockState } from './model'
import { NS } from './parts'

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
    case 'coil-spring':
      return [
        spec('rate', `${PHYS.springK / 1000} N/mm`),
        spec('turns', String(SPRING.turns)),
        spec('wire', `${SPRING.wire * 2 * 100} mm`),
      ]
    case 'spring-seat':
      return [spec('preload', `0–${MODEL.preloadMax} mm`)]
    case 'piston':
      return [spec('bore', `${DAMPER.boreR * 2000} mm`), spec('ports', '6')]
    case 'piston-rod':
      return [spec('rod', `${DAMPER.rodR * 2000} mm`)]
    case 'compression-valve':
    case 'rebound-valve':
      return [spec('shims', String(SHIMS.count))]
    case 'gas':
      return [spec('gas', `${(GAS.p0 - GAS.atm) / 1e5} bar`)]
    case 'outer-tube':
      return [spec('reservoir', `${GAS.v0 * 1e6} cm³`)]
    case 'wheel':
      return [spec('tyre', `${PHYS.tyreK / 1000} N/mm`), spec('mass', `${PHYS.wheelKg} kg`)]
    case 'body':
      return [spec('mass', `${PHYS.bodyKg} kg`)]
    default:
      return undefined
  }
}

/** Oil hiss that rises with the piston speed, and a thump when a stop is hit. */
export function createAudio(s: ShockState): () => AudioParams {
  let seen = s.clicks
  return () => {
    const clicks = s.clicks - seen
    seen = s.clicks
    const speed = Math.abs(s.vc)
    return {
      friction: s.damperOn ? Math.min(1, speed / AUDIO.fullSpeed) * AUDIO.oil : 0,
      clicks: Math.max(0, clicks),
    }
  }
}
