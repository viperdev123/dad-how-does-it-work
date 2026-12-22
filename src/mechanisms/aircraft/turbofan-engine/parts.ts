// Part ids, label keys, colour groups, materials and flow ids (docs/mechanisms/turbofan-engine.md §3).
// Blueprint groups reuse the central palette keys; see looks.ts.
import type { MaterialRole } from '@/stage/looks'

export const NS = 'mech.turbofan-engine'
const L = (kind: string) => `${NS}.part.${kind}`

export interface PartMeta {
  id: string
  labelKey: string
  group: string
  material: MaterialRole
  flowId?: string
  /** colour for `paint` parts */
  tint?: number
  clip?: boolean
}

const defs: PartMeta[] = []
// every part is cut in half by the cutaway: the engine is shown as a half section
const add = (
  id: string,
  kind: string,
  group: string,
  material: MaterialRole,
  flowId?: string,
  tint?: number,
) => defs.push({ id, labelKey: L(kind), group, material, flowId, tint, clip: true })

add('nacelle', 'nacelle', 'case', 'paint', undefined, 0xe8ecf1)
add('spinner', 'spinner', 'case', 'paint', undefined, 0xd5dce5)
add('fan-disc', 'fanDisc', 'input', 'dark', 'lp')
add('fan-blades', 'fanBlades', 'input', 'steel', 'lp')
add('bypass-vanes', 'bypassVanes', 'counter', 'fork', 'bypass')
add('core-casing', 'coreCasing', 'case', 'cast')
add('lp-compressor-rotor', 'lpcRotor', 'input', 'steel', 'lp')
add('lp-compressor-stators', 'lpcStators', 'counter', 'fork')
add('hp-compressor-rotor', 'hpcRotor', 'main', 'steel', 'hp')
add('hp-compressor-stators', 'hpcStators', 'counter', 'fork')
add('combustor-liner', 'liner', 'synchro', 'dark')
add('fuel-nozzles', 'fuelNozzles', 'brass', 'brass', 'fuel')
add('hp-turbine-nozzle', 'hptNozzle', 'clutch', 'dark')
add('hp-turbine', 'hpt', 'clutch', 'dark')
add('lp-turbine-rotor', 'lptRotor', 'input', 'steel')
add('lp-turbine-stators', 'lptStators', 'counter', 'fork')
add('exhaust-plug', 'plug', 'output', 'dark')
add('lp-shaft', 'lpShaft', 'input', 'shaft', 'lp')
add('hp-shaft', 'hpShaft', 'main', 'shaft', 'hp')
add('bearings', 'bearings', 'brass', 'chrome')

const byId = new Map(defs.map((d) => [d.id, d]))
export const PART_IDS = defs.map((d) => d.id)
export function partMeta(id: string): PartMeta {
  const m = byId.get(id)
  if (!m) throw new Error(`unknown part id: ${id}`)
  return m
}
export const LABEL_KINDS = [...new Set(defs.map((d) => d.labelKey.slice(L('').length)))]
