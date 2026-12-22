// Part ids, label keys, colour groups, materials and flow ids (docs/mechanisms/blood-pressure-monitor.md §3).
// Blueprint groups reuse the central palette keys; see looks.ts.
import type { MaterialRole } from '@/stage/looks'
import {
  ARM,
  ARTERY,
  BLOOD,
  BOARD,
  BUTTON,
  CASE,
  CUFF,
  DISPLAY,
  GRAPH,
  HUMERUS,
  SENSOR,
} from './spec'

export const NS = 'mech.blood-pressure-monitor'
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

// the arm and the cuff (cut open on the section plane)
add('arm-tissue', 'arm', 'output', 'paint', undefined, true)
add('humerus', 'bone', 'fork', 'paint', undefined, true)
add('brachial-artery', 'artery', 'clutch', 'paint', undefined, true)
add('blood', 'blood', 'clutch', 'paint', undefined, true)
add('cuff-bladder', 'bladder', 'idler', 'paint', 'inflate', true)
add('cuff-sleeve', 'sleeve', 'input', 'paint', undefined, true)
add('cuff-port', 'port', 'brass', 'brass', 'inflate', true)
add('air-hose', 'hose', 'counter', 'rubber', 'inflate', true)
// the monitor: the front wall is cut away, everything else stays behind the plane
add('monitor-case', 'case', 'case', 'paint', undefined, true)
add('display', 'display', 'output', 'rubber', undefined, true)
add('display-digits', 'digits', 'synchro', 'paint', undefined, true)
add('start-button', 'button', 'clutch', 'paint', undefined, true)
add('air-pump', 'pump', 'main', 'dark', 'inflate')
add('release-valve', 'valve', 'brass', 'brass', 'bleed')
add('pressure-sensor', 'sensor', 'synchro', 'paint')
add('control-board', 'board', 'counter', 'paint')
add('microcontroller', 'mcu', 'main', 'rubber')
add('internal-tubes', 'tubes', 'idler', 'rubber', 'inflate')
// the live graph
add('graph-panel', 'graphPanel', 'case', 'paint')
add('graph-axes', 'graphAxes', 'fork', 'paint')
add('envelope-bars', 'bars', 'main', 'paint')
add('envelope-ribbon', 'ribbon', 'brass', 'paint')
add('threshold-lines', 'threshold', 'clutch', 'paint')
add('graph-cursor', 'cursor', 'output', 'paint')
add('result-markers', 'markers', 'synchro', 'paint')

/** painted parts are not red: each gets its own tint (colours live in spec.ts) */
export const PART_TINT: Record<string, number> = {
  'arm-tissue': ARM.skin,
  humerus: HUMERUS.bone,
  'brachial-artery': ARTERY.tint,
  blood: BLOOD.tint,
  'cuff-bladder': CUFF.bladderTint,
  'cuff-sleeve': CUFF.clothTint,
  'monitor-case': CASE.tint,
  'display-digits': DISPLAY.color,
  'start-button': BUTTON.tint,
  'pressure-sensor': SENSOR.tint,
  'control-board': BOARD.tint,
  'graph-panel': GRAPH.colors.panel,
  'graph-axes': GRAPH.colors.axes,
  'envelope-bars': GRAPH.colors.bars,
  'envelope-ribbon': GRAPH.colors.ribbon,
  'threshold-lines': GRAPH.colors.threshold,
  'graph-cursor': GRAPH.colors.cursor,
  'result-markers': GRAPH.colors.sys,
}

const byId = new Map(defs.map((d) => [d.id, d]))
export const PART_IDS = defs.map((d) => d.id)
export function partMeta(id: string): PartMeta {
  const m = byId.get(id)
  if (!m) throw new Error(`unknown part id: ${id}`)
  return m
}
export const LABEL_KINDS = [...new Set(defs.map((d) => d.labelKey.slice(L('').length)))]
