// Part ids, label keys, colour groups, materials and flow ids (docs/mechanisms/water-dispenser.md §3).
// Blueprint groups reuse the central palette keys; see looks.ts.
import type { MaterialRole } from '@/stage/looks'
import { PAINT } from './spec'

export const NS = 'mech.water-dispenser'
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
add('bottle-seat', 'seat', 'output', 'paint', undefined, true)
add('bottle', 'bottle', 'input', 'glass', undefined, true)
add('bottle-water', 'bottleWater', 'counter', 'glass', undefined, true)
add('air-bubbles', 'bubbles', 'idler', 'glass', undefined, true)
add('cold-tank', 'coldTank', 'main', 'steel', undefined, true)
add('cold-water', 'coldWater', 'counter', 'glass', undefined, true)
add('evaporator', 'evaporator', 'brass', 'brass', 'cool', true)
add('compressor', 'compressor', 'clutch', 'cast', 'cool', true)
add('condenser', 'condenser', 'brass', 'brass', 'cool', true)
add('capillary-tube', 'capillary', 'brass', 'brass', 'cool', true)
add('hot-tank', 'hotTank', 'main', 'steel', undefined, true)
add('hot-water', 'hotWater', 'counter', 'glass', undefined, true)
add('heating-element', 'element', 'clutch', 'dark', 'heat', true)
add('thermostat', 'thermostat', 'synchro', 'fork', 'heat', true)
add('thermal-fuse', 'fuse', 'synchro', 'paint', 'heat', true)
add('float-switch', 'float', 'fork', 'fork', undefined, true)
add('water-pipes', 'pipes', 'fork', 'steel', undefined, true)
add('chassis', 'chassis', 'idler', 'cast', undefined, true)
add('cold-tap', 'coldTap', 'output', 'chrome')
add('hot-tap', 'hotTap', 'output', 'chrome')
add('child-lock', 'lock', 'synchro', 'paint')
add('indicator-lights', 'lights', 'output', 'rubber')
add('drip-tray', 'tray', 'output', 'chrome', undefined, true)

/** painted parts: the cabinet is white, the seat blue, the fuse red */
export const PART_TINT: Record<string, number> = {
  cabinet: PAINT.cabinet,
  'bottle-seat': PAINT.seat,
}

const byId = new Map(defs.map((d) => [d.id, d]))
export const PART_IDS = defs.map((d) => d.id)
export function partMeta(id: string): PartMeta {
  const m = byId.get(id)
  if (!m) throw new Error(`unknown part id: ${id}`)
  return m
}
export const LABEL_KINDS = [...new Set(defs.map((d) => d.labelKey.slice(L('').length)))]
