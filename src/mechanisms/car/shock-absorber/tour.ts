// The guided tour is data (docs/mechanisms/shock-absorber.md §6). Texts live in i18n/*.json under `tour`.
import type { TourStep } from '@/stage/tour/types'
import { NS } from './parts'
import { MODEL, TOUR } from './spec'

const k = (key: string) => `${NS}.tour.${key}`
const s = (n: number) => `s${n}`

/** The state every step sets by itself (so #tour-N works from cold). */
const base = {
  roadType: 'bump',
  speedKmh: TOUR.speedKmh,
  damperOn: true,
  setting: 'medium',
  preload: MODEL.preloadDefault,
  lead: TOUR.lead,
  kickMm: 0,
}

/** a slow-motion factor for the steps where the valves matter */
const SLOW = 0.3

export const tour: TourStep[] = [
  {
    id: 'spring-only',
    titleKey: k(`${s(1)}.title`),
    view: 'overview',
    state: { ...base, roadType: 'smooth', damperOn: false, kickMm: TOUR.kickMm },
    caseMode: 'cut',
    focus: ['coil-spring'],
    kidKey: k(`${s(1)}.kid`),
    dadKey: k(`${s(1)}.dad`),
    actions: [
      { at: 5, say: 'dad', key: k(`${s(1)}.dad2`) },
      { at: 12, set: { damperOn: true } },
      { at: 13, focus: ['outer-tube'] },
    ],
    detailKey: k(`${s(1)}.detail`),
  },
  {
    id: 'oil-tube',
    titleKey: k(`${s(2)}.title`),
    view: 'damper',
    state: { ...base, lead: 2.5 },
    focus: ['outer-tube', 'inner-tube', 'oil'],
    kidKey: k(`${s(2)}.kid`),
    dadKey: k(`${s(2)}.dad`),
    actions: [{ at: 6, say: 'dad', key: k(`${s(2)}.dad2`) }],
    detailKey: k(`${s(2)}.detail`),
  },
  {
    id: 'piston-valves',
    titleKey: k(`${s(3)}.title`),
    view: 'piston',
    state: { ...base, lead: 1.5 },
    focus: ['piston', 'compression-valve', 'rebound-valve'],
    timeScale: SLOW,
    kidKey: k(`${s(3)}.kid`),
    dadKey: k(`${s(3)}.dad`),
    actions: [
      { at: 4, say: 'dad', key: k(`${s(3)}.dad2`) },
      { at: 4, focus: ['oil-flow', 'compression-valve'] },
      { at: 8, focus: ['oil-flow', 'rebound-valve'] },
    ],
    detailKey: k(`${s(3)}.detail`),
  },
  {
    id: 'asymmetric',
    titleKey: k(`${s(4)}.title`),
    view: 'piston',
    state: { ...base, roadType: 'pothole', lead: 1.5 },
    focus: ['compression-valve', 'rebound-valve'],
    timeScale: SLOW,
    kidKey: k(`${s(4)}.kid`),
    dadKey: k(`${s(4)}.dad`),
    actions: [{ at: 5, say: 'dad', key: k(`${s(4)}.dad2`) }],
    detailKey: k(`${s(4)}.detail`),
  },
  {
    id: 'base-valve-gas',
    titleKey: k(`${s(5)}.title`),
    view: 'base',
    state: { ...base, lead: 1.5, speedKmh: 40 },
    focus: ['base-valve', 'gas', 'oil'],
    timeScale: SLOW,
    kidKey: k(`${s(5)}.kid`),
    dadKey: k(`${s(5)}.dad`),
    actions: [{ at: 5, say: 'dad', key: k(`${s(5)}.dad2`) }],
    detailKey: k(`${s(5)}.detail`),
  },
  {
    id: 'try-it',
    titleKey: k(`${s(6)}.title`),
    view: 'overview',
    state: { ...base, roadType: 'washboard', speedKmh: 18, damperOn: false },
    caseMode: 'closed',
    dadKey: k(`${s(6)}.dad`),
    actions: [
      { at: 8, say: 'dad', key: k(`${s(6)}.dad2`) },
      { at: 9, set: { damperOn: true, setting: 'firm' } },
      { at: 9, caseMode: 'cut' },
    ],
    detailKey: k(`${s(6)}.detail`),
  },
]
