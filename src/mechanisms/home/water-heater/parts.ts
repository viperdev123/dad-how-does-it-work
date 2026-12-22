// Part ids, label keys, colour groups, materials and flow ids (docs/mechanisms/water-heater.md §3).
// Parts that change colour with temperature (pipes, chamber, water, element, drops) have no flow id,
// because the power-flow glow would overwrite their tint.
import type { MaterialRole } from '@/stage/looks'

export const NS = 'mech.water-heater'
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
add('wall-socket', 'socket', 'case', 'paint', 'power')
add('housing', 'housing', 'case', 'paint', undefined, true)
add('temp-knob', 'knob', 'clutch', 'paint')
add('tap-valve', 'tapValve', 'brass', 'brass')
add('tap-handle', 'tapHandle', 'clutch', 'paint')
add('inlet-pipe', 'inletPipe', 'input', 'steel')
add('flow-sensor', 'sensor', 'counter', 'steel', undefined, true)
add('flow-piston', 'piston', 'synchro', 'fork')
add('flow-magnet', 'magnet', 'clutch', 'paint')
add('flow-spring', 'spring', 'idler', 'steel')
add('reed-switch', 'reed', 'brass', 'brass', 'power')
add('connecting-pipe', 'connectPipe', 'input', 'steel')
add('heating-chamber', 'chamber', 'main', 'steel', undefined, true)
add('chamber-water', 'water', 'input', 'glass', undefined, true)
add('heating-element', 'element', 'output', 'steel')
add('thermal-cutout', 'cutout', 'idler', 'cast', 'power', true)
add('bimetal-disc', 'bimetal', 'brass', 'brass')
add('relief-valve', 'relief', 'synchro', 'chrome')
add('outlet-pipe', 'outletPipe', 'main', 'steel')
add('elcb', 'elcb', 'fork', 'paint', 'power')
add('test-button', 'testButton', 'synchro', 'paint')
add('reset-lever', 'lever', 'output', 'paint')
add('wiring', 'wiring', 'clutch', 'paint', 'power')
add('earth-wire', 'earth', 'idler', 'paint', 'earth')
add('power-cord', 'cord', 'friction', 'rubber', 'power')
add('plug', 'plug', 'friction', 'rubber', 'power')
add('shower-hose', 'hose', 'fork', 'shaft')
add('shower-head', 'head', 'main', 'chrome')
add('shower-nozzles', 'nozzles', 'friction', 'rubber')
add('water-drops', 'drops', 'input', 'glass')

/** painted parts: white body, coloured knobs and wires, not the default red */
export const PART_TINT: Record<string, number> = {
  housing: 0xf1f2ee,
  'wall-socket': 0xf3f3ee,
  'temp-knob': 0x2f7fe0,
  'tap-handle': 0xd9372b,
  'flow-magnet': 0xd9372b,
  elcb: 0xe3e7ec,
  'test-button': 0xf2b632,
  'reset-lever': 0x252b35,
  wiring: 0xd9372b,
  'earth-wire': 0x7bc043,
}

const byId = new Map(defs.map((d) => [d.id, d]))
export const PART_IDS = defs.map((d) => d.id)
export function partMeta(id: string): PartMeta {
  const m = byId.get(id)
  if (!m) throw new Error(`unknown part id: ${id}`)
  return m
}
export const LABEL_KINDS = [...new Set(defs.map((d) => d.labelKey.slice(L('').length)))]
