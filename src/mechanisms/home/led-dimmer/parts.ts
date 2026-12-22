// Part ids, label keys, colour groups, materials and flow ids (docs/mechanisms/led-dimmer.md §3).
import type { MaterialRole } from '@/stage/looks'
import { TINT } from './spec'

export const NS = 'mech.led-dimmer'
const L = (kind: string) => `${NS}.part.${kind}`

export interface PartMeta {
  id: string
  labelKey: string
  group: string
  material: MaterialRole
  flowId?: string
  clip?: boolean
  tint?: number
}

const defs: PartMeta[] = []
const add = (
  id: string,
  kind: string,
  group: string,
  material: MaterialRole,
  opts: { flowId?: string; clip?: boolean; tint?: number } = {},
) => defs.push({ id, labelKey: L(kind), group, material, ...opts })

add('base-contact', 'contact', 'brass', 'brass', { flowId: 'ac', clip: true })
add('screw-base', 'base', 'output', 'chrome', { flowId: 'ac', clip: true })
add('neck', 'neck', 'case', 'paint', { clip: true, tint: TINT.neck })
add('heat-sink', 'sink', 'counter', 'steel', { clip: true })
add('driver-pcb', 'pcb', 'idler', 'paint', { tint: TINT.pcb })
add('bridge-rectifier', 'rectifier', 'input', 'dark', { flowId: 'ac' })
add('smoothing-cap', 'cap', 'main', 'paint', { flowId: 'dc', tint: TINT.cap })
add('driver-ic', 'ic', 'clutch', 'paint', { flowId: 'dc', tint: TINT.ic })
add('resistor', 'resistor', 'friction', 'paint', { flowId: 'dc', tint: TINT.resistor })
add('supply-wires', 'supplyWires', 'brass', 'rubber', { flowId: 'ac', clip: true })
add('led-leads', 'ledLeads', 'brass', 'rubber', { flowId: 'dc', clip: true })
add('led-board', 'ledBoard', 'fork', 'paint', { flowId: 'dc', clip: true, tint: TINT.ledBoard })
add('led-chips', 'chips', 'synchro', 'paint', { clip: true, tint: TINT.chip })
add('diffuser', 'diffuser', 'case', 'glass', { clip: true, tint: TINT.diffuser })
add('wall-plate', 'plate', 'case', 'paint', { clip: true, tint: TINT.plate })
add('dimmer-knob', 'knob', 'output', 'paint', { tint: TINT.knob })
add('dimmer-body', 'dimmerBody', 'idler', 'paint', { clip: true, tint: TINT.body })
add('dimmer-board', 'dimmerBoard', 'idler', 'paint', { tint: TINT.pcb })
add('triac', 'triac', 'input', 'dark', { flowId: 'ac' })
add('mains-wires', 'mainsWires', 'brass', 'rubber', { flowId: 'ac', clip: true })
add('wave-mains', 'waveMains', 'synchro', 'rubber', { tint: 0x101010 })
add('wave-ghost', 'waveGhost', 'fork', 'rubber', { tint: TINT.ghost })
add('wave-current', 'waveCurrent', 'counter', 'rubber', { tint: 0x101010 })
add('wave-axes', 'waveAxes', 'case', 'case', { tint: TINT.axes })

const byId = new Map(defs.map((d) => [d.id, d]))
export const PART_IDS = defs.map((d) => d.id)
export function partMeta(id: string): PartMeta {
  const m = byId.get(id)
  if (!m) throw new Error(`unknown part id: ${id}`)
  return m
}
export const LABEL_KINDS = [...new Set(defs.map((d) => d.labelKey.slice(L('').length)))]
