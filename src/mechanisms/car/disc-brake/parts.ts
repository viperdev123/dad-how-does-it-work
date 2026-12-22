// Part ids, label keys, colour groups, materials and flow ids (docs/mechanisms/disc-brake.md §3).
// Blueprint groups reuse the central palette keys; see looks.ts.
import type { MaterialRole } from '@/stage/looks'

export const NS = 'mech.disc-brake'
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

add('brake-pedal', 'pedal', 'clutch', 'cast', 'pedal')
add('pushrod', 'pushrod', 'clutch', 'shaft', 'pedal')
add('master-cylinder', 'master', 'counter', 'cast', 'hyd', true)
add('master-piston', 'masterPiston', 'counter', 'dark', 'hyd')
add('fluid-reservoir', 'reservoir', 'counter', 'glass')
add('brake-line', 'line', 'counter', 'steel', 'hyd')
add('brake-hose', 'hose', 'counter', 'rubber', 'hyd')
add('caliper-body', 'caliper', 'main', 'paint', 'clamp', true)
add('caliper-bracket', 'bracket', 'main', 'cast', undefined, true)
add('slide-pins', 'pins', 'main', 'shaft')
add('piston', 'piston', 'main', 'steel', 'hyd')
add('pad-inner', 'pad', 'friction', 'friction', 'clamp')
add('pad-outer', 'pad', 'friction', 'friction', 'clamp')
add('disc', 'disc', 'synchro', 'steel')
add('hub', 'hub', 'output', 'cast')
add('wheel-studs', 'studs', 'output', 'shaft')
add('axle', 'axle', 'output', 'shaft')

const byId = new Map(defs.map((d) => [d.id, d]))
export const PART_IDS = defs.map((d) => d.id)
export function partMeta(id: string): PartMeta {
  const m = byId.get(id)
  if (!m) throw new Error(`unknown part id: ${id}`)
  return m
}
export const LABEL_KINDS = [...new Set(defs.map((d) => d.labelKey.slice(L('').length)))]
