// Part ids, label keys, colour groups, materials and flow ids (docs/mechanisms/vacuum-cleaner.md §3).
// Blueprint groups reuse the central palette keys; see looks.ts.
import type { MaterialRole } from '@/stage/looks'
import { FLOOR, TINT } from './spec'

export const NS = 'mech.vacuum-cleaner'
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

// the floor and the nozzle
add('floor', 'floor', 'idler', 'cast', undefined, true)
add('floor-nozzle', 'nozzle', 'case', 'paint', undefined, true)
add('brush-roll', 'brush', 'friction', 'rubber', undefined, true)
add('wand', 'wand', 'fork', 'chrome', 'air', true)
add('handle', 'handle', 'output', 'rubber', undefined, true)
add('hose', 'hose', 'output', 'rubber', 'air', true)
add('blockage', 'blockage', 'friction', 'friction', undefined, true)
// the cyclone and the bin
add('tangential-inlet', 'inlet', 'main', 'case', 'air', true)
add('dust-bin', 'bin', 'counter', 'glass')
add('cyclone-cone', 'cone', 'main', 'fork', undefined, true)
add('vortex-finder', 'finder', 'input', 'dark', 'air', true)
add('cyclone-lid', 'lid', 'case', 'case', undefined, true)
add('dust-heap', 'heap', 'friction', 'friction', undefined, true)
// filters, fan and motor
add('pre-filter', 'preFilter', 'synchro', 'paint', undefined, true)
add('impeller', 'impeller', 'input', 'steel', 'spin', true)
add('motor', 'motor', 'output', 'cast', 'power', true)
add('motor-coils', 'coils', 'brass', 'brass', 'power', true)
add('motor-shaft', 'shaft', 'input', 'shaft', 'spin', true)
add('hepa-filter', 'hepa', 'synchro', 'paint', undefined, true)
add('exhaust-grille', 'exhaust', 'fork', 'dark', 'air')
// the body
add('motor-housing', 'housing', 'case', 'paint', undefined, true)
add('body-shell', 'chassis', 'case', 'paint', undefined, true)
add('wheels', 'wheels', 'idler', 'rubber', undefined, true)
add('power-switch', 'switch', 'clutch', 'chrome', 'power')

/** painted parts */
export const PART_TINT: Record<string, number> = {
  floor: FLOOR.hardTint,
  'floor-nozzle': TINT.nozzle,
  'motor-housing': TINT.housing,
  'body-shell': TINT.chassis,
  'pre-filter': TINT.preClean,
  'hepa-filter': TINT.hepa,
  'dust-heap': TINT.heap,
  'dust-bin': TINT.glass,
}

const byId = new Map(defs.map((d) => [d.id, d]))
export const PART_IDS = defs.map((d) => d.id)
export function partMeta(id: string): PartMeta {
  const m = byId.get(id)
  if (!m) throw new Error(`unknown part id: ${id}`)
  return m
}
export const LABEL_KINDS = [...new Set(defs.map((d) => d.labelKey.slice(L('').length)))]
