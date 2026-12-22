import type { ControlDef, ReadoutDef, ShortcutDef, StatusChip } from '../../types'
import {
  FINAL_RATIO,
  clutchState,
  currentRatio,
  snapshot,
  speedKmh,
  rollerThrustNow,
  springThrustNow,
  wheelRpm,
  type CvtState,
} from './model'
import { NS } from './parts'
import { MODEL } from './spec'

export interface ControlApi {
  state: CvtState
  t: (key: string, params?: Record<string, unknown>) => string
  n: (value: number, opts?: Intl.NumberFormatOptions) => string
}

export function createControls(): ControlDef[] {
  return [
    {
      kind: 'slider',
      id: 'throttle',
      labelKey: `${NS}.ctrl.throttle`,
      min: 0,
      max: 100,
      step: 5,
      unit: '%',
      bind: 'throttle',
    },
    {
      kind: 'slider',
      id: 'slope',
      labelKey: `${NS}.ctrl.slope`,
      min: 0,
      max: MODEL.slopeMax,
      step: 1,
      unit: '%',
      bind: 'slope',
    },
    {
      kind: 'hold',
      id: 'boost',
      labelKey: `${NS}.ctrl.boost`,
      hintKey: `${NS}.ctrl.boostHint`,
      bind: 'boost',
      key: ' ',
    },
  ]
}

export function createReadouts({ state: s, n, t }: ControlApi): ReadoutDef[] {
  const R = `${NS}.readout`
  const f = (v: number, d = 0) => n(v, { minimumFractionDigits: d, maximumFractionDigits: d })
  return [
    { id: 'rpm', labelKey: `${R}.rpm`, big: true, get: () => f(Math.round(s.rpm / 10) * 10) },
    { id: 'speed', labelKey: `${R}.speed`, big: true, get: () => f(speedKmh(s)) },
    { id: 'ratio', labelKey: `${R}.ratio`, get: () => `${f(currentRatio(s), 2)} : 1` },
    { id: 'rDrive', labelKey: `${R}.rDrive`, get: () => f(snapshot(s).rDrive, 1) },
    { id: 'rDriven', labelKey: `${R}.rDriven`, get: () => f(snapshot(s).rDriven, 1) },
    { id: 'clutch', labelKey: `${R}.clutch`, get: () => t(`${NS}.clutchState.${clutchState(s)}`) },
    { id: 'wheelRpm', labelKey: `${R}.wheelRpm`, detailOnly: true, get: () => f(wheelRpm(s)) },
    {
      id: 'rollerForce',
      labelKey: `${R}.rollerForce`,
      detailOnly: true,
      get: () => f(rollerThrustNow(s)),
    },
    {
      id: 'beltForce',
      labelKey: `${R}.beltForce`,
      detailOnly: true,
      get: () => f(springThrustNow(s)),
    },
    { id: 'torque', labelKey: `${R}.torque`, detailOnly: true, get: () => f(s.engineNm, 1) },
    {
      id: 'total',
      labelKey: `${R}.total`,
      detailOnly: true,
      get: () => `${f(currentRatio(s) * FINAL_RATIO, 1)} : 1`,
    },
  ]
}

export function createStatus(s: CvtState): () => StatusChip[] {
  return () => {
    const c = clutchState(s)
    const out: StatusChip[] = [{ labelKey: `${NS}.status.${c}`, hot: c === 'slipping' }]
    return out
  }
}

export function createShortcuts(s: CvtState): ShortcutDef[] {
  const thr = (d: number) => () => {
    s.throttle = Math.min(100, Math.max(0, s.throttle + d))
  }
  const hill = (d: number) => () => {
    s.slope = Math.min(MODEL.slopeMax, Math.max(0, s.slope + d))
  }
  return [
    {
      key: ' ',
      labelKey: `${NS}.shortcut.boost`,
      down: () => (s.boost = true),
      up: () => (s.boost = false),
    },
    { key: 'arrowup', labelKey: `${NS}.shortcut.throttle`, down: thr(MODEL.throttleKeyStep) },
    { key: 'arrowdown', labelKey: `${NS}.shortcut.throttle`, down: thr(-MODEL.throttleKeyStep) },
    { key: 'h', labelKey: `${NS}.shortcut.hill`, down: hill(MODEL.slopeKeyStep) },
  ]
}
