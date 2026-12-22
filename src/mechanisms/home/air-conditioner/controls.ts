import type { ControlDef, ReadoutDef, ShortcutDef, StatusChip } from '../../types'
import { carnotCop, compStatus, qCoolKw, qHotKw, stagesOf, wElecKw, type AcState } from './model'
import { NS } from './parts'
import { FAN_IDS, MODEL } from './spec'

export interface ControlApi {
  state: AcState
  t: (key: string, params?: Record<string, unknown>) => string
  n: (value: number, opts?: Intl.NumberFormatOptions) => string
}

export function createControls(): ControlDef[] {
  return [
    { kind: 'toggle', id: 'power', labelKey: `${NS}.ctrl.power`, bind: 'power' },
    {
      kind: 'slider',
      id: 'set',
      labelKey: `${NS}.ctrl.set`,
      min: MODEL.setMin,
      max: MODEL.setMax,
      step: 1,
      unit: '°C',
      bind: 'setTemp',
    },
    {
      kind: 'slider',
      id: 'out',
      labelKey: `${NS}.ctrl.out`,
      min: MODEL.outMin,
      max: MODEL.outMax,
      step: 1,
      unit: '°C',
      bind: 'outTemp',
    },
    {
      kind: 'segmented',
      id: 'fan',
      labelKey: `${NS}.ctrl.fan`,
      options: FAN_IDS.map((v) => ({ value: v, labelKey: `${NS}.ctrl.fan${v}` })),
      bind: 'fan',
    },
  ]
}

export function createReadouts({ state: s, t, n }: ControlApi): ReadoutDef[] {
  const R = `${NS}.readout`
  const f = (v: number, d = 0) => n(v, { minimumFractionDigits: d, maximumFractionDigits: d })
  return [
    { id: 'room', labelKey: `${R}.room`, big: true, get: () => f(s.roomTemp, 1) },
    { id: 'cooling', labelKey: `${R}.cooling`, big: true, get: () => f(qCoolKw(s), 1) },
    { id: 'set', labelKey: `${R}.set`, get: () => f(s.setTemp) },
    { id: 'comp', labelKey: `${R}.comp`, get: () => t(`${NS}.comp.${compStatus(s)}`) },
    { id: 'elec', labelKey: `${R}.elec`, get: () => f(wElecKw(s), 2) },
    { id: 'cop', labelKey: `${R}.cop`, get: () => (s.cop > 0 ? f(s.cop, 1) : '–') },
    { id: 'energy', labelKey: `${R}.energy`, get: () => f(s.energyKwh, 2) },
    { id: 'hot', labelKey: `${R}.hot`, detailOnly: true, get: () => f(qHotKw(s), 1) },
    { id: 'tevap', labelKey: `${R}.tevap`, detailOnly: true, get: () => f(s.tEvap) },
    { id: 'tcond', labelKey: `${R}.tcond`, detailOnly: true, get: () => f(s.tCond) },
    { id: 'plow', labelKey: `${R}.plow`, detailOnly: true, get: () => f(stagesOf(s).low, 1) },
    { id: 'phigh', labelKey: `${R}.phigh`, detailOnly: true, get: () => f(stagesOf(s).high, 1) },
    {
      id: 'tdis',
      labelKey: `${R}.tdis`,
      detailOnly: true,
      get: () => (s.run > 0.02 ? f(stagesOf(s).discharge) : '–'),
    },
    {
      id: 'tliq',
      labelKey: `${R}.tliq`,
      detailOnly: true,
      get: () => (s.run > 0.02 ? f(stagesOf(s).liquid) : '–'),
    },
    {
      id: 'carnot',
      labelKey: `${R}.carnot`,
      detailOnly: true,
      get: () => (s.cop > 0 ? f(carnotCop(s), 1) : '–'),
    },
  ]
}

export function createStatus(s: AcState): () => StatusChip[] {
  return () => {
    const out: StatusChip[] = []
    if (s.compOn) out.push({ labelKey: `${NS}.status.cooling` })
    if (s.compOn && s.outTemp >= 40) out.push({ labelKey: `${NS}.status.hot`, hot: true })
    return out
  }
}

export function createShortcuts(s: AcState): ShortcutDef[] {
  const step = (d: number) => () => {
    s.setTemp = Math.min(MODEL.setMax, Math.max(MODEL.setMin, s.setTemp + d))
  }
  return [
    { key: ' ', labelKey: `${NS}.shortcut.power`, down: () => (s.power = !s.power) },
    { key: 'arrowup', labelKey: `${NS}.shortcut.set`, down: step(1) },
    { key: 'arrowdown', labelKey: `${NS}.shortcut.set`, down: step(-1) },
  ]
}
