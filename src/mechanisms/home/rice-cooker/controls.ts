import type { ControlDef, ReadoutDef, ShortcutDef, StatusChip } from '../../types'
import { energyWh, magnetPull, phase, soak, springPull, type CookerState } from './model'
import { NS } from './parts'
import { MODEL } from './spec'

export interface ControlApi {
  state: CookerState
  t: (key: string, params?: Record<string, unknown>) => string
  n: (value: number, opts?: Intl.NumberFormatOptions) => string
}

export function createControls(): ControlDef[] {
  return [
    {
      kind: 'slider',
      id: 'water',
      labelKey: `${NS}.ctrl.water`,
      min: MODEL.waterMin,
      max: MODEL.waterMax,
      step: MODEL.sliderStep,
      unit: 'g',
      bind: 'waterG',
    },
    {
      kind: 'slider',
      id: 'rice',
      labelKey: `${NS}.ctrl.rice`,
      min: MODEL.riceMin,
      max: MODEL.riceMax,
      step: MODEL.sliderStep,
      unit: 'g',
      bind: 'riceG',
    },
    { kind: 'toggle', id: 'cook', labelKey: `${NS}.ctrl.cook`, bind: 'cook' },
    { kind: 'toggle', id: 'lid', labelKey: `${NS}.ctrl.lid`, bind: 'lidOpen' },
  ]
}

export function createReadouts({ state: s, t, n }: ControlApi): ReadoutDef[] {
  const R = `${NS}.readout`
  const f = (v: number, d = 0) => n(v, { minimumFractionDigits: d, maximumFractionDigits: d })
  const clock = () => {
    const total = Math.floor(s.elapsed)
    return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
  }
  return [
    { id: 'temp', labelKey: `${R}.temp`, big: true, get: () => f(s.tempC, 1) },
    { id: 'state', labelKey: `${R}.state`, big: true, get: () => t(`${R}.phase.${phase(s)}`) },
    { id: 'water', labelKey: `${R}.water`, get: () => f(s.freeG) },
    { id: 'time', labelKey: `${R}.time`, get: clock },
    { id: 'sensor', labelKey: `${R}.sensor`, get: () => f(s.senseC, 1) },
    { id: 'cooked', labelKey: `${R}.cooked`, get: () => `${f(s.gel * 100)} %` },
    { id: 'soaked', labelKey: `${R}.soaked`, detailOnly: true, get: () => f(s.absorbedG) },
    { id: 'soak', labelKey: `${R}.soak`, detailOnly: true, get: () => `${f(soak(s) * 100)} %` },
    {
      id: 'pull',
      labelKey: `${R}.pull`,
      detailOnly: true,
      get: () => `${f(magnetPull(s.senseC), 2)} / ${f(springPull(), 2)}`,
    },
    { id: 'power', labelKey: `${R}.power`, detailOnly: true, get: () => f(s.powerW) },
    { id: 'energy', labelKey: `${R}.energy`, detailOnly: true, get: () => f(energyWh(s), 1) },
    {
      id: 'bimetal',
      labelKey: `${R}.bimetal`,
      detailOnly: true,
      get: () => t(`${R}.${s.warmOn ? 'closed' : 'open'}`),
    },
  ]
}

export function createStatus(s: CookerState): () => StatusChip[] {
  return () => {
    const out: StatusChip[] = []
    const p = phase(s)
    if (p === 'heating' || p === 'dry') out.push({ labelKey: `${NS}.status.heating`, hot: true })
    if (p === 'boiling') out.push({ labelKey: `${NS}.status.boiling`, hot: true })
    if (p === 'warm') out.push({ labelKey: `${NS}.status.warm` })
    return out
  }
}

export function createShortcuts(s: CookerState): ShortcutDef[] {
  return [
    { key: ' ', labelKey: `${NS}.shortcut.cook`, down: () => (s.cook = !s.cook) },
    { key: 'l', labelKey: `${NS}.shortcut.lid`, down: () => (s.lidOpen = !s.lidOpen) },
  ]
}
