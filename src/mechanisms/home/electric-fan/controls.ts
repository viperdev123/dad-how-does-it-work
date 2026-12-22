import type { ControlDef, ReadoutDef, ShortcutDef, StatusChip } from '../../types'
import {
  airSpeed,
  airflow,
  crankOmega,
  isSwinging,
  rpm,
  shaftPower,
  slipPct,
  swingDeg,
  swingMaxDeg,
  swingPeriod,
  tapVoltage,
  reduction,
  rpmOf,
  type FanState,
} from './model'
import { NS } from './parts'
import { MODEL } from './spec'

export interface ControlApi {
  state: FanState
  t: (key: string, params?: Record<string, unknown>) => string
  n: (value: number, opts?: Intl.NumberFormatOptions) => string
}

export function createControls(): ControlDef[] {
  return [
    {
      kind: 'segmented',
      id: 'speed',
      labelKey: `${NS}.ctrl.speed`,
      bind: 'level',
      options: ['0', '1', '2', '3'].map((v) => ({ value: v, labelKey: `${NS}.ctrl.speed${v}` })),
    },
    { kind: 'toggle', id: 'oscillate', labelKey: `${NS}.ctrl.oscillate`, bind: 'oscillate' },
    {
      kind: 'slider',
      id: 'tilt',
      labelKey: `${NS}.ctrl.tilt`,
      min: MODEL.tiltMin,
      max: MODEL.tiltMax,
      step: 1,
      unit: '°',
      bind: 'tilt',
    },
  ]
}

export function createReadouts({ state: s, n }: ControlApi): ReadoutDef[] {
  const R = `${NS}.readout`
  const f = (v: number, d = 0) => n(v, { minimumFractionDigits: d, maximumFractionDigits: d })
  const dash = '—'
  return [
    { id: 'rpm', labelKey: `${R}.rpm`, big: true, get: () => f(rpm(s)) },
    { id: 'airflow', labelKey: `${R}.airflow`, big: true, get: () => f(airflow(s.omega), 1) },
    { id: 'airspeed', labelKey: `${R}.airspeed`, get: () => f(airSpeed(s.omega), 1) },
    {
      id: 'angle',
      labelKey: `${R}.angle`,
      get: () =>
        `${swingDeg(s) < -0.5 ? '−' : swingDeg(s) > 0.5 ? '+' : ''}${f(Math.abs(swingDeg(s)))}°`,
    },
    { id: 'range', labelKey: `${R}.range`, get: () => `± ${f(swingMaxDeg())}°` },
    {
      id: 'period',
      labelKey: `${R}.period`,
      get: () => (isSwinging(s) ? f(swingPeriod(s.omega), 1) : dash),
    },
    { id: 'tap', labelKey: `${R}.tap`, detailOnly: true, get: () => `${f(tapVoltage(s) * 100)} %` },
    {
      id: 'slip',
      labelKey: `${R}.slip`,
      detailOnly: true,
      get: () => (s.omega > 1 ? `${f(slipPct(s.omega), 1)} %` : dash),
    },
    { id: 'power', labelKey: `${R}.power`, detailOnly: true, get: () => f(shaftPower(s.omega), 1) },
    {
      id: 'crank',
      labelKey: `${R}.crank`,
      detailOnly: true,
      get: () => f(rpmOf(crankOmega(s.omega)), 1),
    },
    {
      id: 'reduction',
      labelKey: `${R}.reduction`,
      detailOnly: true,
      get: () => `${f(reduction)} : 1`,
    },
  ]
}

export function createStatus(s: FanState): () => StatusChip[] {
  return () => {
    const out: StatusChip[] = []
    if (isSwinging(s)) out.push({ labelKey: `${NS}.status.swinging` })
    if (s.omega > 1 && tapVoltage(s) === 0) out.push({ labelKey: `${NS}.status.coasting` })
    if (Math.abs(s.tilt) > 3) out.push({ labelKey: `${NS}.status.tilted` })
    return out
  }
}

export function createShortcuts(s: FanState): ShortcutDef[] {
  const level = (v: string): ShortcutDef => ({
    key: v,
    labelKey: `${NS}.shortcut.speed`,
    down: () => (s.level = v),
  })
  return [
    level('0'),
    level('1'),
    level('2'),
    level('3'),
    { key: 'o', labelKey: `${NS}.shortcut.oscillate`, down: () => (s.oscillate = !s.oscillate) },
  ]
}
