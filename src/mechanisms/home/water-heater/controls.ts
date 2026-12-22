import type { ControlDef, ReadoutDef, ShortcutDef, StatusChip } from '../../types'
import { bodyCurrentMa, elementOhm, knobPower, outletTemp, riseK, type HeaterState } from './model'
import { NS } from './parts'
import { KNOB_IDS, MODEL, PHYS } from './spec'

export interface ControlApi {
  state: HeaterState
  t: (key: string, params?: Record<string, unknown>) => string
  n: (value: number, opts?: Intl.NumberFormatOptions) => string
}

export function createControls(): ControlDef[] {
  return [
    {
      kind: 'slider',
      id: 'tap',
      labelKey: `${NS}.ctrl.tap`,
      min: 0,
      max: 100,
      step: 1,
      unit: '%',
      bind: 'tap',
    },
    {
      kind: 'segmented',
      id: 'knob',
      labelKey: `${NS}.ctrl.knob`,
      options: KNOB_IDS.map((v) => ({ value: v, labelKey: `${NS}.ctrl.knob_${v}` })),
      bind: 'knob',
    },
    {
      kind: 'slider',
      id: 'inlet',
      labelKey: `${NS}.ctrl.inlet`,
      min: MODEL.inletMin,
      max: MODEL.inletMax,
      step: 1,
      unit: '°C',
      bind: 'inletTemp',
    },
    { kind: 'toggle', id: 'elcb', labelKey: `${NS}.ctrl.elcb`, bind: 'elcbOn' },
    {
      kind: 'hold',
      id: 'test',
      labelKey: `${NS}.ctrl.test`,
      hintKey: `${NS}.ctrl.testHint`,
      bind: 'testHeld',
      key: 't',
    },
    { kind: 'toggle', id: 'earth', labelKey: `${NS}.ctrl.earth`, bind: 'earthed' },
    { kind: 'toggle', id: 'fault', labelKey: `${NS}.ctrl.fault`, bind: 'fault' },
    { kind: 'toggle', id: 'jam', labelKey: `${NS}.ctrl.jam`, bind: 'jammed' },
  ]
}

export function createReadouts({ state: s, t, n }: ControlApi): ReadoutDef[] {
  const R = `${NS}.readout`
  const f = (v: number, d = 0) => n(v, { minimumFractionDigits: d, maximumFractionDigits: d })
  return [
    {
      id: 'out',
      labelKey: `${R}.out`,
      big: true,
      get: () => {
        const v = outletTemp(s)
        return v === null ? '–' : f(v, 1)
      },
    },
    { id: 'flow', labelKey: `${R}.flow`, big: true, get: () => f(s.flow, 1) },
    { id: 'power', labelKey: `${R}.power`, get: () => f(s.power) },
    { id: 'current', labelKey: `${R}.current`, get: () => f(s.current, 1) },
    { id: 'rise', labelKey: `${R}.rise`, get: () => f(riseK(s), 1) },
    {
      id: 'switch',
      labelKey: `${R}.switch`,
      get: () => t(`${NS}.switchState.${s.reed ? 'closed' : 'open'}`),
    },
    { id: 'chamber', labelKey: `${R}.chamber`, detailOnly: true, get: () => f(s.chamberTemp, 1) },
    {
      id: 'ohm',
      labelKey: `${R}.ohm`,
      detailOnly: true,
      get: () => (knobPower(s.knob) > 0 ? f(elementOhm(s), 1) : '–'),
    },
    { id: 'leak', labelKey: `${R}.leak`, detailOnly: true, get: () => f(s.leakMa) },
    { id: 'touch', labelKey: `${R}.touch`, detailOnly: true, get: () => f(s.touchV) },
    {
      id: 'body',
      labelKey: `${R}.body`,
      detailOnly: true,
      get: () => (s.touchV > 0 ? f(bodyCurrentMa(s.touchV)) : '–'),
    },
  ]
}

export function createStatus(s: HeaterState): () => StatusChip[] {
  return () => {
    const out: StatusChip[] = []
    if (s.heating) out.push({ labelKey: `${NS}.status.heating` })
    if (!s.heating && s.flow > 0 && !s.reed && !s.jammed && s.elcbOn)
      out.push({ labelKey: `${NS}.status.lowflow` })
    if (s.cutoutOpen) out.push({ labelKey: `${NS}.status.cutout`, hot: true })
    if (!s.elcbOn) out.push({ labelKey: `${NS}.status.tripped` })
    if (s.touchV >= PHYS.safeTouchV) out.push({ labelKey: `${NS}.status.danger`, hot: true })
    return out
  }
}

export function createShortcuts(s: HeaterState): ShortcutDef[] {
  const step = (d: number) => () => {
    s.tap = Math.min(100, Math.max(0, s.tap + d))
  }
  return [
    { key: 'arrowup', labelKey: `${NS}.shortcut.tap`, down: step(10) },
    { key: 'arrowdown', labelKey: `${NS}.shortcut.tap`, down: step(-10) },
  ]
}
