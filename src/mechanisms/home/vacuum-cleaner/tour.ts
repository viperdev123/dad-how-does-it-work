// The guided tour is data (docs/mechanisms/vacuum-cleaner.md §6): it follows the air from the nozzle to the exhaust.
import type { TourStep } from '@/stage/tour/types'
import { NS } from './parts'

const k = (key: string) => `${NS}.tour.${key}`
const s = (n: number) => `s${n}`

/** Every step sets the switch, the hose, the filter and the floor itself, so #tour-N works from cold. */
export const tour: TourStep[] = [
  {
    id: 'nozzle',
    titleKey: k(`${s(1)}.title`),
    view: 'nozzle',
    state: { level: '2', blocked: false, clog: 0, floor: 'carpet', binFill: 0 },
    caseMode: 'cut',
    focus: ['brush-roll'],
    kidKey: k(`${s(1)}.kid`),
    dadKey: k(`${s(1)}.dad`),
    actions: [
      { at: 5, say: 'dad', key: k(`${s(1)}.dad2`) },
      { at: 9, set: { floor: 'hard' } },
      { at: 9.5, focus: ['floor-nozzle'] },
    ],
    detailKey: k(`${s(1)}.detail`),
  },
  {
    id: 'hose',
    titleKey: k(`${s(2)}.title`),
    view: 'hose',
    state: { level: '3', blocked: false, clog: 0, floor: 'hard', binFill: 0 },
    caseMode: 'cut',
    focus: ['hose'],
    kidKey: k(`${s(2)}.kid`),
    dadKey: k(`${s(2)}.dad`),
    actions: [
      { at: 6, set: { blocked: true } },
      { at: 6.5, focus: ['blockage'] },
      { at: 8, say: 'dad', key: k(`${s(2)}.dad2`) },
      { at: 16, set: { blocked: false } },
      { at: 16.5, focus: ['hose'] },
    ],
    detailKey: k(`${s(2)}.detail`),
  },
  {
    id: 'cyclone',
    titleKey: k(`${s(3)}.title`),
    view: 'cyclone',
    state: { level: '3', blocked: false, clog: 0, floor: 'hard', binFill: 0.1 },
    caseMode: 'cut',
    focus: ['tangential-inlet', 'cyclone-cone'],
    kidKey: k(`${s(3)}.kid`),
    dadKey: k(`${s(3)}.dad`),
    actions: [
      { at: 5, focus: ['dust-bin', 'dust-heap'] },
      { at: 8, say: 'dad', key: k(`${s(3)}.dad2`) },
      { at: 12, focus: ['vortex-finder'] },
    ],
    detailKey: k(`${s(3)}.detail`),
  },
  {
    id: 'filter',
    titleKey: k(`${s(4)}.title`),
    view: 'filter',
    state: { level: '3', blocked: false, clog: 0, floor: 'hard', binFill: 0.2 },
    caseMode: 'cut',
    focus: ['pre-filter'],
    kidKey: k(`${s(4)}.kid`),
    dadKey: k(`${s(4)}.dad`),
    actions: [
      { at: 6, set: { clog: 90 } },
      { at: 9, say: 'dad', key: k(`${s(4)}.dad2`) },
      { at: 16, set: { clog: 0 } },
    ],
    detailKey: k(`${s(4)}.detail`),
  },
  {
    id: 'fan',
    titleKey: k(`${s(5)}.title`),
    view: 'fan',
    state: { level: '3', blocked: false, clog: 0, floor: 'hard', binFill: 0.2 },
    caseMode: 'cut',
    focus: ['impeller', 'motor'],
    kidKey: k(`${s(5)}.kid`),
    dadKey: k(`${s(5)}.dad`),
    actions: [
      { at: 5, focus: ['motor-coils'] },
      { at: 8, say: 'dad', key: k(`${s(5)}.dad2`) },
    ],
    detailKey: k(`${s(5)}.detail`),
  },
  {
    id: 'exhaust',
    titleKey: k(`${s(6)}.title`),
    view: 'exhaust',
    state: { level: '3', blocked: false, clog: 0, floor: 'hard', binFill: 0.2 },
    caseMode: 'cut',
    focus: ['hepa-filter', 'exhaust-grille'],
    kidKey: k(`${s(6)}.kid`),
    dadKey: k(`${s(6)}.dad`),
    actions: [
      { at: 6, say: 'dad', key: k(`${s(6)}.dad2`) },
      { at: 10, view: 'overview' },
      { at: 10.5, set: { level: '1' } },
    ],
    detailKey: k(`${s(6)}.detail`),
  },
]
