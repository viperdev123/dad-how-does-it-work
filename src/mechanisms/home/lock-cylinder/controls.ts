import type { ControlDef, ReadoutDef, ShortcutDef, StatusChip } from '../../types'
import {
  alignedCount,
  bindingPin,
  boltBack,
  boltFrac,
  clamp,
  gapOf,
  isOpen,
  tensioned,
  tipX,
  BIND_ORDER,
  type LockState,
} from './model'
import { NS } from './parts'
import { KEY_IDS, MODEL, PINS, PLUG, TOL, UNIT_MM } from './spec'

export interface ControlApi {
  state: LockState
  t: (key: string, params?: Record<string, unknown>) => string
  n: (value: number, opts?: Intl.NumberFormatOptions) => string
}

export function createControls(): ControlDef[] {
  const C = `${NS}.ctrl`
  return [
    {
      kind: 'segmented',
      id: 'mode',
      labelKey: `${C}.mode`,
      options: [
        { value: 'key', labelKey: `${C}.modeKey` },
        { value: 'pick', labelKey: `${C}.modePick` },
      ],
      bind: 'mode',
    },
    {
      kind: 'segmented',
      id: 'key',
      labelKey: `${C}.key`,
      options: KEY_IDS.map((id) => ({ value: id, labelKey: `${C}.keys.${id}` })),
      bind: 'keyId',
    },
    {
      kind: 'slider',
      id: 'insert',
      labelKey: `${C}.insert`,
      min: 0,
      max: 100,
      step: 1,
      unit: '%',
      bind: 'insert',
    },
    {
      kind: 'slider',
      id: 'turn',
      labelKey: `${C}.turn`,
      min: 0,
      max: MODEL.turnMax,
      step: 1,
      unit: '°',
      bind: 'turn',
    },
    { kind: 'toggle', id: 'open', labelKey: `${C}.open`, bind: 'openCmd' },
    {
      kind: 'slider',
      id: 'pickPin',
      labelKey: `${C}.pickPin`,
      min: 1,
      max: PINS.count,
      step: 1,
      bind: 'pickPin',
    },
    {
      kind: 'slider',
      id: 'pickLift',
      labelKey: `${C}.pickLift`,
      min: 0,
      max: 100,
      step: 1,
      unit: '%',
      bind: 'pickLift',
    },
  ]
}

export function createReadouts({ state: s, t, n }: ControlApi): ReadoutDef[] {
  const R = `${NS}.readout`
  const f = (v: number, d = 0) => n(v, { minimumFractionDigits: d, maximumFractionDigits: d })
  const mm = (v: number, d = 1) => f(v * UNIT_MM, d)
  const pin = () => clamp(Math.round(s.pickPin), 1, PINS.count) - 1
  return [
    {
      id: 'aligned',
      labelKey: `${R}.aligned`,
      big: true,
      get: () => `${alignedCount(s)} / ${PINS.count}`,
    },
    { id: 'plug', labelKey: `${R}.plug`, big: true, get: () => `${f(s.plug)}°` },
    {
      id: 'bolt',
      labelKey: `${R}.bolt`,
      get: () =>
        isOpen(s)
          ? t(`${R}.boltOpen`)
          : s.plug < 2
            ? t(`${R}.boltLocked`)
            : `${f(boltFrac(s) * 100)} %`,
    },
    {
      id: 'key',
      labelKey: `${R}.key`,
      get: () =>
        s.mode === 'key' ? `${mm(Math.max(0, tipX(s.insertPos) - PLUG.xFront))} mm` : '–',
    },
    {
      id: 'binding',
      labelKey: `${R}.binding`,
      get: () => {
        const b = bindingPin(s)
        return b < 0 ? (tensioned(s) ? t(`${R}.allSet`) : '–') : String(b + 1)
      },
    },
    {
      id: 'gap',
      labelKey: `${R}.gap`,
      detailOnly: true,
      get: () => `${f(gapOf(s, pin()) * UNIT_MM, 2)} mm`,
    },
    { id: 'tol', labelKey: `${R}.tol`, detailOnly: true, get: () => `± ${mm(TOL, 2)} mm` },
    {
      id: 'order',
      labelKey: `${R}.order`,
      detailOnly: true,
      get: () => BIND_ORDER.map((i) => i + 1).join(' · '),
    },
    { id: 'throw', labelKey: `${R}.throw`, detailOnly: true, get: () => `${mm(boltBack(s))} mm` },
  ]
}

export function createStatus(s: LockState): () => StatusChip[] {
  return () => {
    const out: StatusChip[] = []
    if (isOpen(s)) out.push({ labelKey: `${NS}.status.open`, hot: true })
    else if (s.mode === 'key' && s.insertPos >= MODEL.fullInsert && s.turn > 0 && s.plug < 5)
      out.push({ labelKey: `${NS}.status.blocked` })
    if (s.mode === 'pick' && tensioned(s)) out.push({ labelKey: `${NS}.status.tension` })
    return out
  }
}

export function createShortcuts(s: LockState): ShortcutDef[] {
  const key = (d: number) => () => {
    if (s.mode === 'key') s.insert = clamp(s.insert + d, 0, 100)
  }
  return [
    { key: ' ', labelKey: `${NS}.shortcut.open`, down: () => (s.openCmd = !s.openCmd) },
    { key: 'arrowright', labelKey: `${NS}.shortcut.insert`, down: key(MODEL.keyKeyStep * 100) },
    { key: 'arrowleft', labelKey: `${NS}.shortcut.insert`, down: key(-MODEL.keyKeyStep * 100) },
  ]
}
