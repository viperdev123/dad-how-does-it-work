// Part ids, label keys, colour groups, materials and flow ids (docs/mechanisms/lock-cylinder.md §3).
// Blueprint groups reuse the central palette keys; see looks.ts.
import type { MaterialRole } from '@/stage/looks'
import { PART_TINT as TINTS } from './spec'

export const NS = 'mech.lock-cylinder'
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

add('lock-housing', 'housing', 'case', 'brass', undefined, true)
add('plug', 'plug', 'main', 'steel', 'turn', true)
add('key-pins', 'keyPins', 'brass', 'brass', undefined, true)
add('driver-pins', 'driverPins', 'counter', 'shaft', undefined, true)
add('pin-springs', 'springs', 'fork', 'fork', undefined, true)
add('key', 'key', 'output', 'chrome', 'turn', true)
add('cam', 'cam', 'clutch', 'dark', 'turn', true)
add('latch-bolt', 'bolt', 'idler', 'cast', 'turn', true)
add('latch-case', 'latchCase', 'case', 'paint', undefined, true)
add('strike', 'strike', 'main', 'cast', undefined, true)
add('tension-wrench', 'wrench', 'synchro', 'steel')
add('pick', 'pick', 'input', 'chrome')

/** the latch case is painted dark grey, not red */
export const PART_TINT: Record<string, number> = { 'latch-case': TINTS.latchCase }

const byId = new Map(defs.map((d) => [d.id, d]))
export const PART_IDS = defs.map((d) => d.id)
export function partMeta(id: string): PartMeta {
  const m = byId.get(id)
  if (!m) throw new Error(`unknown part id: ${id}`)
  return m
}
export const LABEL_KINDS = [...new Set(defs.map((d) => d.labelKey.slice(L('').length)))]
