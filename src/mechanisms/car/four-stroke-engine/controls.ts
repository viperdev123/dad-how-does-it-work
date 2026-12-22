import type { ControlDef, ReadoutDef, ShortcutDef, StatusChip } from '../../types'
import {
  bar,
  camAngle,
  gasTemp,
  imep,
  meanTorque,
  powerKw,
  pressure,
  strokeId,
  valveLift,
  volumeM3,
  type EngineState,
} from './model'
import { NS } from './parts'
import { CAM, ENGINE, MODEL, UNIT_MM } from './spec'

export interface ControlApi {
  state: EngineState
  t: (key: string, params?: Record<string, unknown>) => string
  n: (value: number, opts?: Intl.NumberFormatOptions) => string
}

export function createControls(): ControlDef[] {
  return [
    {
      kind: 'slider',
      id: 'rpm',
      labelKey: `${NS}.ctrl.rpm`,
      min: MODEL.rpmMin,
      max: MODEL.rpmMax,
      step: 100,
      unit: 'rpm',
      bind: 'rpm',
    },
    {
      kind: 'slider',
      id: 'throttle',
      labelKey: `${NS}.ctrl.throttle`,
      min: 0,
      max: 100,
      step: 5,
      unit: '%',
      bind: 'throttle',
    },
    { kind: 'toggle', id: 'ignition', labelKey: `${NS}.ctrl.ignition`, bind: 'ignition' },
    {
      kind: 'segmented',
      id: 'mode',
      labelKey: `${NS}.ctrl.mode`,
      options: [
        { value: 'run', labelKey: `${NS}.ctrl.modeRun` },
        { value: 'step', labelKey: `${NS}.ctrl.modeStep` },
      ],
      bind: 'mode',
    },
    {
      kind: 'hold',
      id: 'next',
      labelKey: `${NS}.ctrl.next`,
      hintKey: `${NS}.ctrl.nextHint`,
      bind: 'next',
      key: 'n',
    },
  ]
}

export function createReadouts({ state: s, t, n }: ControlApi): ReadoutDef[] {
  const R = `${NS}.readout`
  const f = (v: number, d = 0) => n(v, { minimumFractionDigits: d, maximumFractionDigits: d })
  const fired = () => s.ignition
  return [
    { id: 'angle', labelKey: `${R}.angle`, big: true, get: () => `${f(s.angle)}°` },
    {
      id: 'stroke',
      labelKey: `${R}.stroke`,
      get: () => t(`${NS}.stroke.${strokeId(s.angle)}`),
    },
    {
      id: 'pressure',
      labelKey: `${R}.pressure`,
      get: () => f(bar(pressure(s.angle, s.throttle, fired())), 1),
    },
    {
      id: 'temp',
      labelKey: `${R}.temp`,
      get: () => f(gasTemp(s.angle, s.throttle, fired()) - 273.15),
    },
    { id: 'volume', labelKey: `${R}.volume`, get: () => f(volumeM3(s.angle) * 1e6) },
    { id: 'torque', labelKey: `${R}.torque`, get: () => f(meanTorque(s.throttle, fired()), 1) },
    { id: 'power', labelKey: `${R}.power`, get: () => f(powerKw(s.rpm, s.throttle, fired()), 1) },
    {
      id: 'intakeLift',
      labelKey: `${R}.intakeLift`,
      detailOnly: true,
      get: () => f(valveLift('intake', s.angle) * UNIT_MM, 1),
    },
    {
      id: 'exhaustLift',
      labelKey: `${R}.exhaustLift`,
      detailOnly: true,
      get: () => f(valveLift('exhaust', s.angle) * UNIT_MM, 1),
    },
    { id: 'cam', labelKey: `${R}.cam`, detailOnly: true, get: () => `${f(camAngle(s.angle))}°` },
    {
      id: 'imep',
      labelKey: `${R}.imep`,
      detailOnly: true,
      get: () => f(bar(imep(s.throttle, fired())), 1),
    },
    {
      id: 'ratio',
      labelKey: `${R}.ratio`,
      detailOnly: true,
      get: () => `${ENGINE.compressionRatio} : 1`,
    },
    {
      id: 'camLift',
      labelKey: `${R}.camLift`,
      detailOnly: true,
      get: () => f(CAM.lift * UNIT_MM, 1),
    },
  ]
}

export function createStatus(s: EngineState): () => StatusChip[] {
  return () => {
    const id = strokeId(s.angle)
    const out: StatusChip[] = [
      { labelKey: `${NS}.stroke.${id}`, hot: id === 'power' && s.ignition },
    ]
    if (!s.ignition) out.push({ labelKey: `${NS}.status.noSpark`, hot: true })
    return out
  }
}

export function createShortcuts(s: EngineState): ShortcutDef[] {
  const rpm = (d: number) => () => {
    s.rpm = Math.min(MODEL.rpmMax, Math.max(MODEL.rpmMin, s.rpm + d))
  }
  return [
    {
      key: 'n',
      labelKey: `${NS}.shortcut.next`,
      down: () => (s.next = true),
      up: () => (s.next = false),
    },
    { key: 'arrowup', labelKey: `${NS}.shortcut.rpm`, down: rpm(MODEL.rpmKeyStep) },
    { key: 'arrowdown', labelKey: `${NS}.shortcut.rpm`, down: rpm(-MODEL.rpmKeyStep) },
  ]
}
