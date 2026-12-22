// Part ids, label keys, colour groups, materials and flow ids (docs/mechanisms/rice-cooker.md §3).
// Blueprint groups reuse the central palette keys; see looks.ts.
// Parts that glow (the heater element, the ferrite disc, the lamp) have no flow id,
// because the power-flow glow would overwrite their emissive colour.
import type { MaterialRole } from '@/stage/looks'
import { LAMP_TINT, LEVER_TINT, SHELL_TINT } from './spec'

export const NS = 'mech.rice-cooker'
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
add('inner-pot', 'pot', 'counter', 'steel', undefined, true)
add('lid', 'lid', 'case', 'paint', undefined, true)
add('steam-vent', 'vent', 'output', 'chrome', undefined, true)
add('water', 'water', 'input', 'glass', undefined, true)
add('rice', 'rice', 'idler', 'paint', undefined, true)
add('steam', 'steam', 'case', 'glass', undefined, true)
add('heating-plate', 'plate', 'main', 'cast', 'heat', true)
add('heater-element', 'element', 'clutch', 'dark', undefined, true)
add('thermal-sensor', 'sensor', 'brass', 'brass', 'sense')
add('sensor-spring', 'sensorSpring', 'fork', 'steel')
add('ferrite-disc', 'ferrite', 'synchro', 'dark')
add('magnet', 'magnet', 'clutch', 'paint', 'sense')
add('release-spring', 'releaseSpring', 'fork', 'steel')
add('cook-lever', 'lever', 'synchro', 'paint')
add('power-contacts', 'contacts', 'brass', 'brass', 'mains')
add('warm-thermostat', 'bimetal', 'friction', 'fork', 'warm')
add('warm-lamp', 'lamp', 'output', 'paint')

/** painted parts: the body is warm white, the lever red, the lamp dark amber until it lights; the magnet is red */
export const PART_TINT: Record<string, number> = {
  body: SHELL_TINT,
  lid: SHELL_TINT,
  rice: 0xe8dcb8,
  'cook-lever': LEVER_TINT,
  magnet: LEVER_TINT,
  'warm-lamp': LAMP_TINT,
}

const byId = new Map(defs.map((d) => [d.id, d]))
export const PART_IDS = defs.map((d) => d.id)
export function partMeta(id: string): PartMeta {
  const m = byId.get(id)
  if (!m) throw new Error(`unknown part id: ${id}`)
  return m
}
export const LABEL_KINDS = [...new Set(defs.map((d) => d.labelKey.slice(L('').length)))]
