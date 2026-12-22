// Part ids, label keys, colour groups, materials and flow ids (docs/mechanisms/electric-fan.md §3).
// Blueprint groups reuse the central palette keys; see looks.ts.
import type { MaterialRole } from '@/stage/looks'

export const NS = 'mech.electric-fan'
const L = (kind: string) => `${NS}.part.${kind}`

export interface PartMeta {
  id: string
  labelKey: string
  group: string
  material: MaterialRole
  flowId?: string
  clip?: boolean
}

const defs: PartMeta[] = []
const add = (
  id: string,
  kind: string,
  group: string,
  material: MaterialRole,
  flowId?: string,
  clip?: boolean,
) => defs.push({ id, labelKey: L(kind), group, material, flowId, clip })

// the motor
add('motor-housing', 'housing', 'case', 'paint', undefined, true)
add('stator', 'stator', 'counter', 'steel', 'power', true)
add('stator-coils', 'coils', 'brass', 'brass', 'power', true)
add('rotor', 'rotor', 'input', 'shaft', 'spin')
add('motor-shaft', 'shaft', 'input', 'shaft', 'spin')
// the blades and the guard
add('blade-hub', 'hub', 'output', 'dark', 'spin')
add('fan-blades', 'blades', 'synchro', 'fork', 'air')
add('front-guard', 'frontGuard', 'fork', 'steel')
add('rear-guard', 'rearGuard', 'fork', 'steel')
// the oscillation gearbox
add('gearbox-case', 'gearbox', 'case', 'paint', undefined, true)
add('worm', 'worm', 'input', 'shaft', 'osc')
add('worm-wheel', 'wormWheel', 'counter', 'brass', 'osc')
add('pinion', 'pinion', 'counter', 'steel', 'osc')
add('output-gear', 'outputGear', 'main', 'steel', 'osc')
add('clutch-knob', 'clutch', 'clutch', 'fork')
add('crank-arm', 'crank', 'clutch', 'dark', 'osc')
add('connecting-rod', 'rod', 'clutch', 'steel', 'osc')
add('anchor-post', 'post', 'output', 'dark')
// the stand
add('neck-bracket', 'neck', 'output', 'dark')
add('tilt-knob', 'tilt', 'clutch', 'fork')
add('pole', 'pole', 'output', 'shaft')
add('base', 'base', 'output', 'paint')
add('speed-switch', 'switch', 'idler', 'fork', 'power')

/** painted parts: a white motor can and gearbox, a graphite base */
export const PART_TINT: Record<string, number> = {
  'motor-housing': 0xe8e9e4,
  'gearbox-case': 0xdfe1dc,
  base: 0x34383e,
}

const byId = new Map(defs.map((d) => [d.id, d]))
export const PART_IDS = defs.map((d) => d.id)
export function partMeta(id: string): PartMeta {
  const m = byId.get(id)
  if (!m) throw new Error(`unknown part id: ${id}`)
  return m
}
export const LABEL_KINDS = [...new Set(defs.map((d) => d.labelKey.slice(L('').length)))]
