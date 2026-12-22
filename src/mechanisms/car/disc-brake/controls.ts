import type { ControlDef, ReadoutDef, ShortcutDef, StatusChip } from '../../types'
import {
  bar,
  clampForce,
  decelG,
  fading,
  heatKw,
  hydraulicGain,
  linePressure,
  muAt,
  speedKmh,
  torqueNm,
  type BrakeState,
} from './model'
import { NS } from './parts'
import { MODEL, PHYS } from './spec'

export interface ControlApi {
  state: BrakeState
  t: (key: string, params?: Record<string, unknown>) => string
  n: (value: number, opts?: Intl.NumberFormatOptions) => string
}

export function createControls(): ControlDef[] {
  return [
    {
      kind: 'hold',
      id: 'brake',
      labelKey: `${NS}.ctrl.brake`,
      hintKey: `${NS}.ctrl.brakeHint`,
      bind: 'hold',
      key: ' ',
    },
    {
      kind: 'slider',
      id: 'force',
      labelKey: `${NS}.ctrl.force`,
      min: MODEL.forceMin,
      max: PHYS.pedalMaxN,
      step: 10,
      unit: 'N',
      bind: 'force',
    },
    {
      kind: 'slider',
      id: 'cruise',
      labelKey: `${NS}.ctrl.cruise`,
      min: 0,
      max: MODEL.cruiseMax,
      step: 5,
      unit: 'km/h',
      bind: 'cruise',
    },
  ]
}

export function createReadouts({ state: s, n }: ControlApi): ReadoutDef[] {
  const R = `${NS}.readout`
  const f = (v: number, d = 0) => n(v, { minimumFractionDigits: d, maximumFractionDigits: d })
  return [
    { id: 'speed', labelKey: `${R}.speed`, big: true, get: () => f(speedKmh(s)) },
    { id: 'decel', labelKey: `${R}.decel`, big: true, get: () => f(decelG(s), 2) + ' g' },
    { id: 'pressure', labelKey: `${R}.pressure`, get: () => f(bar(linePressure(s)), 1) },
    { id: 'clamp', labelKey: `${R}.clamp`, get: () => f(clampForce(s) / 1000, 1) },
    { id: 'torque', labelKey: `${R}.torque`, get: () => f(torqueNm(s)) },
    { id: 'temp', labelKey: `${R}.temp`, get: () => f(s.temp) },
    { id: 'dist', labelKey: `${R}.dist`, get: () => f(s.stopDist) },
    { id: 'mu', labelKey: `${R}.mu`, detailOnly: true, get: () => f(muAt(s.temp), 2) },
    { id: 'heat', labelKey: `${R}.heat`, detailOnly: true, get: () => f(heatKw(s)) },
    { id: 'gain', labelKey: `${R}.gain`, detailOnly: true, get: () => `×${f(hydraulicGain, 1)}` },
  ]
}

export function createStatus(s: BrakeState): () => StatusChip[] {
  return () => {
    const out: StatusChip[] = []
    if (s.braking) out.push({ labelKey: `${NS}.status.braking` })
    if (fading(s)) out.push({ labelKey: `${NS}.status.fade`, hot: true })
    return out
  }
}

export function createShortcuts(s: BrakeState): ShortcutDef[] {
  const step = (d: number) => () => {
    s.cruise = Math.min(MODEL.cruiseMax, Math.max(0, s.cruise + d))
  }
  return [
    {
      key: ' ',
      labelKey: `${NS}.shortcut.brake`,
      down: () => (s.hold = true),
      up: () => (s.hold = false),
    },
    { key: 'arrowup', labelKey: `${NS}.shortcut.cruise`, down: step(MODEL.cruiseKeyStep) },
    { key: 'arrowdown', labelKey: `${NS}.shortcut.cruise`, down: step(-MODEL.cruiseKeyStep) },
  ]
}
