// Part ids, label keys, colour groups, materials and flow ids (docs/mechanisms/four-stroke-engine.md §3).
// Blueprint groups reuse the central palette keys; see looks.ts.
import type { MaterialRole } from '@/stage/looks'

export const NS = 'mech.four-stroke-engine'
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

add('engine-block', 'block', 'case', 'cast', undefined, true)
add('cylinder', 'cylinder', 'case', 'cast', undefined, true)
add('cylinder-head', 'head', 'case', 'cast', undefined, true)
add('cam-cover', 'cover', 'case', 'paint', undefined, true)
add('combustion-gas', 'gas', 'friction', 'paint', undefined, true)
add('piston', 'piston', 'main', 'steel', 'power', true)
add('piston-rings', 'rings', 'main', 'dark', undefined, true)
add('connecting-rod', 'rod', 'counter', 'shaft', 'power')
add('crankshaft', 'crank', 'output', 'shaft', 'power')
add('flywheel', 'flywheel', 'clutch', 'cast', 'power')
add('intake-valve', 'intakeValve', 'input', 'chrome', 'intake')
add('exhaust-valve', 'exhaustValve', 'idler', 'dark', 'exhaust')
add('intake-camshaft', 'intakeCam', 'synchro', 'shaft')
add('exhaust-camshaft', 'exhaustCam', 'synchro', 'shaft')
add('crank-sprocket', 'sprocket', 'output', 'dark')
add('timing-belt', 'belt', 'friction', 'rubber')
add('spark-plug', 'plug', 'brass', 'paint')
add('intake-manifold', 'manifold', 'input', 'cast', 'intake', true)
add('throttle-body', 'throttle', 'input', 'dark', 'intake', true)
add('air-filter', 'filter', 'input', 'case', 'intake', true)
add('fuel-injector', 'injector', 'brass', 'brass', 'intake')
add('exhaust-pipe', 'exhaust', 'idler', 'steel', 'exhaust', true)

const byId = new Map(defs.map((d) => [d.id, d]))
export const PART_IDS = defs.map((d) => d.id)
export function partMeta(id: string): PartMeta {
  const m = byId.get(id)
  if (!m) throw new Error(`unknown part id: ${id}`)
  return m
}
export const LABEL_KINDS = [...new Set(defs.map((d) => d.labelKey.slice(L('').length)))]
