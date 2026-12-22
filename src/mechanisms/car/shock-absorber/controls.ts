import type { ControlDef, ReadoutDef, ShortcutDef, StatusChip } from '../../types'
import {
  ROAD_TYPES,
  SETTINGS,
  blowOff,
  bodyTravel,
  dampRates,
  dampingRatio,
  gasBar,
  naturalHz,
  pistonFlowLpm,
  wheelTravel,
  type ShockState,
} from './model'
import { NS } from './parts'
import { MODEL, DAMPER } from './spec'

export interface ControlApi {
  state: ShockState
  t: (key: string, params?: Record<string, unknown>) => string
  n: (value: number, opts?: Intl.NumberFormatOptions) => string
}

export function createControls(): ControlDef[] {
  return [
    {
      kind: 'segmented',
      id: 'road',
      labelKey: `${NS}.ctrl.road`,
      options: ROAD_TYPES.map((r) => ({ value: r, labelKey: `${NS}.road.${r}` })),
      bind: 'roadType',
    },
    {
      kind: 'slider',
      id: 'speed',
      labelKey: `${NS}.ctrl.speed`,
      min: MODEL.speedMin,
      max: MODEL.speedMax,
      step: 5,
      unit: 'km/h',
      bind: 'speedKmh',
    },
    { kind: 'toggle', id: 'damper', labelKey: `${NS}.ctrl.damper`, bind: 'damperOn' },
    {
      kind: 'segmented',
      id: 'setting',
      labelKey: `${NS}.ctrl.setting`,
      options: SETTINGS.map((r) => ({ value: r, labelKey: `${NS}.setting.${r}` })),
      bind: 'setting',
    },
    {
      kind: 'slider',
      id: 'preload',
      labelKey: `${NS}.ctrl.preload`,
      min: MODEL.preloadMin,
      max: MODEL.preloadMax,
      step: 5,
      unit: 'mm',
      bind: 'preload',
    },
    {
      kind: 'hold',
      id: 'push',
      labelKey: `${NS}.ctrl.push`,
      hintKey: `${NS}.ctrl.pushHint`,
      bind: 'push',
      key: 'p',
    },
  ]
}

export function createReadouts({ state: s, n }: ControlApi): ReadoutDef[] {
  const R = `${NS}.readout`
  const f = (v: number, d = 0) => {
    const x = Math.abs(v) < 0.5 * 10 ** -d ? 0 : v
    return n(x, { minimumFractionDigits: d, maximumFractionDigits: d })
  }
  return [
    { id: 'body', labelKey: `${R}.body`, big: true, get: () => f(bodyTravel(s) * 1000) },
    { id: 'force', labelKey: `${R}.force`, big: true, get: () => f(s.fd) },
    { id: 'wheel', labelKey: `${R}.wheel`, get: () => f(wheelTravel(s) * 1000) },
    { id: 'road', labelKey: `${R}.road`, get: () => f(s.road * 1000) },
    { id: 'zeta', labelKey: `${R}.zeta`, get: () => f(dampingRatio(s), 2) },
    { id: 'osc', labelKey: `${R}.osc`, get: () => String(s.osc) },
    { id: 'speed', labelKey: `${R}.speed`, detailOnly: true, get: () => f(s.vc, 2) },
    { id: 'flow', labelKey: `${R}.flow`, detailOnly: true, get: () => f(pistonFlowLpm(s), 1) },
    { id: 'spring', labelKey: `${R}.spring`, detailOnly: true, get: () => f(s.fs + s.fg) },
    { id: 'gas', labelKey: `${R}.gas`, detailOnly: true, get: () => f(gasBar(s), 1) },
    { id: 'freq', labelKey: `${R}.freq`, detailOnly: true, get: () => f(naturalHz(), 2) },
    {
      id: 'rates',
      labelKey: `${R}.rates`,
      detailOnly: true,
      get: () => {
        const { cC, cR } = dampRates(s.setting)
        return s.damperOn ? `${f(cC)} / ${f(cR)}` : '0'
      },
    },
    { id: 'energy', labelKey: `${R}.energy`, detailOnly: true, get: () => f(s.eDamp) },
  ]
}

export function createStatus(s: ShockState): () => StatusChip[] {
  return () => {
    const out: StatusChip[] = []
    if (!s.damperOn) out.push({ labelKey: `${NS}.status.noDamper` })
    if (s.vc > MODEL.moveMin) out.push({ labelKey: `${NS}.status.compress` })
    else if (s.vc < -MODEL.moveMin) out.push({ labelKey: `${NS}.status.rebound` })
    if (blowOff(s)) out.push({ labelKey: `${NS}.status.blowOff`, hot: true })
    return out
  }
}

export function createShortcuts(s: ShockState): ShortcutDef[] {
  const step = (d: number) => () => {
    s.speedKmh = Math.min(MODEL.speedMax, Math.max(MODEL.speedMin, s.speedKmh + d))
  }
  return [
    {
      key: 'p',
      labelKey: `${NS}.shortcut.push`,
      down: () => (s.push = true),
      up: () => (s.push = false),
    },
    { key: 'd', labelKey: `${NS}.shortcut.damper`, down: () => (s.damperOn = !s.damperOn) },
    { key: 'arrowup', labelKey: `${NS}.shortcut.speed`, down: step(MODEL.speedKeyStep) },
    { key: 'arrowdown', labelKey: `${NS}.shortcut.speed`, down: step(-MODEL.speedKeyStep) },
  ]
}

/** the piston bore in mm, for the part card */
export const boreMm = () => DAMPER.boreR * 2000
