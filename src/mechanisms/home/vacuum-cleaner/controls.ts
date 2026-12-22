import type { ControlDef, ReadoutDef, ShortcutDef, StatusChip } from '../../types'
import {
  accelG,
  airPower,
  cutSizeUm,
  efficiency,
  emptyBin,
  flowLps,
  inletSpeed,
  isClogged,
  isFull,
  motorRpm,
  nozzleKPa,
  operating,
  suctionKPa,
  type VacState,
} from './model'
import { NS } from './parts'
import { MODEL } from './spec'

export interface ControlApi {
  state: VacState
  t: (key: string, params?: Record<string, unknown>) => string
  n: (value: number, opts?: Intl.NumberFormatOptions) => string
}

export function createControls(): ControlDef[] {
  return [
    {
      kind: 'segmented',
      id: 'power',
      labelKey: `${NS}.ctrl.power`,
      bind: 'level',
      options: ['0', '1', '2', '3'].map((v) => ({ value: v, labelKey: `${NS}.ctrl.power${v}` })),
    },
    { kind: 'toggle', id: 'blocked', labelKey: `${NS}.ctrl.blocked`, bind: 'blocked' },
    {
      kind: 'slider',
      id: 'clog',
      labelKey: `${NS}.ctrl.clog`,
      min: 0,
      max: MODEL.clogMax,
      step: 1,
      unit: '%',
      bind: 'clog',
    },
    {
      kind: 'segmented',
      id: 'floor',
      labelKey: `${NS}.ctrl.floor`,
      bind: 'floor',
      options: ['hard', 'carpet'].map((v) => ({ value: v, labelKey: `${NS}.ctrl.floor_${v}` })),
    },
  ]
}

export function createReadouts({ state: s, n }: ControlApi): ReadoutDef[] {
  const R = `${NS}.readout`
  const f = (v: number, d = 0) => n(v, { minimumFractionDigits: d, maximumFractionDigits: d })
  const dash = '—'
  const running = () => operating(s).q > 0
  return [
    { id: 'suction', labelKey: `${R}.suction`, big: true, get: () => f(suctionKPa(s), 1) },
    { id: 'flow', labelKey: `${R}.flow`, big: true, get: () => f(flowLps(s), 1) },
    { id: 'power', labelKey: `${R}.power`, get: () => f(airPower(s)) },
    { id: 'bin', labelKey: `${R}.bin`, get: () => `${f(s.binFill * 100)} %` },
    { id: 'nozzle', labelKey: `${R}.nozzle`, detailOnly: true, get: () => f(nozzleKPa(s), 1) },
    {
      id: 'inlet',
      labelKey: `${R}.inlet`,
      detailOnly: true,
      get: () => f(inletSpeed(operating(s).q), 1),
    },
    {
      id: 'accel',
      labelKey: `${R}.accel`,
      detailOnly: true,
      get: () => f(accelG(operating(s).q)),
    },
    {
      id: 'cut',
      labelKey: `${R}.cut`,
      detailOnly: true,
      get: () => (running() ? f(Math.min(999, cutSizeUm(operating(s).q)), 1) : dash),
    },
    {
      id: 'collected',
      labelKey: `${R}.collected`,
      detailOnly: true,
      get: () => (running() ? `${f(efficiency(s) * 100)} %` : dash),
    },
    { id: 'rpm', labelKey: `${R}.rpm`, detailOnly: true, get: () => f(motorRpm(s)) },
  ]
}

export function createStatus(s: VacState): () => StatusChip[] {
  return () => {
    const out: StatusChip[] = []
    if (s.blocked) out.push({ labelKey: `${NS}.status.blocked`, hot: true })
    if (isClogged(s)) out.push({ labelKey: `${NS}.status.clogged`, hot: true })
    if (isFull(s)) out.push({ labelKey: `${NS}.status.full`, hot: true })
    return out
  }
}

export function createShortcuts(s: VacState): ShortcutDef[] {
  const level = (v: string): ShortcutDef => ({
    key: v,
    labelKey: `${NS}.shortcut.power`,
    down: () => (s.level = v),
  })
  return [
    level('0'),
    level('1'),
    level('2'),
    level('3'),
    { key: 'b', labelKey: `${NS}.shortcut.blocked`, down: () => (s.blocked = !s.blocked) },
    { key: 'e', labelKey: `${NS}.shortcut.empty`, down: () => emptyBin(s) },
  ]
}
