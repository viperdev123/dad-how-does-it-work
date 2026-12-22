// Part ids, label keys, colour groups, materials and flow ids (docs/mechanisms/air-fryer.md §3).
// Blueprint groups reuse the central palette keys; see looks.ts.
import type { MaterialRole } from '@/stage/looks'

export const NS = 'mech.air-fryer'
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

add('housing', 'housing', 'case', 'paint', undefined, true)
add('temp-dial', 'tempDial', 'output', 'chrome')
add('timer-dial', 'timerDial', 'output', 'chrome')
add('heating-element', 'element', 'clutch', 'dark', 'heat', true)
add('fan', 'fan', 'input', 'steel', 'air', true)
add('fan-motor', 'motor', 'main', 'dark', 'air', true)
add('temp-sensor', 'sensor', 'brass', 'brass')
add('basket', 'basket', 'counter', 'shaft', undefined, true)
add('food', 'food', 'friction', 'friction', undefined, true)
add('safety-switch', 'switch', 'synchro', 'fork', 'heat')

/** painted parts are not red: the housing is warm white, the basket front black */
export const PART_TINT: Record<string, number> = { housing: 0xe9e7e1 }
export const FRONT_TINT = 0x2a2d32

const byId = new Map(defs.map((d) => [d.id, d]))
export const PART_IDS = defs.map((d) => d.id)
export function partMeta(id: string): PartMeta {
  const m = byId.get(id)
  if (!m) throw new Error(`unknown part id: ${id}`)
  return m
}
export const LABEL_KINDS = [...new Set(defs.map((d) => d.labelKey.slice(L('').length)))]
