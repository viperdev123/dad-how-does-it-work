import type { ControlDef, ReadoutDef, ShortcutDef, StatusChip } from '../../types'
import { cop, energyKWh, kwhPerDay, powerW, type DispenserState } from './model'
import { NS } from './parts'
import { COLD, HOT, MODEL } from './spec'

export interface ControlApi {
  state: DispenserState
  t: (key: string, params?: Record<string, unknown>) => string
  n: (value: number, opts?: Intl.NumberFormatOptions) => string
}

export function createControls(): ControlDef[] {
  return [
    {
      kind: 'hold',
      id: 'cold',
      labelKey: `${NS}.ctrl.cold`,
      hintKey: `${NS}.ctrl.coldHint`,
      bind: 'coldOpen',
      key: 'w',
      inline: true,
    },
    { kind: 'toggle', id: 'lock', labelKey: `${NS}.ctrl.lock`, bind: 'lockReleased' },
    {
      kind: 'hold',
      id: 'hot',
      labelKey: `${NS}.ctrl.hot`,
      hintKey: `${NS}.ctrl.hotHint`,
      bind: 'hotOpen',
      key: 'h',
      inline: true,
    },
    {
      kind: 'hold',
      id: 'swap',
      labelKey: `${NS}.ctrl.swap`,
      hintKey: `${NS}.ctrl.swapHint`,
      bind: 'swap',
      key: 'b',
    },
    {
      kind: 'slider',
      id: 'ambient',
      labelKey: `${NS}.ctrl.ambient`,
      min: MODEL.ambientMin,
      max: MODEL.ambientMax,
      step: 1,
      unit: '°C',
      bind: 'ambientC',
    },
    { kind: 'toggle', id: 'stuck', labelKey: `${NS}.ctrl.stuck`, bind: 'stuck' },
  ]
}

export function createReadouts({ state: s, t, n }: ControlApi): ReadoutDef[] {
  const R = `${NS}.readout`
  const f = (v: number, d = 0) => n(v, { minimumFractionDigits: d, maximumFractionDigits: d })
  const onOff = (on: boolean) => t(`${R}.${on ? 'on' : 'off'}`)
  return [
    { id: 'hot', labelKey: `${R}.hot`, big: true, get: () => f(s.hotC, 1) },
    { id: 'cold', labelKey: `${R}.cold`, big: true, get: () => f(s.coldC, 1) },
    { id: 'bottle', labelKey: `${R}.bottle`, get: () => f(s.bottleL, 1) },
    { id: 'power', labelKey: `${R}.power`, get: () => f(powerW(s)) },
    { id: 'energy', labelKey: `${R}.energy`, get: () => f(energyKWh(s), 3) },
    { id: 'heater', labelKey: `${R}.heater`, get: () => onOff(s.heaterOn) },
    { id: 'comp', labelKey: `${R}.comp`, get: () => onOff(s.compOn) },
    {
      id: 'perDay',
      labelKey: `${R}.perDay`,
      detailOnly: true,
      get: () => (kwhPerDay(s) > 0 ? f(kwhPerDay(s), 2) : '–'),
    },
    { id: 'hotVol', labelKey: `${R}.hotVol`, detailOnly: true, get: () => f(s.hotV, 2) },
    { id: 'coldVol', labelKey: `${R}.coldVol`, detailOnly: true, get: () => f(s.coldV, 2) },
    { id: 'cop', labelKey: `${R}.cop`, detailOnly: true, get: () => f(cop(s.ambientC), 2) },
    {
      id: 'fuse',
      labelKey: `${R}.fuse`,
      detailOnly: true,
      get: () => t(`${R}.${s.fuseBlown ? 'blown' : 'ok'}`),
    },
    {
      id: 'band',
      labelKey: `${R}.band`,
      detailOnly: true,
      get: () => `${HOT.onC}–${HOT.offC} / ${COLD.offC}–${COLD.onC}`,
    },
  ]
}

export function createStatus(s: DispenserState): () => StatusChip[] {
  return () => {
    const out: StatusChip[] = []
    if (s.heaterOn) out.push({ labelKey: `${NS}.status.heating`, hot: true })
    if (s.compOn) out.push({ labelKey: `${NS}.status.cooling` })
    if (s.fuseBlown) out.push({ labelKey: `${NS}.status.fuse`, hot: true })
    if (s.hotFlow > 0.2) out.push({ labelKey: `${NS}.status.hotPour`, hot: true })
    return out
  }
}

export function createShortcuts(s: DispenserState): ShortcutDef[] {
  return [
    {
      key: 'w',
      labelKey: `${NS}.shortcut.cold`,
      down: () => (s.coldOpen = true),
      up: () => (s.coldOpen = false),
    },
    {
      key: 'h',
      labelKey: `${NS}.shortcut.hot`,
      down: () => (s.hotOpen = true),
      up: () => (s.hotOpen = false),
    },
    { key: 'k', labelKey: `${NS}.shortcut.lock`, down: () => (s.lockReleased = !s.lockReleased) },
    {
      key: 'b',
      labelKey: `${NS}.shortcut.swap`,
      down: () => (s.swap = true),
      up: () => (s.swap = false),
    },
  ]
}
