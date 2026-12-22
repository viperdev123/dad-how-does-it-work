// The guided tour is data (docs/mechanisms/water-dispenser.md §6). Texts live in i18n/*.json under `tour`.
import type { TourStep } from '@/stage/tour/types'
import { NS } from './parts'
import { BOTTLE, MODEL, TOUR } from './spec'

const k = (key: string) => `${NS}.tour.${key}`
const s = (n: number) => `s${n}`

/** The state every step sets by itself (so #tour-N works from cold). */
const base = {
  ambientC: MODEL.ambientDefault,
  hotC: TOUR.hotC,
  coldC: TOUR.coldC,
  bottleL: BOTTLE.startL,
  coldOpen: false,
  hotOpen: false,
  lockReleased: false,
  stuck: false,
}

export const tour: TourStep[] = [
  {
    id: 'bottle-air',
    titleKey: k(`${s(1)}.title`),
    view: 'bottle',
    state: { ...base },
    focus: ['bottle', 'air-bubbles', 'bottle-seat'],
    kidKey: k(`${s(1)}.kid`),
    dadKey: k(`${s(1)}.dad`),
    actions: [
      { at: 4, set: { coldOpen: true } },
      { at: 5, say: 'dad', key: k(`${s(1)}.dad2`) },
      { at: 13, set: { coldOpen: false } },
    ],
    detailKey: k(`${s(1)}.detail`),
  },
  {
    id: 'cold-side',
    titleKey: k(`${s(2)}.title`),
    view: 'cold',
    state: { ...base, coldC: 13 },
    focus: ['evaporator', 'cold-tank'],
    timeScale: 1,
    kidKey: k(`${s(2)}.kid`),
    dadKey: k(`${s(2)}.dad`),
    actions: [
      { at: 5, view: 'compressor' },
      { at: 5, focus: ['compressor', 'condenser', 'capillary-tube'] },
      { at: 6, say: 'dad', key: k(`${s(2)}.dad2`) },
    ],
    detailKey: k(`${s(2)}.detail`),
  },
  {
    id: 'hot-side',
    titleKey: k(`${s(3)}.title`),
    view: 'hot',
    state: { ...base, hotC: 78 },
    focus: ['heating-element', 'hot-tank', 'thermostat'],
    kidKey: k(`${s(3)}.kid`),
    dadKey: k(`${s(3)}.dad`),
    actions: [{ at: 6, say: 'dad', key: k(`${s(3)}.dad2`) }],
    detailKey: k(`${s(3)}.detail`),
  },
  {
    id: 'pour-hot',
    titleKey: k(`${s(4)}.title`),
    view: 'taps',
    state: { ...base, lockReleased: true },
    focus: ['hot-tap'],
    kidKey: k(`${s(4)}.kid`),
    dadKey: k(`${s(4)}.dad`),
    actions: [
      { at: 3, set: { hotOpen: true } },
      { at: 5, set: { hotOpen: false } },
      { at: 6, view: 'hot' },
      { at: 7, say: 'dad', key: k(`${s(4)}.dad2`) },
    ],
    detailKey: k(`${s(4)}.detail`),
  },
  {
    id: 'child-lock',
    titleKey: k(`${s(5)}.title`),
    view: 'taps',
    state: { ...base },
    focus: ['child-lock', 'hot-tap'],
    kidKey: k(`${s(5)}.kid`),
    dadKey: k(`${s(5)}.dad`),
    actions: [
      { at: 3, set: { hotOpen: true } },
      { at: 5, set: { hotOpen: false } },
      { at: 5, say: 'dad', key: k(`${s(5)}.dad2`) },
      { at: 8, set: { lockReleased: true } },
      { at: 10, set: { hotOpen: true } },
      { at: 12, set: { hotOpen: false } },
    ],
    detailKey: k(`${s(5)}.detail`),
  },
  {
    id: 'fuse',
    titleKey: k(`${s(6)}.title`),
    view: 'hot',
    state: { ...base, hotC: 91, stuck: true },
    focus: ['thermal-fuse', 'thermostat', 'float-switch'],
    dadKey: k(`${s(6)}.dad`),
    actions: [
      { at: 8, say: 'dad', key: k(`${s(6)}.dad2`) },
      { at: 22, set: { stuck: false } },
    ],
    detailKey: k(`${s(6)}.detail`),
  },
]
