// The guided tour is data (docs/mechanisms/scooter-cvt.md §6). Texts live in i18n/*.json under `tour`.
import type { TourStep } from '@/stage/tour/types'
import { NS } from './parts'

const k = (key: string) => `${NS}.tour.${key}`
const s = (n: number) => `s${n}`

/** Every step sets speed, throttle, hill and grip itself, so #tour-N works from any state. */
export const tour: TourStep[] = [
  {
    id: 'idle',
    titleKey: k(`${s(1)}.title`),
    view: 'clutch',
    state: { speed: 0, throttle: 0, slope: 0, boost: false },
    focus: ['clutch-shoes', 'clutch-drum'],
    caseMode: 'cut',
    kidKey: k(`${s(1)}.kid`),
    dadKey: k(`${s(1)}.dad`),
    actions: [
      { at: 4, set: { throttle: 12 } },
      { at: 4.2, say: 'dad', key: k(`${s(1)}.dad2`) },
    ],
    detailKey: k(`${s(1)}.detail`),
  },
  {
    id: 'launch',
    titleKey: k(`${s(2)}.title`),
    view: 'variator',
    state: { speed: 0, throttle: 0, slope: 0, boost: false },
    focus: ['weight-rollers', 'drive-belt'],
    caseMode: 'cut',
    kidKey: k(`${s(2)}.kid`),
    dadKey: k(`${s(2)}.dad`),
    actions: [
      { at: 1.5, set: { boost: true } },
      { at: 3, say: 'dad', key: k(`${s(2)}.dad2`) },
      { at: 9, set: { boost: false, throttle: 25 } },
    ],
    waitFor: { key: 'boost', equals: true, hintKey: k('hint.boost') },
    detailKey: k(`${s(2)}.detail`),
  },
  {
    id: 'mid',
    titleKey: k(`${s(3)}.title`),
    view: 'section',
    state: { speed: 42, throttle: 35, slope: 0, boost: false },
    focus: ['drive-belt', 'drive-sliding-face', 'driven-sliding-face'],
    caseMode: 'cut',
    kidKey: k(`${s(3)}.kid`),
    dadKey: k(`${s(3)}.dad`),
    actions: [{ at: 5, say: 'dad', key: k(`${s(3)}.dad2`) }],
    detailKey: k(`${s(3)}.detail`),
  },
  {
    id: 'top',
    titleKey: k(`${s(4)}.title`),
    view: 'section',
    state: { speed: 85, throttle: 100, slope: 0, boost: false },
    focus: ['drive-belt', 'drive-sliding-face', 'driven-sliding-face'],
    caseMode: 'cut',
    kidKey: k(`${s(4)}.kid`),
    dadKey: k(`${s(4)}.dad`),
    actions: [{ at: 5, say: 'dad', key: k(`${s(4)}.dad2`) }],
    detailKey: k(`${s(4)}.detail`),
  },
  {
    id: 'hill',
    titleKey: k(`${s(5)}.title`),
    view: 'driven',
    state: { speed: 30, throttle: 70, slope: 0, boost: false },
    focus: ['helix-cam', 'torque-spring'],
    caseMode: 'cut',
    kidKey: k(`${s(5)}.kid`),
    dadKey: k(`${s(5)}.dad`),
    actions: [
      { at: 1.5, set: { slope: 15 } },
      { at: 5, say: 'dad', key: k(`${s(5)}.dad2`) },
    ],
    detailKey: k(`${s(5)}.detail`),
  },
  {
    id: 'reduction',
    titleKey: k(`${s(6)}.title`),
    view: 'gears',
    state: { speed: 40, throttle: 35, slope: 0, boost: false },
    focus: ['reduction-pinion', 'counter-gear', 'counter-pinion', 'wheel-gear'],
    caseMode: 'hidden',
    kidKey: k(`${s(6)}.kid`),
    dadKey: k(`${s(6)}.dad`),
    detailKey: k(`${s(6)}.detail`),
  },
  {
    id: 'try-it',
    titleKey: k(`${s(7)}.title`),
    view: 'overview',
    state: { speed: 30, throttle: 30, slope: 0, boost: false },
    caseMode: 'cut',
    dadKey: k(`${s(7)}.dad`),
    detailKey: k(`${s(7)}.detail`),
  },
]
