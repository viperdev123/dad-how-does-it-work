import type { ControlDef, ReadoutDef, ShortcutDef, StatusChip } from '../../types'
import {
  airSpeed,
  current,
  massFlow,
  motorPower,
  coilPower,
  rpm,
  totalPower,
  livePower,
  type DryerState,
} from './model'
import { NS } from './parts'
import { MODEL, PHYS } from './spec'

export interface ControlApi {
  state: DryerState
  t: (key: string, params?: Record<string, unknown>) => string
  n: (value: number, opts?: Intl.NumberFormatOptions) => string
}

export function createControls(): ControlDef[] {
  return [
    {
      kind: 'segmented',
      id: 'speed',
      labelKey: `${NS}.ctrl.speed`,
      bind: 'speed',
      options: ['0', '1', '2'].map((v) => ({ value: v, labelKey: `${NS}.ctrl.speed${v}` })),
    },
    {
      kind: 'segmented',
      id: 'heat',
      labelKey: `${NS}.ctrl.heat`,
      bind: 'heat',
      options: ['0', '1', '2'].map((v) => ({ value: v, labelKey: `${NS}.ctrl.heat${v}` })),
    },
    {
      kind: 'hold',
      id: 'cool',
      labelKey: `${NS}.ctrl.cool`,
      hintKey: `${NS}.ctrl.coolHint`,
      bind: 'cool',
      key: 'c',
    },
    { kind: 'toggle', id: 'blocked', labelKey: `${NS}.ctrl.blocked`, bind: 'blocked' },
  ]
}

export function createReadouts({ state: s, n, t }: ControlApi): ReadoutDef[] {
  const R = `${NS}.readout`
  const f = (v: number, d = 0) => n(v, { minimumFractionDigits: d, maximumFractionDigits: d })
  return [
    { id: 'outlet', labelKey: `${R}.outlet`, big: true, get: () => f(s.outC) },
    {
      id: 'airspeed',
      labelKey: `${R}.airspeed`,
      big: true,
      get: () => f(airSpeed(s.omega, s.blocked), 1),
    },
    { id: 'power', labelKey: `${R}.power`, get: () => f(totalPower(s)) },
    { id: 'coil', labelKey: `${R}.coil`, get: () => f(s.coilC) },
    { id: 'current', labelKey: `${R}.current`, get: () => f(current(s), 1) },
    {
      id: 'thermostat',
      labelKey: `${R}.thermostat`,
      get: () => t(`${R}.${s.fuseBlown ? 'fuseBlown' : s.tripped ? 'open' : 'closed'}`),
    },
    { id: 'rpm', labelKey: `${R}.rpm`, detailOnly: true, get: () => f(rpm(s)) },
    { id: 'coilW', labelKey: `${R}.coilW`, detailOnly: true, get: () => f(coilPower(s)) },
    {
      id: 'motorW',
      labelKey: `${R}.motorW`,
      detailOnly: true,
      get: () => f(livePower(s) ? motorPower(s) : 0, 1),
    },
    {
      id: 'mdot',
      labelKey: `${R}.mdot`,
      detailOnly: true,
      get: () => f(massFlow(s.omega, s.blocked) * 1000, 1),
    },
    { id: 'sensor', labelKey: `${R}.sensor`, detailOnly: true, get: () => f(s.sensorC) },
  ]
}

export function createStatus(s: DryerState): () => StatusChip[] {
  return () => {
    const out: StatusChip[] = []
    if (s.fuseBlown) out.push({ labelKey: `${NS}.status.fuse`, hot: true })
    else if (s.tripped) out.push({ labelKey: `${NS}.status.tripped`, hot: true })
    if (s.coilC > MODEL.glowStartC) out.push({ labelKey: `${NS}.status.glowing`, hot: true })
    if (s.cool && livePower(s)) out.push({ labelKey: `${NS}.status.coolshot` })
    if (s.blocked) out.push({ labelKey: `${NS}.status.blocked` })
    if (
      s.outC > PHYS.ambientC + 1 &&
      s.outC <= MODEL.scaldC &&
      livePower(s) &&
      !s.tripped &&
      s.coilC > 100
    )
      out.push({ labelKey: `${NS}.status.warm` })
    return out
  }
}

export function createShortcuts(s: DryerState): ShortcutDef[] {
  const level = (v: string): ShortcutDef => ({
    key: v,
    labelKey: `${NS}.shortcut.speed`,
    down: () => (s.speed = v),
  })
  return [
    level('0'),
    level('1'),
    level('2'),
    {
      key: 'c',
      labelKey: `${NS}.shortcut.cool`,
      down: () => (s.cool = true),
      up: () => (s.cool = false),
    },
    { key: 'b', labelKey: `${NS}.shortcut.blocked`, down: () => (s.blocked = !s.blocked) },
  ]
}
