// Part ids, label keys, colour groups, materials and flow ids (docs/mechanisms/air-conditioner.md §3).
// Blueprint groups reuse the central palette keys; see looks.ts.
// Parts that change colour with temperature (coils, pipes, compressor, valve) have no flow id,
// because the power-flow glow would overwrite their tint.
import type { MaterialRole } from '@/stage/looks'

export const NS = 'mech.air-conditioner'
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

add('wall', 'wall', 'case', 'case', undefined, true)
add('indoor-housing', 'indoorCase', 'case', 'paint', undefined, true)
add('filter', 'filter', 'friction', 'friction', undefined, true)
add('evaporator-coil', 'evaporator', 'main', 'steel', undefined, true)
add('blower-fan', 'blower', 'output', 'fork', undefined, true)
add('louvres', 'louvres', 'idler', 'paint', undefined, true)
add('temp-sensor', 'sensor', 'clutch', 'brass', undefined, true)
add('expansion-valve', 'valve', 'counter', 'steel')
add('suction-line', 'suction', 'brass', 'brass')
add('liquid-line', 'liquid', 'brass', 'brass')
add('discharge-line', 'discharge', 'brass', 'brass')
add('outdoor-housing', 'outdoorCase', 'case', 'paint', undefined, true)
add('fan-guard', 'guard', 'fork', 'shaft', undefined, true)
add('condenser-fan', 'condFan', 'output', 'fork')
add('condenser-coil', 'condenser', 'synchro', 'steel', undefined, true)
add('compressor', 'compressor', 'input', 'dark', undefined, true)
add('compressor-motor', 'motor', 'brass', 'brass', 'power', true)

/** painted parts are white, not the default red */
export const PART_TINT: Record<string, number> = {
  'indoor-housing': 0xeceeea,
  louvres: 0xf3f4f0,
  'outdoor-housing': 0xd7dbdc,
}

const byId = new Map(defs.map((d) => [d.id, d]))
export const PART_IDS = defs.map((d) => d.id)
export function partMeta(id: string): PartMeta {
  const m = byId.get(id)
  if (!m) throw new Error(`unknown part id: ${id}`)
  return m
}
export const LABEL_KINDS = [...new Set(defs.map((d) => d.labelKey.slice(L('').length)))]
