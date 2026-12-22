import type { ControlDef, ReadoutDef, ShortcutDef, StatusChip } from '../../types'
import {
  ballTurns,
  camAngle,
  inkLength,
  inkVolume,
  penLabel,
  springCompression,
  springForce,
  tipOut,
  type PenState,
} from './model'
import { NS } from './parts'
import { PHYS } from './spec'

export interface ControlApi {
  state: PenState
  t: (key: string, params?: Record<string, unknown>) => string
  n: (value: number, opts?: Intl.NumberFormatOptions) => string
}

export function createControls(): ControlDef[] {
  return [
    {
      kind: 'hold',
      id: 'click',
      labelKey: `${NS}.ctrl.click`,
      hintKey: `${NS}.ctrl.clickHint`,
      bind: 'pressing',
      key: ' ',
    },
    {
      kind: 'slider',
      id: 'write',
      labelKey: `${NS}.ctrl.write`,
      min: 0,
      max: PHYS.writeMax,
      step: 1,
      unit: 'mm',
      bind: 'write',
    },
    { kind: 'toggle', id: 'slow', labelKey: `${NS}.ctrl.slow`, bind: 'slow' },
  ]
}

export function createReadouts({ state: s, t, n }: ControlApi): ReadoutDef[] {
  const R = `${NS}.readout`
  const f = (v: number, d = 0) => n(v, { minimumFractionDigits: d, maximumFractionDigits: d })
  return [
    { id: 'state', labelKey: `${R}.state`, get: () => t(`${R}.states.${penLabel(s)}`) },
    { id: 'travel', labelKey: `${R}.travel`, big: true, get: () => f(s.p, 1) },
    { id: 'force', labelKey: `${R}.force`, big: true, get: () => f(springForce(s.p), 2) },
    { id: 'turns', labelKey: `${R}.turns`, get: () => f(ballTurns(s.rollMm), 1) },
    {
      id: 'tip',
      labelKey: `${R}.tip`,
      get: () => f(Math.max(0, tipOut(s.p)), 1),
    },
    { id: 'presses', labelKey: `${R}.presses`, get: () => f(s.presses) },
    {
      id: 'cam',
      labelKey: `${R}.cam`,
      detailOnly: true,
      get: () => f(((camAngle(s) * 180) / Math.PI) % 360, 0),
    },
    {
      id: 'compression',
      labelKey: `${R}.compression`,
      detailOnly: true,
      get: () => f(springCompression(s.p), 1),
    },
    { id: 'line', labelKey: `${R}.line`, detailOnly: true, get: () => f(inkLength(s.runs), 0) },
    { id: 'roll', labelKey: `${R}.roll`, detailOnly: true, get: () => f(s.rollMm, 0) },
    { id: 'ink', labelKey: `${R}.ink`, detailOnly: true, get: () => f(inkVolume(s), 3) },
  ]
}

export function createStatus(s: PenState): () => StatusChip[] {
  return () => {
    const out: StatusChip[] = []
    const label = penLabel(s)
    if (label === 'locked') out.push({ labelKey: `${NS}.status.locked`, hot: true })
    else if (label === 'pressing') out.push({ labelKey: `${NS}.status.pressing` })
    return out
  }
}

export function createShortcuts(s: PenState): ShortcutDef[] {
  return [
    {
      key: ' ',
      labelKey: `${NS}.shortcut.click`,
      down: () => (s.pressing = true),
      up: () => (s.pressing = false),
    },
    { key: 's', labelKey: `${NS}.shortcut.slow`, down: () => (s.slow = !s.slow) },
  ]
}
