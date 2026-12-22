import type { ControlDef, ReadoutDef, ShortcutDef, StatusChip } from '../../types'
import { csRpm, inRpm, kmh, outRpm, ratioAbs, syncDeltaRpm, type GearboxState } from './model'
import { NS } from './parts'
import { MODEL, TEETH_TEXT, type Gear } from './spec'

export interface ControlApi {
  state: GearboxState
  requestGear: (g: Gear) => void
  t: (key: string, params?: Record<string, unknown>) => string
  n: (value: number, opts?: Intl.NumberFormatOptions) => string
}

export function createControls(api: ControlApi): ControlDef[] {
  return [
    {
      kind: 'custom',
      id: 'shifter',
      inline: true,
      component: () => import('./ShifterH.vue').then((m) => m.default),
      props: { state: api.state, requestGear: api.requestGear },
    },
    {
      kind: 'hold',
      id: 'clutch',
      inline: true,
      labelKey: `${NS}.ctrl.clutch`,
      hintKey: `${NS}.ctrl.clutchHint`,
      bind: 'hold',
      key: ' ',
    },
    {
      kind: 'slider',
      id: 'rpm',
      labelKey: `${NS}.ctrl.rpm`,
      min: MODEL.rpmMin,
      max: MODEL.rpmMax,
      step: MODEL.rpmStep,
      unit: 'rpm',
      bind: 'rpm',
    },
  ]
}

export function createReadouts({ state: s, t, n }: ControlApi): ReadoutDef[] {
  const ratio = () =>
    s.engaged === 'N'
      ? '–'
      : `${n(ratioAbs(s.engaged), { minimumFractionDigits: 2, maximumFractionDigits: 2 })} : 1`
  const R = `${NS}.readout`
  return [
    { id: 'gear', labelKey: `${R}.gear`, big: true, get: () => s.engaged },
    { id: 'ratio', labelKey: `${R}.ratio`, big: true, get: ratio },
    { id: 'rpm', labelKey: `${R}.rpm`, get: () => n(s.rpm, { maximumFractionDigits: 0 }) },
    {
      id: 'outRpm',
      labelKey: `${R}.outRpm`,
      get: () => n(outRpm(s), { maximumFractionDigits: 0 }),
    },
    {
      id: 'torque',
      labelKey: `${R}.torque`,
      get: () =>
        s.engaged === 'N'
          ? '–'
          : `×${n(ratioAbs(s.engaged), { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
    },
    {
      id: 'speed',
      labelKey: `${R}.speed`,
      get: () => {
        const v = kmh(s)
        return (
          (v < -0.5 ? t(`${R}.reverse`) + ' ' : '') + n(Math.abs(v), { maximumFractionDigits: 0 })
        )
      },
    },
    {
      id: 'inRpm',
      labelKey: `${R}.inRpm`,
      detailOnly: true,
      get: () => n(inRpm(s), { maximumFractionDigits: 0 }),
    },
    {
      id: 'csRpm',
      labelKey: `${R}.csRpm`,
      detailOnly: true,
      get: () => n(csRpm(s), { maximumFractionDigits: 0 }),
    },
    {
      id: 'formula',
      labelKey: `${R}.formula`,
      detailOnly: true,
      get: () => {
        const g = s.engaged
        if (g === 'N') return t(`${R}.neutral`)
        if (g === '4') return t(`${R}.direct`)
        const v = n(ratioAbs(g), { minimumFractionDigits: 3, maximumFractionDigits: 3 })
        return `32:25 × ${TEETH_TEXT[g]} = ${v}`
      },
    },
    {
      id: 'syncDelta',
      labelKey: `${R}.syncDelta`,
      detailOnly: true,
      get: () => (s.syncing ? `${n(syncDeltaRpm(s), { maximumFractionDigits: 0 })} rpm` : '–'),
    },
  ]
}

export function createStatus(s: GearboxState): () => StatusChip[] {
  return () => {
    const out: StatusChip[] = []
    if (s.clutch > 0.5) out.push({ labelKey: `${NS}.status.clutch`, hot: true })
    if (s.syncing) out.push({ labelKey: `${NS}.status.syncing`, hot: true })
    if (s.target !== s.engaged && !s.syncing) out.push({ labelKey: `${NS}.status.shifting` })
    return out
  }
}

export function createShortcuts(api: ControlApi): ShortcutDef[] {
  const { state: s } = api
  const gears: Gear[] = ['1', '2', '3', '4', '5', 'R', 'N']
  const out: ShortcutDef[] = gears.map((g) => ({
    key: g.toLowerCase(),
    labelKey: `${NS}.shortcut.gear`,
    down: () => api.requestGear(g),
  }))
  out.push(
    {
      key: ' ',
      labelKey: `${NS}.shortcut.clutch`,
      down: () => (s.hold = true),
      up: () => (s.hold = false),
    },
    {
      key: 'arrowup',
      labelKey: `${NS}.shortcut.rpm`,
      down: () => (s.rpm = Math.min(MODEL.rpmMax, s.rpm + MODEL.rpmKeyStep)),
    },
    {
      key: 'arrowdown',
      labelKey: `${NS}.shortcut.rpm`,
      down: () => (s.rpm = Math.max(MODEL.rpmMin, s.rpm - MODEL.rpmKeyStep)),
    },
  )
  return out
}
