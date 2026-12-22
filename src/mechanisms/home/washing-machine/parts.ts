// Part ids, label keys, colour groups, materials and flow ids (docs/mechanisms/washing-machine.md §3).
// Blueprint groups reuse the central palette keys; see looks.ts.
import type { MaterialRole } from '@/stage/looks'
import { CLOTH, LIFTER, WATER } from './spec'

export const NS = 'mech.washing-machine'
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

add('cabinet', 'cabinet', 'case', 'paint', undefined, true)
add('door', 'door', 'output', 'chrome', undefined, true)
add('door-seal', 'seal', 'friction', 'rubber', undefined, true)
add('outer-tub', 'tub', 'counter', 'case', undefined, true)
add('drum', 'drum', 'main', 'steel', 'drive', true)
add('lifters', 'lifters', 'synchro', 'paint', 'drive', true)
add('clothes', 'clothes', 'idler', 'friction', undefined, true)
add('water', 'water', 'input', 'paint', undefined, true)
add('drum-shaft', 'shaft', 'main', 'shaft', 'drive')
add('bearing-housing', 'housing', 'counter', 'cast', undefined, true)
add('drum-pulley', 'drumPulley', 'output', 'cast', 'drive')
add('motor-pulley', 'motorPulley', 'output', 'steel', 'drive')
add('drive-belt', 'belt', 'friction', 'rubber', 'drive')
add('drive-motor', 'motor', 'input', 'dark', 'drive', true)
add('springs', 'springs', 'brass', 'brass')
add('dampers', 'dampers', 'fork', 'fork')
add('inlet-valve', 'valve', 'clutch', 'dark', 'fill')
add('detergent-drawer', 'drawer', 'idler', 'paint', 'fill', true)
add('fill-hose', 'fillHose', 'friction', 'rubber', 'fill')
add('heater', 'heater', 'clutch', 'dark', 'heat', true)
add('pressure-switch', 'switch', 'synchro', 'paint')
add('drain-pump', 'pump', 'input', 'cast', 'drain', true)
add('drain-hose', 'drainHose', 'friction', 'rubber', 'drain')
add('program-dial', 'dial', 'output', 'chrome', undefined, true)

/** painted parts are not red */
export const PART_TINT: Record<string, number> = {
  cabinet: 0xeceff2,
  lifters: LIFTER.tint,
  water: WATER.tint,
  clothes: CLOTH.dryTint,
  'detergent-drawer': 0xf3f4f6,
  'pressure-switch': 0x2f6fd0,
}
/** the door glass is pale blue */
export const GLASS_TINT = 0xcfe8ff

const byId = new Map(defs.map((d) => [d.id, d]))
export const PART_IDS = defs.map((d) => d.id)
export function partMeta(id: string): PartMeta {
  const m = byId.get(id)
  if (!m) throw new Error(`unknown part id: ${id}`)
  return m
}
export const LABEL_KINDS = [...new Set(defs.map((d) => d.labelKey.slice(L('').length)))]
