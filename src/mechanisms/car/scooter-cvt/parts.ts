// Part ids, label keys, colour groups, materials and flow ids (docs/mechanisms/scooter-cvt.md §3).
// Blueprint groups reuse the central palette keys; see looks.ts.
import type { MaterialRole } from '@/stage/looks'

export const NS = 'mech.scooter-cvt'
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

// flows: crank (engine side), belt (belt and driven pulley), clutch, final (reduction and wheel)
add('crankshaft', 'crankshaft', 'input', 'shaft', 'crank')
add('crankcase', 'crankcase', 'case', 'case', undefined, true)
add('cvt-cover', 'cover', 'case', 'case', undefined, true)
add('drive-fixed-face', 'driveFixed', 'main', 'cast', 'crank', true)
add('drive-sliding-face', 'driveSliding', 'main', 'steel', 'crank', true)
add('ramp-plate', 'ramp', 'input', 'dark', 'crank', true)
add('weight-rollers', 'rollers', 'synchro', 'paint', 'crank', true)
add('drive-belt', 'belt', 'friction', 'rubber', 'belt', true)
add('driven-fixed-face', 'drivenFixed', 'counter', 'cast', 'belt', true)
add('driven-sliding-face', 'drivenSliding', 'counter', 'steel', 'belt', true)
add('torque-spring', 'spring', 'brass', 'steel', 'belt', true)
add('helix-cam', 'cam', 'brass', 'brass', 'belt', true)
add('clutch-carrier', 'carrier', 'clutch', 'dark', 'belt', true)
add('clutch-shoes', 'shoes', 'clutch', 'friction', 'clutch')
add('clutch-spring', 'clutchSpring', 'clutch', 'steel', 'clutch')
add('clutch-drum', 'drum', 'clutch', 'cast', 'clutch', true)
add('driven-shaft', 'drivenShaft', 'output', 'shaft', 'final')
add('reduction-pinion', 'pinion1', 'output', 'steel', 'final')
add('counter-gear', 'gear2', 'idler', 'steel', 'final')
add('counter-pinion', 'pinion3', 'idler', 'steel', 'final')
add('wheel-gear', 'gear4', 'output', 'steel', 'final')
add('countershaft', 'countershaft', 'idler', 'shaft', 'final')
add('wheel-axle', 'axle', 'output', 'shaft', 'final')
add('gear-case', 'gearCase', 'case', 'case', undefined, true)
add('wheel-hub', 'hub', 'output', 'cast', 'final')

const byId = new Map(defs.map((d) => [d.id, d]))
export const PART_IDS = defs.map((d) => d.id)
export function partMeta(id: string): PartMeta {
  const m = byId.get(id)
  if (!m) throw new Error(`unknown part id: ${id}`)
  return m
}
export const LABEL_KINDS = [...new Set(defs.map((d) => d.labelKey.slice(L('').length)))]
