import type { ControlDef, ReadoutDef, ShortcutDef, StatusChip } from '../../types'
import { doneness, elementPower, energyWh, hCoef, timerSeconds, type FryerState } from './model'
import { NS } from './parts'
import { MODEL } from './spec'

export interface ControlApi {
  state: FryerState
  t: (key: string, params?: Record<string, unknown>) => string
  n: (value: number, opts?: Intl.NumberFormatOptions) => string
}

export function createControls(): ControlDef[] {
  return [
    {
      kind: 'slider',
      id: 'temp',
      labelKey: `${NS}.ctrl.temp`,
      min: MODEL.tempMin,
      max: MODEL.tempMax,
      step: 5,
      unit: '°C',
      bind: 'setC',
    },
    {
      kind: 'slider',
      id: 'timer',
      labelKey: `${NS}.ctrl.timer`,
      min: MODEL.timerMin,
      max: MODEL.timerMax,
      step: 1,
      unit: 'min',
      bind: 'timerMin',
    },
    { kind: 'toggle', id: 'run', labelKey: `${NS}.ctrl.run`, bind: 'running' },
    { kind: 'toggle', id: 'basket', labelKey: `${NS}.ctrl.basket`, bind: 'basketIn' },
  ]
}

export function createReadouts({ state: s, t, n }: ControlApi): ReadoutDef[] {
  const R = `${NS}.readout`
  const f = (v: number, d = 0) => n(v, { minimumFractionDigits: d, maximumFractionDigits: d })
  const clock = () => {
    const total = Math.ceil(timerSeconds(s))
    const m = Math.floor(total / 60)
    const sec = total % 60
    return `${m}:${String(sec).padStart(2, '0')}`
  }
  return [
    { id: 'air', labelKey: `${R}.air`, big: true, get: () => f(s.airC) },
    {
      id: 'doneness',
      labelKey: `${R}.doneness`,
      big: true,
      get: () => `${f(doneness(s) * 100)} %`,
    },
    { id: 'set', labelKey: `${R}.set`, get: () => f(s.setC) },
    {
      id: 'element',
      labelKey: `${R}.element`,
      get: () => t(`${R}.${s.elementOn ? 'on' : 'off'}`),
    },
    { id: 'timer', labelKey: `${R}.timer`, get: clock },
    { id: 'food', labelKey: `${R}.food`, get: () => f(s.surfC) },
    { id: 'fan', labelKey: `${R}.fan`, detailOnly: true, get: () => `${f(s.fan * 100)} %` },
    { id: 'core', labelKey: `${R}.core`, detailOnly: true, get: () => f(s.coreC) },
    {
      id: 'water',
      labelKey: `${R}.water`,
      detailOnly: true,
      get: () => f(s.moisture * 1000, 1),
    },
    { id: 'h', labelKey: `${R}.h`, detailOnly: true, get: () => f(hCoef(s.fan), 0) },
    { id: 'power', labelKey: `${R}.power`, detailOnly: true, get: () => f(elementPower(s)) },
    { id: 'energy', labelKey: `${R}.energy`, detailOnly: true, get: () => f(energyWh(s), 1) },
  ]
}

export function createStatus(s: FryerState): () => StatusChip[] {
  return () => {
    const out: StatusChip[] = []
    if (s.elementOn) out.push({ labelKey: `${NS}.status.heating`, hot: true })
    if (s.running && s.basketPos > MODEL.switchClosedBelow)
      out.push({ labelKey: `${NS}.status.basketOut` })
    if (s.finished && !s.running) out.push({ labelKey: `${NS}.status.done` })
    return out
  }
}

export function createShortcuts(s: FryerState): ShortcutDef[] {
  const step = (d: number) => () => {
    s.setC = Math.min(MODEL.tempMax, Math.max(MODEL.tempMin, s.setC + d))
  }
  return [
    { key: ' ', labelKey: `${NS}.shortcut.run`, down: () => (s.running = !s.running) },
    { key: 'b', labelKey: `${NS}.shortcut.basket`, down: () => (s.basketIn = !s.basketIn) },
    { key: 'arrowup', labelKey: `${NS}.shortcut.temp`, down: step(MODEL.tempKeyStep) },
    { key: 'arrowdown', labelKey: `${NS}.shortcut.temp`, down: step(-MODEL.tempKeyStep) },
  ]
}
