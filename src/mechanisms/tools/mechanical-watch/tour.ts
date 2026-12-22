// The guided tour is data (docs/mechanisms/mechanical-watch.md §7). It follows the energy:
// spring → gear train → escapement → balance → hands. Texts live in i18n/*.json under `tour`.
import type { TourStep } from '@/stage/tour/types'
import { NS } from './parts'
import { TOUR } from './spec'

const k = (key: string) => `${NS}.tour.${key}`
const s = (n: number) => `s${n}`

/** The state every step sets by itself (so #tour-N works from cold). */
const base = {
  running: true,
  winding: false,
  speed: '1',
  bridges: true,
  turns: TOUR.turns,
  clock: TOUR.clock,
}

export const tour: TourStep[] = [
  {
    id: 'what-it-is',
    titleKey: k(`${s(1)}.title`),
    view: 'face',
    state: { ...base, speed: '60' },
    caseMode: 'closed',
    kidKey: k(`${s(1)}.kid`),
    dadKey: k(`${s(1)}.dad`),
    actions: [
      { at: 6, say: 'dad', key: k(`${s(1)}.dad2`) },
      { at: 6, view: 'overview' },
    ],
    detailKey: k(`${s(1)}.detail`),
  },
  {
    id: 'mainspring',
    titleKey: k(`${s(2)}.title`),
    view: 'barrel',
    state: { ...base, turns: 1.2, bridges: false },
    caseMode: 'cut',
    focus: ['barrel', 'mainspring'],
    kidKey: k(`${s(2)}.kid`),
    dadKey: k(`${s(2)}.dad`),
    actions: [
      { at: 3, set: { winding: true } },
      { at: 3, say: 'dad', key: k(`${s(2)}.dad2`) },
      { at: 11, set: { winding: false } },
    ],
    detailKey: k(`${s(2)}.detail`),
  },
  {
    id: 'gear-train',
    titleKey: k(`${s(3)}.title`),
    view: 'train',
    state: { ...base, speed: '60', bridges: false },
    caseMode: 'cut',
    focus: ['centre-wheel', 'third-wheel', 'fourth-wheel'],
    dim: true,
    kidKey: k(`${s(3)}.kid`),
    dadKey: k(`${s(3)}.dad`),
    actions: [{ at: 6, say: 'dad', key: k(`${s(3)}.dad2`) }],
    detailKey: k(`${s(3)}.detail`),
  },
  {
    id: 'escapement',
    titleKey: k(`${s(4)}.title`),
    view: 'escapement',
    state: { ...base, speed: '0.02', bridges: false },
    caseMode: 'cut',
    focus: ['escape-wheel', 'pallet-fork'],
    dim: true,
    kidKey: k(`${s(4)}.kid`),
    dadKey: k(`${s(4)}.dad`),
    actions: [{ at: 7, say: 'dad', key: k(`${s(4)}.dad2`) }],
    detailKey: k(`${s(4)}.detail`),
  },
  {
    id: 'balance',
    titleKey: k(`${s(5)}.title`),
    view: 'balance',
    state: { ...base, speed: '0.25', bridges: false },
    caseMode: 'cut',
    focus: ['balance-wheel', 'hairspring'],
    kidKey: k(`${s(5)}.kid`),
    dadKey: k(`${s(5)}.dad`),
    actions: [
      { at: 7, say: 'dad', key: k(`${s(5)}.dad2`) },
      { at: 7, set: { speed: '1' } },
    ],
    detailKey: k(`${s(5)}.detail`),
  },
  {
    id: 'motion-works',
    titleKey: k(`${s(6)}.title`),
    view: 'motion',
    state: { ...base, speed: '60' },
    caseMode: 'cut',
    focus: ['cannon-pinion', 'minute-wheel', 'hour-wheel'],
    dim: true,
    kidKey: k(`${s(6)}.kid`),
    dadKey: k(`${s(6)}.dad`),
    actions: [{ at: 6, say: 'dad', key: k(`${s(6)}.dad2`) }],
    detailKey: k(`${s(6)}.detail`),
  },
  {
    id: 'hands',
    titleKey: k(`${s(7)}.title`),
    view: 'face',
    state: { ...base, speed: '1' },
    caseMode: 'closed',
    focus: ['seconds-hand'],
    dadKey: k(`${s(7)}.dad`),
    actions: [
      { at: 7, say: 'dad', key: k(`${s(7)}.dad2`) },
      { at: 7, set: { speed: '600' } },
    ],
    detailKey: k(`${s(7)}.detail`),
  },
]
