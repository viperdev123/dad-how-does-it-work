// Part ids, label keys, colour groups, materials and flow ids (docs/mechanisms/hair-dryer.md §3).
// Blueprint groups reuse the central palette keys; see looks.ts.
import type { MaterialRole } from '@/stage/looks'

export const NS = 'mech.hair-dryer'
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

// the air path, from the back
add('intake-cap', 'cap', 'case', 'paint', undefined, true)
add('intake-filter', 'filter', 'fork', 'steel', undefined, true)
// the shell
add('dryer-body', 'body', 'case', 'paint', undefined, true)
add('nozzle', 'nozzle', 'case', 'paint', undefined, true)
add('handle', 'handle', 'case', 'paint', undefined, true)
// the motor
add('motor-support', 'support', 'counter', 'dark', undefined, true)
add('motor-can', 'can', 'counter', 'steel', undefined, true)
add('motor-magnets', 'magnets', 'main', 'cast', undefined, true)
add('armature', 'armature', 'input', 'shaft', 'spin')
add('commutator', 'commutator', 'brass', 'brass', 'spin')
add('brushes', 'brushes', 'clutch', 'friction', 'power', true)
add('motor-shaft', 'shaft', 'input', 'shaft', 'spin')
// the fan
add('fan-hub', 'hub', 'output', 'dark', 'spin')
add('fan-blades', 'blades', 'synchro', 'fork', 'air')
// the heater
add('mica-frame', 'mica', 'idler', 'paint')
add('heating-coil', 'coil', 'brass', 'dark')
// safety
add('thermostat', 'thermostat', 'clutch', 'steel', 'power')
add('thermal-fuse', 'fuse', 'idler', 'paint', 'power')
// electronics and switches
add('rectifier', 'rectifier', 'main', 'case', 'power')
add('power-switch', 'powerSwitch', 'fork', 'fork', 'power')
add('heat-switch', 'heatSwitch', 'fork', 'fork', 'power')
add('cool-shot-button', 'coolShot', 'output', 'paint', 'power')
add('wiring', 'wiring', 'brass', 'paint', 'power')
add('power-cord', 'cord', 'output', 'rubber', 'power')

/** painted parts: a coral body, graphite cap and nozzle, cream mica and fuse, blue cool-shot button */
export const PART_TINT: Record<string, number> = {
  'intake-cap': 0x2f343c,
  'dryer-body': 0xe2606c,
  nozzle: 0x2f343c,
  handle: 0xe2606c,
  'mica-frame': 0xd9c79a,
  'thermal-fuse': 0xeadfc8,
  'cool-shot-button': 0x3b8fd6,
  wiring: 0xd24a2b,
}

const byId = new Map(defs.map((d) => [d.id, d]))
export const PART_IDS = defs.map((d) => d.id)
export function partMeta(id: string): PartMeta {
  const m = byId.get(id)
  if (!m) throw new Error(`unknown part id: ${id}`)
  return m
}
export const LABEL_KINDS = [...new Set(defs.map((d) => d.labelKey.slice(L('').length)))]
