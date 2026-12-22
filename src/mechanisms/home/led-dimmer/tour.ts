// The guided tour is data (docs/mechanisms/led-dimmer.md §5). Texts live in i18n/*.json under `tour`.
import type { TourStep } from '@/stage/tour/types'
import { NS } from './parts'
import { TOUR } from './spec'

const k = (key: string) => `${NS}.tour.${key}`
const s = (n: number) => `s${n}`

/** The state every step sets by itself (so #tour-N works from cold). */
const base = { on: true, level: 1, mode: 'phase', bulb: 'led', pwmHz: TOUR.pwmHz }

export const tour: TourStep[] = [
  {
    id: 'what-it-is',
    titleKey: k(`${s(1)}.title`),
    view: 'overview',
    state: { ...base, level: TOUR.level },
    caseMode: 'cut',
    kidKey: k(`${s(1)}.kid`),
    dadKey: k(`${s(1)}.dad`),
    actions: [{ at: 6, say: 'dad', key: k(`${s(1)}.dad2`) }],
    detailKey: k(`${s(1)}.detail`),
  },
  {
    id: 'mains',
    titleKey: k(`${s(2)}.title`),
    view: 'bulb',
    state: base,
    focus: ['screw-base', 'base-contact', 'supply-wires'],
    kidKey: k(`${s(2)}.kid`),
    dadKey: k(`${s(2)}.dad`),
    actions: [{ at: 6, say: 'dad', key: k(`${s(2)}.dad2`) }],
    detailKey: k(`${s(2)}.detail`),
  },
  {
    id: 'rectifier',
    titleKey: k(`${s(3)}.title`),
    view: 'driver',
    state: base,
    focus: ['bridge-rectifier'],
    kidKey: k(`${s(3)}.kid`),
    dadKey: k(`${s(3)}.dad`),
    actions: [{ at: 6, say: 'dad', key: k(`${s(3)}.dad2`) }],
    detailKey: k(`${s(3)}.detail`),
  },
  {
    id: 'capacitor',
    titleKey: k(`${s(4)}.title`),
    view: 'driver',
    state: base,
    focus: ['smoothing-cap'],
    kidKey: k(`${s(4)}.kid`),
    dadKey: k(`${s(4)}.dad`),
    actions: [{ at: 6, say: 'dad', key: k(`${s(4)}.dad2`) }],
    detailKey: k(`${s(4)}.detail`),
  },
  {
    id: 'driver',
    titleKey: k(`${s(5)}.title`),
    view: 'driver',
    state: base,
    focus: ['driver-ic', 'resistor'],
    kidKey: k(`${s(5)}.kid`),
    dadKey: k(`${s(5)}.dad`),
    actions: [
      { at: 5, view: 'chips' },
      { at: 5, focus: ['led-chips', 'led-board'] },
      { at: 6, say: 'dad', key: k(`${s(5)}.dad2`) },
      { at: 11, view: 'sink' },
      { at: 11, focus: ['heat-sink'] },
      { at: 12, say: 'dad', key: k(`${s(5)}.dad3`) },
    ],
    detailKey: k(`${s(5)}.detail`),
  },
  {
    id: 'dimmer',
    titleKey: k(`${s(6)}.title`),
    view: 'dimmer',
    state: { ...base, level: 1 },
    focus: ['triac', 'dimmer-knob'],
    kidKey: k(`${s(6)}.kid`),
    dadKey: k(`${s(6)}.dad`),
    actions: [
      { at: 4, view: 'waves' },
      { at: 4, focus: ['wave-mains', 'wave-ghost'] },
      { at: 5, set: { level: 0.55 } },
      { at: 9, set: { level: 0.25 } },
      { at: 10, say: 'dad', key: k(`${s(6)}.dad2`) },
    ],
    detailKey: k(`${s(6)}.detail`),
  },
  {
    id: 'flicker',
    titleKey: k(`${s(7)}.title`),
    view: 'overview',
    state: { ...base, level: TOUR.lowLevel },
    focus: ['wave-current', 'led-chips'],
    kidKey: k(`${s(7)}.kid`),
    dadKey: k(`${s(7)}.dad`),
    actions: [
      { at: 6, say: 'dad', key: k(`${s(7)}.dad2`) },
      { at: 7, set: { mode: 'pwm' } },
      { at: 12, set: { bulb: 'incandescent', mode: 'phase', level: 0.5 } },
      { at: 13, say: 'dad', key: k(`${s(7)}.dad3`) },
    ],
    detailKey: k(`${s(7)}.detail`),
  },
]
