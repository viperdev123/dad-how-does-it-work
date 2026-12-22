import type { ControlDef, ReadoutDef, ShortcutDef, StatusChip } from '../../types'
import { mapOf, pressureGain, pulseHeight, regimeOf, type BpState } from './model'
import { NS } from './parts'
import { MODEL } from './spec'

export interface ControlApi {
  state: BpState
  t: (key: string, params?: Record<string, unknown>) => string
  n: (value: number, opts?: Intl.NumberFormatOptions) => string
}

export function createControls(): ControlDef[] {
  return [
    {
      kind: 'slider',
      id: 'sbp',
      labelKey: `${NS}.ctrl.sbp`,
      min: MODEL.sbpMin,
      max: MODEL.sbpMax,
      step: 1,
      unit: 'mmHg',
      bind: 'sbp',
    },
    {
      kind: 'slider',
      id: 'dbp',
      labelKey: `${NS}.ctrl.dbp`,
      min: MODEL.dbpMin,
      max: MODEL.dbpMax,
      step: 1,
      unit: 'mmHg',
      bind: 'dbp',
    },
    {
      kind: 'slider',
      id: 'hr',
      labelKey: `${NS}.ctrl.hr`,
      min: MODEL.hrMin,
      max: MODEL.hrMax,
      step: 1,
      unit: '/min',
      bind: 'hr',
    },
    {
      kind: 'slider',
      id: 'tight',
      labelKey: `${NS}.ctrl.tight`,
      min: MODEL.tightMin,
      max: MODEL.tightMax,
      step: 5,
      unit: '%',
      bind: 'tight',
    },
    { kind: 'toggle', id: 'run', labelKey: `${NS}.ctrl.run`, bind: 'running' },
  ]
}

export function createReadouts({ state: s, t, n }: ControlApi): ReadoutDef[] {
  const R = `${NS}.readout`
  const f = (v: number, d = 0) => n(v, { minimumFractionDigits: d, maximumFractionDigits: d })
  const res = (pick: (r: NonNullable<BpState['result']>) => number) => () =>
    s.finished && s.result ? f(pick(s.result)) : '—'
  return [
    { id: 'cuff', labelKey: `${R}.cuff`, big: true, get: () => f(s.pCuff) },
    {
      id: 'pulse-height',
      labelKey: `${R}.pulseHeight`,
      big: true,
      get: () => f(pulseHeight(s), 1),
    },
    { id: 'sys', labelKey: `${R}.sys`, get: res((r) => r.sys) },
    { id: 'dia', labelKey: `${R}.dia`, get: res((r) => r.dia) },
    { id: 'pulse', labelKey: `${R}.pulse`, get: res((r) => r.pulse) },
    {
      id: 'flow',
      labelKey: `${R}.flow`,
      get: () => t(`${R}.flowState.${regimeOf(s.pBase * pressureGain(s.tight), s.sbp, s.dbp)}`),
    },
    { id: 'map', labelKey: `${R}.map`, detailOnly: true, get: res((r) => r.map) },
    {
      id: 'map-true',
      labelKey: `${R}.mapTrue`,
      detailOnly: true,
      get: () => f(mapOf(s.sbp, s.dbp)),
    },
    { id: 'pa', labelKey: `${R}.pa`, detailOnly: true, get: () => f(s.pa) },
    {
      id: 'phase',
      labelKey: `${R}.phase`,
      detailOnly: true,
      get: () => t(`${R}.phaseName.${s.phase}`),
    },
    { id: 'beats', labelKey: `${R}.beats`, detailOnly: true, get: () => String(s.beatsA.length) },
  ]
}

export function createStatus(s: BpState): () => StatusChip[] {
  return () => {
    const out: StatusChip[] = []
    if (s.phase === 'inflate' || s.phase === 'hold')
      out.push({ labelKey: `${NS}.status.inflating`, hot: true })
    if (s.phase === 'deflate') out.push({ labelKey: `${NS}.status.bleeding` })
    if (s.finished && s.result) out.push({ labelKey: `${NS}.status.done` })
    if (s.finished && s.error) out.push({ labelKey: `${NS}.status.error` })
    return out
  }
}

export function createShortcuts(s: BpState): ShortcutDef[] {
  return [{ key: ' ', labelKey: `${NS}.shortcut.run`, down: () => (s.running = !s.running) }]
}
