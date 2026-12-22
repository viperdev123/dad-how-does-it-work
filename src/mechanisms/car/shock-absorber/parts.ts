// Part ids, label keys, colour groups, materials and flow ids (docs/mechanisms/shock-absorber.md §3).
// Blueprint groups reuse the central palette keys; see looks.ts.
import type { MaterialRole } from '@/stage/looks'
import { BODY, OIL, ROAD_SCENE, SPRING } from './spec'

export const NS = 'mech.shock-absorber'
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

add('body', 'body', 'case', 'paint', undefined, true)
add('top-mount', 'topMount', 'output', 'rubber', 'force', true)
add('piston-rod', 'rod', 'main', 'chrome', 'force', true)
add('piston', 'piston', 'input', 'steel', 'comp', true)
add('compression-valve', 'compValve', 'synchro', 'brass', 'comp', true)
add('rebound-valve', 'rebValve', 'clutch', 'brass', 'reb', true)
add('rod-guide', 'guide', 'fork', 'brass', undefined, true)
add('inner-tube', 'innerTube', 'counter', 'steel', undefined, true)
add('outer-tube', 'outerTube', 'case', 'paint', undefined, true)
add('base-valve', 'baseValve', 'idler', 'steel', 'comp', true)
add('oil', 'oil', 'brass', 'paint', undefined, true)
add('gas', 'gas', 'friction', 'paint', undefined, true)
add('oil-flow', 'oilFlow', 'brass', 'paint', undefined, true)
add('coil-spring', 'spring', 'synchro', 'paint', undefined, true)
add('spring-seat', 'seat', 'counter', 'cast', undefined, true)
add('bump-stop', 'bumpStop', 'output', 'rubber', undefined, true)
add('knuckle', 'knuckle', 'main', 'cast', undefined, true)
add('lower-arm', 'arm', 'fork', 'cast', undefined, true)
add('wheel', 'wheel', 'output', 'rubber', undefined, true)
add('road', 'road', 'friction', 'paint')

/** painted parts get their own colour (the default paint red is for the disc brake) */
export const PART_TINT: Record<string, number> = {
  body: BODY.tint,
  'outer-tube': 0x2e353f,
  oil: OIL.tint,
  gas: OIL.gasTint,
  'oil-flow': 0xfff0a0,
  'coil-spring': SPRING.tint,
  road: ROAD_SCENE.tint,
}

const byId = new Map(defs.map((d) => [d.id, d]))
export const PART_IDS = defs.map((d) => d.id)
export function partMeta(id: string): PartMeta {
  const m = byId.get(id)
  if (!m) throw new Error(`unknown part id: ${id}`)
  return m
}
export const LABEL_KINDS = [...new Set(defs.map((d) => d.labelKey.slice(L('').length)))]
