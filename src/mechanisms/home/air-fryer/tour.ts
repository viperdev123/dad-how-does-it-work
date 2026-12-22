// The guided tour is data (docs/mechanisms/air-fryer.md §6). Texts live in i18n/*.json under `tour`.
import type { TourStep } from '@/stage/tour/types'
import { NS } from './parts'
import { TOUR } from './spec'

const k = (key: string) => `${NS}.tour.${key}`
const s = (n: number) => `s${n}`

/** The state every step sets by itself (so #tour-N works from cold). */
const base = {
  running: true,
  setC: TOUR.setC,
  timerMin: TOUR.timerMin,
  basketIn: true,
  airC: TOUR.hotAirC,
  foodC: 40,
  dry: 0,
  brown: 0,
}

export const tour: TourStep[] = [
  {
    id: 'what-it-is',
    titleKey: k(`${s(1)}.title`),
    view: 'overview',
    state: { ...base, running: false, airC: 25, foodC: 25 },
    caseMode: 'cut',
    kidKey: k(`${s(1)}.kid`),
    dadKey: k(`${s(1)}.dad`),
    actions: [
      { at: 5, set: { running: true } },
      { at: 6, say: 'dad', key: k(`${s(1)}.dad2`) },
    ],
    detailKey: k(`${s(1)}.detail`),
  },
  {
    id: 'hot-coil',
    titleKey: k(`${s(2)}.title`),
    view: 'heater',
    state: { ...base, airC: 120, foodC: 40 },
    focus: ['heating-element', 'temp-sensor'],
    kidKey: k(`${s(2)}.kid`),
    dadKey: k(`${s(2)}.dad`),
    actions: [{ at: 5, say: 'dad', key: k(`${s(2)}.dad2`) }],
    detailKey: k(`${s(2)}.detail`),
  },
  {
    id: 'fan',
    titleKey: k(`${s(3)}.title`),
    view: 'inside',
    state: { ...base, foodC: 40 },
    focus: ['fan', 'fan-motor'],
    kidKey: k(`${s(3)}.kid`),
    dadKey: k(`${s(3)}.dad`),
    actions: [{ at: 5, say: 'dad', key: k(`${s(3)}.dad2`) }],
    detailKey: k(`${s(3)}.detail`),
  },
  {
    id: 'steam',
    titleKey: k(`${s(4)}.title`),
    view: 'basket',
    state: { ...base, foodC: 80 },
    focus: ['food', 'basket'],
    timeScale: 1,
    kidKey: k(`${s(4)}.kid`),
    dadKey: k(`${s(4)}.dad`),
    actions: [{ at: 6, say: 'dad', key: k(`${s(4)}.dad2`) }],
    detailKey: k(`${s(4)}.detail`),
  },
  {
    id: 'browning',
    titleKey: k(`${s(5)}.title`),
    view: 'basket',
    state: { ...base, foodC: 140, dry: 0.9 },
    focus: ['food'],
    timeScale: 1,
    kidKey: k(`${s(5)}.kid`),
    dadKey: k(`${s(5)}.dad`),
    actions: [{ at: 6, say: 'dad', key: k(`${s(5)}.dad2`) }],
    detailKey: k(`${s(5)}.detail`),
  },
  {
    id: 'control',
    titleKey: k(`${s(6)}.title`),
    view: 'panel',
    state: { ...base, airC: 178, foodC: 90, dry: 0.2 },
    focus: ['temp-dial', 'timer-dial', 'safety-switch'],
    timeScale: 1,
    dadKey: k(`${s(6)}.dad`),
    actions: [
      { at: 5, view: 'overview' },
      { at: 5, set: { basketIn: false } },
      { at: 6, say: 'dad', key: k(`${s(6)}.dad2`) },
      { at: 11, set: { basketIn: true } },
    ],
    detailKey: k(`${s(6)}.detail`),
  },
]
