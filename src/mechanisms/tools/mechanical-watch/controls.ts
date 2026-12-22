import type { ControlDef, ReadoutDef, ShortcutDef, StatusChip } from '../../types'
import {
  alive,
  escapeRpm,
  formatClock,
  poseOf,
  reserveHours,
  speedValue,
  torqueFrac,
  turnsFrac,
  type WatchState,
} from './model'
import { NS } from './parts'
import { BEAT, SPEEDS, WIND } from './spec'

export interface ControlApi {
  state: WatchState
  t: (key: string, params?: Record<string, unknown>) => string
  n: (value: number, opts?: Intl.NumberFormatOptions) => string
}

/** i18n keys of the speed options (a key cannot contain a dot, so the value is mapped) */
const SPEED_KEY: Record<(typeof SPEEDS)[number], string> = {
  '0.02': 'x002',
  '0.25': 'x025',
  '1': 'x1',
  '60': 'x60',
  '600': 'x600',
}

export function createControls(): ControlDef[] {
  return [
    {
      kind: 'segmented',
      id: 'speed',
      labelKey: `${NS}.ctrl.speed`,
      options: SPEEDS.map((v) => ({ value: v, labelKey: `${NS}.speed.${SPEED_KEY[v]}` })),
      bind: 'speed',
    },
    {
      kind: 'hold',
      id: 'wind',
      labelKey: `${NS}.ctrl.wind`,
      hintKey: `${NS}.ctrl.windHint`,
      bind: 'winding',
      key: 'w',
    },
    { kind: 'toggle', id: 'run', labelKey: `${NS}.ctrl.run`, bind: 'running' },
    { kind: 'toggle', id: 'bridges', labelKey: `${NS}.ctrl.bridges`, bind: 'bridges' },
  ]
}

export function createReadouts({ state: s, t, n }: ControlApi): ReadoutDef[] {
  const R = `${NS}.readout`
  const f = (v: number, d = 0) => n(v, { minimumFractionDigits: d, maximumFractionDigits: d })
  const deg = (rad: number) => (rad * 180) / Math.PI
  const running = () => alive(s) && !s.stalled
  return [
    { id: 'time', labelKey: `${R}.time`, big: true, get: () => formatClock(poseOf(s).clock) },
    { id: 'reserve', labelKey: `${R}.reserve`, get: () => `${f(turnsFrac(s) * 100)} %` },
    {
      id: 'beat',
      labelKey: `${R}.beat`,
      get: () =>
        running() ? t(`${R}.beatValue`, { vph: f(BEAT.vph), hz: f(BEAT.hz) }) : t(`${R}.stopped`),
    },
    {
      id: 'amplitude',
      labelKey: `${R}.amplitude`,
      get: () => `${f(running() ? deg(s.amp) : 0)}°`,
    },
    { id: 'hours', labelKey: `${R}.hours`, get: () => f(reserveHours(s), 1) },
    {
      id: 'turns',
      labelKey: `${R}.turns`,
      detailOnly: true,
      get: () => `${f(s.turns, 2)} / ${WIND.fullTurns}`,
    },
    {
      id: 'torque',
      labelKey: `${R}.torque`,
      detailOnly: true,
      get: () => `${f(torqueFrac(turnsFrac(s)) * 100)} %`,
    },
    { id: 'escape', labelKey: `${R}.escape`, detailOnly: true, get: () => f(escapeRpm(s), 1) },
    {
      id: 'fork',
      labelKey: `${R}.fork`,
      detailOnly: true,
      get: () => `${f(deg(poseOf(s).fork), 1)}°`,
    },
    {
      id: 'speed',
      labelKey: `${R}.speed`,
      detailOnly: true,
      get: () => `${f(speedValue(s), speedValue(s) < 1 ? 2 : 0)}×`,
    },
  ]
}

export function createStatus(s: WatchState): () => StatusChip[] {
  return () => {
    const out: StatusChip[] = []
    if (s.winding && s.turns < WIND.fullTurns)
      out.push({ labelKey: `${NS}.status.winding`, hot: true })
    if (s.stalled) out.push({ labelKey: `${NS}.status.stopped` })
    else if (speedValue(s) > 1) out.push({ labelKey: `${NS}.status.fast` })
    else if (speedValue(s) < 1) out.push({ labelKey: `${NS}.status.slow` })
    return out
  }
}

export function createShortcuts(s: WatchState): ShortcutDef[] {
  return [
    { key: ' ', labelKey: `${NS}.shortcut.run`, down: () => (s.running = !s.running) },
    {
      key: 'w',
      labelKey: `${NS}.shortcut.wind`,
      down: () => (s.winding = true),
      up: () => (s.winding = false),
    },
    {
      key: 's',
      labelKey: `${NS}.shortcut.speed`,
      down: () => {
        const i = (SPEEDS as readonly string[]).indexOf(s.speed)
        s.speed = SPEEDS[(i + 1) % SPEEDS.length]
      },
    },
  ]
}
