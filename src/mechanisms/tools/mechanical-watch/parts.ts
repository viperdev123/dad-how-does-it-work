// Part ids, label keys, colour groups, materials and flow ids (docs/mechanisms/mechanical-watch.md §4).
// Blueprint groups follow the energy path: spring (clutch), train (main), escapement (synchro),
// balance (input), hands (output), motion works (counter), winding (idler), bridges (fork).
import type { MaterialRole } from '@/stage/looks'
import { TINT } from './spec'

export const NS = 'mech.mechanical-watch'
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

add('case', 'case', 'case', 'chrome', undefined, true)
add('crystal', 'crystal', 'case', 'glass', undefined, true)
add('dial', 'dial', 'output', 'paint', undefined, true)
add('hour-hand', 'hourHand', 'output', 'steel', 'hands')
add('minute-hand', 'minuteHand', 'output', 'steel', 'hands')
add('seconds-hand', 'secondsHand', 'output', 'paint', 'hands')
add('crown', 'crown', 'idler', 'chrome', 'wind')
add('stem', 'stem', 'idler', 'shaft', 'wind')
add('crown-wheel', 'crownWheel', 'idler', 'brass', 'wind')
add('ratchet-wheel', 'ratchet', 'idler', 'steel', 'wind')
add('barrel', 'barrel', 'clutch', 'brass', 'spring')
add('mainspring', 'mainspring', 'clutch', 'dark', 'spring')
add('centre-wheel', 'centreWheel', 'main', 'brass', 'train')
add('third-wheel', 'thirdWheel', 'main', 'brass', 'train')
add('fourth-wheel', 'fourthWheel', 'main', 'brass', 'train')
add('escape-wheel', 'escapeWheel', 'synchro', 'steel', 'escape')
add('pallet-fork', 'palletFork', 'synchro', 'fork', 'escape')
add('balance-wheel', 'balanceWheel', 'input', 'brass', 'balance')
add('hairspring', 'hairspring', 'input', 'shaft', 'balance')
add('cannon-pinion', 'cannonPinion', 'counter', 'steel', 'hands')
add('minute-wheel', 'minuteWheel', 'counter', 'steel', 'hands')
add('hour-wheel', 'hourWheel', 'counter', 'brass', 'hands')
add('main-plate', 'mainPlate', 'case', 'cast')
add('barrel-bridge', 'barrelBridge', 'fork', 'steel')
add('train-bridge', 'trainBridge', 'fork', 'steel')
add('pallet-bridge', 'palletBridge', 'fork', 'steel')
add('balance-cock', 'balanceCock', 'fork', 'steel')
add('jewels', 'jewels', 'clutch', 'paint')
add('screws', 'screws', 'fork', 'dark')

/** the dial is cream and the jewels are ruby (paint takes a tint; the seconds hand keeps the red) */
export const PART_TINT: Record<string, number> = { dial: TINT.dial, jewels: TINT.ruby }

const byId = new Map(defs.map((d) => [d.id, d]))
export const PART_IDS = defs.map((d) => d.id)
export function partMeta(id: string): PartMeta {
  const m = byId.get(id)
  if (!m) throw new Error(`unknown part id: ${id}`)
  return m
}
export const LABEL_KINDS = [...new Set(defs.map((d) => d.labelKey.slice(L('').length)))]
export const BRIDGE_IDS = ['barrel-bridge', 'train-bridge', 'pallet-bridge', 'balance-cock']
