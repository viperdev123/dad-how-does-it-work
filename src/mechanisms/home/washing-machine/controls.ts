import type { ControlDef, ReadoutDef, ShortcutDef, StatusChip } from '../../types'
import {
  criticalRpm,
  drumRpm,
  clothWater,
  gForce,
  level,
  motorRpm,
  pressurePa,
  timeLeft,
  wobbleAmp,
  type WasherState,
} from './model'
import { NS } from './parts'
import { MODEL, PHYS, PROGRAM_IDS } from './spec'

export interface ControlApi {
  state: WasherState
  t: (key: string, params?: Record<string, unknown>) => string
  n: (value: number, opts?: Intl.NumberFormatOptions) => string
}

export function createControls(): ControlDef[] {
  return [
    {
      kind: 'segmented',
      id: 'program',
      labelKey: `${NS}.ctrl.program`,
      options: PROGRAM_IDS.map((id) => ({ value: id, labelKey: `${NS}.program.${id}` })),
      bind: 'program',
    },
    {
      kind: 'slider',
      id: 'spin',
      labelKey: `${NS}.ctrl.spin`,
      min: MODEL.spinMin,
      max: MODEL.spinMax,
      step: 100,
      unit: 'rpm',
      bind: 'spinRpm',
    },
    {
      kind: 'slider',
      id: 'load',
      labelKey: `${NS}.ctrl.load`,
      min: MODEL.loadMin,
      max: MODEL.loadMax,
      step: 1,
      unit: 'kg',
      bind: 'loadKg',
    },
    { kind: 'toggle', id: 'unbalanced', labelKey: `${NS}.ctrl.unbalanced`, bind: 'unbalanced' },
    { kind: 'toggle', id: 'run', labelKey: `${NS}.ctrl.run`, bind: 'running' },
  ]
}

export function createReadouts({ state: s, t, n }: ControlApi): ReadoutDef[] {
  const R = `${NS}.readout`
  const f = (v: number, d = 0) => n(v, { minimumFractionDigits: d, maximumFractionDigits: d })
  const clock = () => {
    const total = Math.ceil(timeLeft(s) / 1)
    const m = Math.floor(total / 60)
    const sec = total % 60
    return `${m}:${String(sec).padStart(2, '0')}`
  }
  const g = () => {
    const v = gForce(s)
    return v < 10 ? f(v, 2) : f(v, 0)
  }
  return [
    { id: 'rpm', labelKey: `${R}.rpm`, big: true, get: () => f(drumRpm(s)) },
    { id: 'g', labelKey: `${R}.g`, big: true, get: g },
    { id: 'phase', labelKey: `${R}.phase`, get: () => t(`${NS}.phaseName.${s.phase}`) },
    { id: 'water', labelKey: `${R}.water`, get: () => f(level(s) * 100, 1) },
    { id: 'time', labelKey: `${R}.time`, get: clock },
    { id: 'temp', labelKey: `${R}.temp`, get: () => f(s.tempC) },
    { id: 'motor', labelKey: `${R}.motor`, detailOnly: true, get: () => f(motorRpm(s)) },
    {
      id: 'pressure',
      labelKey: `${R}.pressure`,
      detailOnly: true,
      get: () => f(pressurePa(level(s))),
    },
    { id: 'cloth', labelKey: `${R}.cloth`, detailOnly: true, get: () => f(clothWater(s), 1) },
    { id: 'critical', labelKey: `${R}.critical`, detailOnly: true, get: () => f(criticalRpm(), 1) },
    {
      id: 'wobble',
      labelKey: `${R}.wobble`,
      detailOnly: true,
      get: () => f(wobbleAmp(s) * 1000, 1),
    },
    {
      id: 'heater',
      labelKey: `${R}.heater`,
      detailOnly: true,
      get: () => f(s.heater ? PHYS.heaterW : 0),
    },
  ]
}

export function createStatus(s: WasherState): () => StatusChip[] {
  return () => {
    const out: StatusChip[] = []
    if (s.heater) out.push({ labelKey: `${NS}.status.heating`, hot: true })
    if (s.phase !== 'idle') out.push({ labelKey: `${NS}.status.${s.phase}` })
    if (s.unbalanced && wobbleAmp(s) > MODEL.wobbleLoud)
      out.push({ labelKey: `${NS}.status.wobble`, hot: true })
    return out
  }
}

export function createShortcuts(s: WasherState): ShortcutDef[] {
  const pick = (i: number) => () => {
    s.program = PROGRAM_IDS[i]
  }
  return [
    { key: ' ', labelKey: `${NS}.shortcut.run`, down: () => (s.running = !s.running) },
    { key: '1', labelKey: `${NS}.shortcut.program`, down: pick(0) },
    { key: '2', labelKey: `${NS}.shortcut.program`, down: pick(1) },
    { key: '3', labelKey: `${NS}.shortcut.program`, down: pick(2) },
  ]
}
