import type { ControlDef, ReadoutDef, ShortcutDef, StatusChip } from '../../types'
import {
  alphaOf,
  clamp,
  efficacy,
  flickerDepth,
  frac,
  heatW,
  lightLm,
  oldBulbW,
  powerW,
  relPower,
  vrms,
  type DimmerState,
} from './model'
import { NS } from './parts'
import { MODEL } from './spec'

export interface ControlApi {
  state: DimmerState
  t: (key: string, params?: Record<string, unknown>) => string
  n: (value: number, opts?: Intl.NumberFormatOptions) => string
}

export function createControls(): ControlDef[] {
  return [
    {
      kind: 'slider',
      id: 'level',
      labelKey: `${NS}.ctrl.level`,
      min: 0,
      max: 1,
      step: 0.01,
      bind: 'level',
    },
    { kind: 'toggle', id: 'on', labelKey: `${NS}.ctrl.on`, bind: 'on' },
    {
      kind: 'segmented',
      id: 'mode',
      labelKey: `${NS}.ctrl.mode`,
      bind: 'mode',
      options: [
        { value: 'phase', labelKey: `${NS}.ctrl.modePhase` },
        { value: 'pwm', labelKey: `${NS}.ctrl.modePwm` },
      ],
    },
    {
      kind: 'segmented',
      id: 'bulb',
      labelKey: `${NS}.ctrl.bulb`,
      bind: 'bulb',
      options: [
        { value: 'led', labelKey: `${NS}.ctrl.bulbLed` },
        { value: 'incandescent', labelKey: `${NS}.ctrl.bulbInc` },
        { value: 'cfl', labelKey: `${NS}.ctrl.bulbCfl` },
      ],
    },
    {
      kind: 'slider',
      id: 'pwm',
      labelKey: `${NS}.ctrl.pwm`,
      min: MODEL.pwmMin,
      max: MODEL.pwmMax,
      step: MODEL.pwmStep,
      unit: 'Hz',
      bind: 'pwmHz',
    },
  ]
}

export function createReadouts({ state: s, n }: ControlApi): ReadoutDef[] {
  const R = `${NS}.readout`
  const f = (v: number, d = 0) => n(v, { minimumFractionDigits: d, maximumFractionDigits: d })
  return [
    { id: 'light', labelKey: `${R}.light`, big: true, get: () => f(lightLm(s)) },
    { id: 'power', labelKey: `${R}.power`, big: true, get: () => f(powerW(s), 1) },
    { id: 'vrms', labelKey: `${R}.vrms`, get: () => f(vrms(s)) },
    {
      id: 'alpha',
      labelKey: `${R}.alpha`,
      get: () => f((alphaOf(s) * 180) / Math.PI),
    },
    { id: 'efficacy', labelKey: `${R}.efficacy`, get: () => f(efficacy(s)) },
    { id: 'temp', labelKey: `${R}.temp`, get: () => f(s.tempC) },
    {
      id: 'flicker',
      labelKey: `${R}.flicker`,
      detailOnly: true,
      get: () => `${f(flickerDepth(s) * 100)} %`,
    },
    { id: 'heat', labelKey: `${R}.heat`, detailOnly: true, get: () => f(heatW(s), 1) },
    { id: 'old', labelKey: `${R}.old`, detailOnly: true, get: () => f(oldBulbW(s), 1) },
    {
      id: 'share',
      labelKey: `${R}.share`,
      detailOnly: true,
      get: () => `${f(relPower(s) * 100)} %`,
    },
  ]
}

export function createStatus(s: DimmerState): () => StatusChip[] {
  return () => {
    const out: StatusChip[] = []
    if (s.on && frac(s) > MODEL.dcMinFrac) out.push({ labelKey: `${NS}.status.lit`, hot: true })
    if (s.on && flickerDepth(s) > 0.25) out.push({ labelKey: `${NS}.status.flicker` })
    return out
  }
}

export function createShortcuts(s: DimmerState): ShortcutDef[] {
  const step = (d: number) => () => {
    s.level = clamp(s.level + d, 0, 1)
  }
  return [
    { key: ' ', labelKey: `${NS}.shortcut.on`, down: () => (s.on = !s.on) },
    { key: 'arrowup', labelKey: `${NS}.shortcut.level`, down: step(MODEL.keyStep) },
    { key: 'arrowdown', labelKey: `${NS}.shortcut.level`, down: step(-MODEL.keyStep) },
  ]
}
