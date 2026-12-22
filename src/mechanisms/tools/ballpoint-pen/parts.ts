// Part ids, label keys, colour groups and materials (docs/mechanisms/ballpoint-pen.md §3).
import type { MaterialRole } from '@/stage/looks'
import { BARREL, PAPER, PLUNGER, RING } from './spec'

export const NS = 'mech.ballpoint-pen'
const L = (kind: string) => `${NS}.part.${kind}`

export interface PartMeta {
  id: string
  labelKey: string
  group: string
  material: MaterialRole
  clip?: boolean
}

const defs: PartMeta[] = []
const add = (id: string, kind: string, group: string, material: MaterialRole, clip?: boolean) =>
  defs.push({ id, labelKey: L(kind), group, material, clip })

add('upper-barrel', 'upperBarrel', 'case', 'paint', true)
add('lower-barrel', 'lowerBarrel', 'case', 'paint', true)
add('nose-cone', 'noseCone', 'output', 'chrome', true)
add('pocket-clip', 'clip', 'fork', 'chrome', true)
add('plunger', 'plunger', 'input', 'paint', true)
add('ratchet-cam', 'cam', 'synchro', 'brass', true)
add('fixed-teeth', 'fixedTeeth', 'clutch', 'paint', true)
add('return-spring', 'spring', 'counter', 'steel', true)
add('refill', 'refill', 'main', 'glass', true)
add('ink', 'ink', 'idler', 'paint', true)
add('tip-socket', 'socket', 'brass', 'steel', true)
add('ball', 'ball', 'output', 'chrome', true)
add('ink-film', 'film', 'idler', 'paint')
add('writing-paper', 'paper', 'case', 'paint')
add('ink-line', 'line', 'idler', 'paint')

/** painted parts get their own colour instead of the default red */
export const PART_TINT: Record<string, number> = {
  'upper-barrel': BARREL.tint.upper,
  'lower-barrel': BARREL.tint.lower,
  plunger: PLUNGER.tint,
  'fixed-teeth': RING.tint,
  ink: PAPER.inkTint,
  'ink-film': PAPER.inkTint,
  'writing-paper': PAPER.tint,
  'ink-line': PAPER.inkTint,
}

const byId = new Map(defs.map((d) => [d.id, d]))
export const PART_IDS = defs.map((d) => d.id)
export function partMeta(id: string): PartMeta {
  const m = byId.get(id)
  if (!m) throw new Error(`unknown part id: ${id}`)
  return m
}
export const LABEL_KINDS = [...new Set(defs.map((d) => d.labelKey.slice(L('').length)))]
