// The guided tour is data (docs/mechanisms/disc-brake.md §6). Texts live in i18n/*.json under `tour`.
import type { TourStep } from '@/stage/tour/types'
import { NS } from './parts'
import { TOUR_TEMP_FADE } from './spec'

const k = (key: string) => `${NS}.tour.${key}`
const s = (n: number) => `s${n}`

/** Every step sets speed, cruise, temperature, force and pedal itself, so #tour-N works from cold. */
export const tour: TourStep[] = [
  {
    id: 'what-it-does',
    titleKey: k(`${s(1)}.title`),
    view: 'overview',
    state: { speed: 60, cruise: 60, temp: 25, force: 200, hold: false },
    caseMode: 'cut',
    kidKey: k(`${s(1)}.kid`),
    dadKey: k(`${s(1)}.dad`),
    actions: [{ at: 5, say: 'dad', key: k(`${s(1)}.dad2`) }],
    detailKey: k(`${s(1)}.detail`),
  },
  {
    id: 'foot-to-oil',
    titleKey: k(`${s(2)}.title`),
    view: 'hydraulics',
    state: { speed: 60, cruise: 60, temp: 25, force: 200, hold: false },
    focus: ['brake-pedal', 'pushrod', 'master-piston'],
    kidKey: k(`${s(2)}.kid`),
    dadKey: k(`${s(2)}.dad`),
    actions: [
      { at: 1.5, set: { hold: true } },
      { at: 5, set: { hold: false } },
      { at: 5.2, say: 'dad', key: k(`${s(2)}.dad2`) },
    ],
    waitFor: { key: 'hold', equals: true, hintKey: k('hint.holdBrake') },
    detailKey: k(`${s(2)}.detail`),
  },
  {
    id: 'squeeze',
    titleKey: k(`${s(3)}.title`),
    view: 'caliper',
    state: { speed: 60, cruise: 60, temp: 25, force: 200, hold: false },
    focus: ['piston', 'pad-inner', 'pad-outer'],
    kidKey: k(`${s(3)}.kid`),
    dadKey: k(`${s(3)}.dad`),
    actions: [
      { at: 1.5, set: { hold: true } },
      { at: 6, set: { hold: false } },
      { at: 6.2, say: 'dad', key: k(`${s(3)}.dad2`) },
    ],
    detailKey: k(`${s(3)}.detail`),
  },
  {
    id: 'heat',
    titleKey: k(`${s(4)}.title`),
    view: 'disc',
    state: { speed: 110, cruise: 110, temp: 25, force: 300, hold: false },
    focus: ['disc'],
    kidKey: k(`${s(4)}.kid`),
    dadKey: k(`${s(4)}.dad`),
    actions: [
      { at: 1.5, set: { hold: true } },
      { at: 8, set: { hold: false } },
      { at: 8.2, say: 'dad', key: k(`${s(4)}.dad2`) },
    ],
    detailKey: k(`${s(4)}.detail`),
  },
  {
    id: 'fade',
    titleKey: k(`${s(5)}.title`),
    view: 'disc',
    state: { speed: 100, cruise: 100, temp: TOUR_TEMP_FADE, force: 250, hold: false },
    focus: ['disc', 'pad-inner', 'pad-outer'],
    kidKey: k(`${s(5)}.kid`),
    dadKey: k(`${s(5)}.dad`),
    actions: [
      { at: 1.5, set: { hold: true } },
      { at: 7, set: { hold: false } },
      { at: 7.2, say: 'dad', key: k(`${s(5)}.dad2`) },
    ],
    detailKey: k(`${s(5)}.detail`),
  },
  {
    id: 'try-it',
    titleKey: k(`${s(6)}.title`),
    view: 'overview',
    state: { speed: 80, cruise: 80, temp: 25, force: 200, hold: false },
    dadKey: k(`${s(6)}.dad`),
    detailKey: k(`${s(6)}.detail`),
  },
]
