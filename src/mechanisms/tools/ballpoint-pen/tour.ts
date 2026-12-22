// The guided tour is data (docs/mechanisms/ballpoint-pen.md §6). Texts live in i18n/*.json under `tour`.
import type { TourStep } from '@/stage/tour/types'
import { NS } from './parts'
import { TOUR } from './spec'

const k = (key: string) => `${NS}.tour.${key}`
const s = (n: number) => `s${n}`

/** every step sets the pen, the paper and the finger itself, so #tour-N works from cold */
const base = { pressing: false, write: 0 }
/** the press and the release take about a second each */
const SLOW = 0.15

export const tour: TourStep[] = [
  {
    id: 'whats-inside',
    titleKey: k(`${s(1)}.title`),
    view: 'overview',
    state: { ...base, pen: 'retracted' },
    caseMode: 'cut',
    focus: ['plunger', 'return-spring', 'refill'],
    kidKey: k(`${s(1)}.kid`),
    dadKey: k(`${s(1)}.dad`),
    actions: [{ at: 6, say: 'dad', key: k(`${s(1)}.dad2`) }],
    detailKey: k(`${s(1)}.detail`),
  },
  {
    id: 'first-press',
    titleKey: k(`${s(2)}.title`),
    view: 'ratchet',
    state: { ...base, pen: 'retracted' },
    focus: ['plunger', 'ratchet-cam'],
    timeScale: SLOW,
    kidKey: k(`${s(2)}.kid`),
    dadKey: k(`${s(2)}.dad`),
    actions: [
      { at: 2, set: { pressing: true } },
      { at: 6, say: 'dad', key: k(`${s(2)}.dad2`) },
    ],
    detailKey: k(`${s(2)}.detail`),
  },
  {
    id: 'release-lock',
    titleKey: k(`${s(3)}.title`),
    view: 'ratchet',
    state: { ...base, pressing: true, pen: 'bottom-from-retracted' },
    focus: ['fixed-teeth', 'ratchet-cam', 'return-spring'],
    timeScale: SLOW,
    kidKey: k(`${s(3)}.kid`),
    dadKey: k(`${s(3)}.dad`),
    actions: [
      { at: 2, set: { pressing: false } },
      { at: 3, view: 'nib' },
      { at: 7, say: 'dad', key: k(`${s(3)}.dad2`) },
    ],
    detailKey: k(`${s(3)}.detail`),
  },
  {
    id: 'writing',
    titleKey: k(`${s(4)}.title`),
    view: 'nib',
    state: { ...base, pen: 'locked' },
    focus: ['ball', 'ink-film', 'tip-socket'],
    timeScale: 0.5,
    kidKey: k(`${s(4)}.kid`),
    dadKey: k(`${s(4)}.dad`),
    actions: [
      { at: 1.5, set: { write: TOUR.writeEnd } },
      { at: 3, view: 'ball' },
      { at: 8, say: 'dad', key: k(`${s(4)}.dad2`) },
    ],
    detailKey: k(`${s(4)}.detail`),
  },
  {
    id: 'second-press',
    titleKey: k(`${s(5)}.title`),
    view: 'ratchet',
    state: { ...base, pen: 'locked' },
    focus: ['plunger', 'ratchet-cam'],
    timeScale: SLOW,
    kidKey: k(`${s(5)}.kid`),
    dadKey: k(`${s(5)}.dad`),
    actions: [
      { at: 2, set: { pressing: true } },
      { at: 6, say: 'dad', key: k(`${s(5)}.dad2`) },
    ],
    detailKey: k(`${s(5)}.detail`),
  },
  {
    id: 'release-retract',
    titleKey: k(`${s(6)}.title`),
    view: 'ratchet',
    state: { ...base, pressing: true, pen: 'bottom-from-locked' },
    focus: ['fixed-teeth', 'ratchet-cam'],
    timeScale: SLOW,
    kidKey: k(`${s(6)}.kid`),
    dadKey: k(`${s(6)}.dad`),
    actions: [
      { at: 2, set: { pressing: false } },
      { at: 3, view: 'nib' },
      { at: 7, say: 'dad', key: k(`${s(6)}.dad2`) },
    ],
    detailKey: k(`${s(6)}.detail`),
  },
  {
    id: 'half-step',
    titleKey: k(`${s(7)}.title`),
    view: 'spring',
    state: { ...base, pen: 'retracted' },
    focus: ['return-spring', 'ratchet-cam', 'fixed-teeth'],
    timeScale: SLOW,
    dadKey: k(`${s(7)}.dad`),
    actions: [
      { at: 2, set: { pressing: true } },
      { at: 4, set: { pressing: false } },
      { at: 7, set: { pressing: true } },
      { at: 9, set: { pressing: false } },
      { at: 8, say: 'dad', key: k(`${s(7)}.dad2`) },
    ],
    detailKey: k(`${s(7)}.detail`),
  },
]
