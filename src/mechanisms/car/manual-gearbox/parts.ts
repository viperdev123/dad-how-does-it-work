// Part ids, label keys, colour groups, materials and flow ids (manual-gearbox.md §4).
import type { MaterialRole } from '@/stage/looks'
import { GEAR_IDS, SYNC_IDS, syncSuffix, type GearId, type SyncId } from './spec'

export const NS = 'mech.manual-gearbox'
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

add('crank-end', 'crank', 'clutch', 'dark')
add('flywheel', 'fly', 'clutch', 'steel', 'fly')
add('clutch-cover', 'cover', 'clutch', 'dark', 'fly')
add('pressure-plate', 'pplate', 'clutch', 'steel', 'fly')
add('clutch-disc', 'disc', 'input', 'friction', 'in')
add('release-bearing', 'relbrg', 'clutch', 'dark')
add('input-shaft', 'inShaft', 'input', 'shaft', 'in')
add('input-gear', 'inGear', 'input', 'steel', 'in')
add('countershaft', 'cs', 'counter', 'shaft', 'cs')
add('cs-gear-in', 'csGear', 'counter', 'steel', 'cs')
add('dog-in', 'dog', 'input', 'steel', 'in')
for (const g of GEAR_IDS) {
  add(`cs-gear-${g.toLowerCase()}`, 'csGear', 'counter', 'steel', 'cs' + g)
  add(`gear-${g.toLowerCase()}`, 'mainGear', 'main', 'steel', 'g' + g)
  add(`dog-${g.toLowerCase()}`, 'dog', 'main', 'steel', 'g' + g)
}
for (const k of SYNC_IDS) {
  const s = syncSuffix(k)
  add(`hub-${s.toLowerCase()}`, 'hub', 'synchro', 'steel', 'sync' + s)
  add(`sleeve-${s.toLowerCase()}`, 'sleeve', 'synchro', 'steel', 'sync' + s)
  add(`blocker-${s.toLowerCase()}-a`, 'blocker', 'brass', 'brass', 'blk' + s)
  add(`blocker-${s.toLowerCase()}-b`, 'blocker', 'brass', 'brass', 'blk' + s)
  add(`fork-${s.toLowerCase()}`, 'fork', 'fork', 'fork')
}
add('idler', 'idler', 'idler', 'steel', 'idler')
add('output-shaft', 'mainShaft', 'output', 'shaft', 'out')
add('output-flange', 'flange', 'output', 'steel', 'out')
for (const id of ['bearing-in', 'bearing-cs-front', 'bearing-cs-rear', 'bearing-main'])
  add(id, 'brg', 'output', 'dark')
add('case', 'case', 'case', 'case', undefined, true)
add('bell-housing', 'bell', 'case', 'case', undefined, true)

const byId = new Map(defs.map((d) => [d.id, d]))
export const PART_IDS = defs.map((d) => d.id)
export function partMeta(id: string): PartMeta {
  const m = byId.get(id)
  if (!m) throw new Error(`unknown part id: ${id}`)
  return m
}

export const gearPartId = (kind: 'gear' | 'dog' | 'cs-gear', g: GearId) =>
  `${kind}-${g.toLowerCase()}`
export const syncPartId = (kind: 'hub' | 'sleeve' | 'fork', k: SyncId) =>
  `${kind}-${syncSuffix(k).toLowerCase()}`
export const blockerPartId = (k: SyncId, side: 'a' | 'b') =>
  `blocker-${syncSuffix(k).toLowerCase()}-${side}`
export const LABEL_KINDS = [
  'crank',
  'fly',
  'cover',
  'pplate',
  'disc',
  'relbrg',
  'inShaft',
  'inGear',
  'cs',
  'csGear',
  'mainGear',
  'dog',
  'sleeve',
  'hub',
  'blocker',
  'fork',
  'idler',
  'mainShaft',
  'flange',
  'case',
  'bell',
  'brg',
] as const
