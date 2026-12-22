import type { ControlDef, ReadoutDef, ShortcutDef, StatusChip } from '../../types'
import {
  bypassShare,
  clamp,
  engine,
  hotExhaust,
  spoolingUp,
  titC,
  toC,
  type EngineState,
} from './model'
import { NS } from './parts'
import { MODEL } from './spec'

export interface ControlApi {
  state: EngineState
  t: (key: string, params?: Record<string, unknown>) => string
  n: (value: number, opts?: Intl.NumberFormatOptions) => string
}

export function createControls(): ControlDef[] {
  return [
    {
      kind: 'slider',
      id: 'throttle',
      labelKey: `${NS}.ctrl.throttle`,
      min: 0,
      max: 100,
      step: 1,
      unit: '%',
      bind: 'throttle',
    },
    { kind: 'toggle', id: 'airflow', labelKey: `${NS}.ctrl.airflow`, bind: 'showAirflow' },
    { kind: 'toggle', id: 'bypass', labelKey: `${NS}.ctrl.bypass`, bind: 'highlightBypass' },
  ]
}

export function createReadouts({ state: s, n }: ControlApi): ReadoutDef[] {
  const R = `${NS}.readout`
  const f = (v: number, d = 0) => n(v, { minimumFractionDigits: d, maximumFractionDigits: d })
  return [
    { id: 'thrust', labelKey: `${R}.thrust`, big: true, get: () => f(engine(s).thrust / 1000) },
    { id: 'n1', labelKey: `${R}.n1`, big: true, get: () => f(s.n1 * 100) },
    { id: 'n2', labelKey: `${R}.n2`, get: () => f(s.n2 * 100) },
    { id: 'egt', labelKey: `${R}.egt`, get: () => f(toC(engine(s).t5)) },
    { id: 'opr', labelKey: `${R}.opr`, get: () => f(engine(s).opr, 1) },
    { id: 'fuel', labelKey: `${R}.fuel`, get: () => f(engine(s).fuel, 2) },
    { id: 'tit', labelKey: `${R}.tit`, detailOnly: true, get: () => f(titC(s)) },
    { id: 'bpr', labelKey: `${R}.bpr`, detailOnly: true, get: () => f(engine(s).bpr, 1) },
    { id: 'air', labelKey: `${R}.air`, detailOnly: true, get: () => f(engine(s).mdotFan) },
    { id: 'share', labelKey: `${R}.share`, detailOnly: true, get: () => f(bypassShare(s)) },
    {
      id: 'jets',
      labelKey: `${R}.jets`,
      detailOnly: true,
      get: () => `${f(engine(s).vBypass)} / ${f(engine(s).vCore)}`,
    },
  ]
}

export function createStatus(s: EngineState): () => StatusChip[] {
  return () => {
    const out: StatusChip[] = []
    if (spoolingUp(s)) out.push({ labelKey: `${NS}.status.spooling` })
    if (hotExhaust(s)) out.push({ labelKey: `${NS}.status.hot`, hot: true })
    return out
  }
}

export function createShortcuts(s: EngineState): ShortcutDef[] {
  const step = (d: number) => () => {
    s.throttle = clamp(s.throttle + d, 0, 100)
  }
  return [
    { key: 'arrowup', labelKey: `${NS}.shortcut.throttle`, down: step(MODEL.throttleKeyStep) },
    { key: 'arrowdown', labelKey: `${NS}.shortcut.throttle`, down: step(-MODEL.throttleKeyStep) },
    {
      key: 'b',
      labelKey: `${NS}.shortcut.bypass`,
      down: () => (s.highlightBypass = !s.highlightBypass),
    },
    {
      key: 'a',
      labelKey: `${NS}.shortcut.airflow`,
      down: () => (s.showAirflow = !s.showAirflow),
    },
  ]
}
