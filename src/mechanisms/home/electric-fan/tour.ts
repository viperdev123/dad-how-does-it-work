// The guided tour is data (docs/mechanisms/electric-fan.md §6). Texts live in i18n/*.json under `tour`.
import type { TourStep } from '@/stage/tour/types'
import { NS } from './parts'

const k = (key: string) => `${NS}.tour.${key}`
const s = (n: number) => `s${n}`

/** Every step sets the switch, the clutch and the tilt itself, so #tour-N works from cold. */
export const tour: TourStep[] = [
  {
    id: 'what-it-does',
    titleKey: k(`${s(1)}.title`),
    view: 'overview',
    state: { level: '2', oscillate: false, tilt: 0 },
    caseMode: 'closed',
    focus: ['fan-blades'],
    kidKey: k(`${s(1)}.kid`),
    dadKey: k(`${s(1)}.dad`),
    actions: [{ at: 5, say: 'dad', key: k(`${s(1)}.dad2`) }],
    detailKey: k(`${s(1)}.detail`),
  },
  {
    id: 'motor',
    titleKey: k(`${s(2)}.title`),
    view: 'motor',
    state: { level: '2', oscillate: false, tilt: 0 },
    caseMode: 'cut',
    focus: ['stator-coils', 'rotor'],
    kidKey: k(`${s(2)}.kid`),
    dadKey: k(`${s(2)}.dad`),
    actions: [{ at: 5, say: 'dad', key: k(`${s(2)}.dad2`) }],
    detailKey: k(`${s(2)}.detail`),
  },
  {
    id: 'speed-switch',
    titleKey: k(`${s(3)}.title`),
    view: 'motor',
    state: { level: '1', oscillate: false, tilt: 0 },
    caseMode: 'cut',
    focus: ['speed-switch', 'stator-coils'],
    kidKey: k(`${s(3)}.kid`),
    dadKey: k(`${s(3)}.dad`),
    actions: [
      { at: 4, set: { level: '2' } },
      { at: 7.5, set: { level: '3' } },
      { at: 10, say: 'dad', key: k(`${s(3)}.dad2`) },
    ],
    detailKey: k(`${s(3)}.detail`),
  },
  {
    id: 'blades',
    titleKey: k(`${s(4)}.title`),
    view: 'blades',
    state: { level: '3', oscillate: false, tilt: 0 },
    caseMode: 'closed',
    focus: ['fan-blades'],
    kidKey: k(`${s(4)}.kid`),
    dadKey: k(`${s(4)}.dad`),
    actions: [
      { at: 3, focus: ['front-guard'] },
      { at: 5.5, say: 'dad', key: k(`${s(4)}.dad2`) },
    ],
    detailKey: k(`${s(4)}.detail`),
  },
  {
    id: 'gearbox',
    titleKey: k(`${s(5)}.title`),
    view: 'gearbox',
    state: { level: '3', oscillate: true, tilt: 0 },
    caseMode: 'cut',
    focus: ['worm', 'worm-wheel', 'pinion', 'output-gear'],
    kidKey: k(`${s(5)}.kid`),
    dadKey: k(`${s(5)}.dad`),
    actions: [{ at: 6, say: 'dad', key: k(`${s(5)}.dad2`) }],
    detailKey: k(`${s(5)}.detail`),
  },
  {
    id: 'swing',
    titleKey: k(`${s(6)}.title`),
    view: 'linkage',
    state: { level: '3', oscillate: true, tilt: 0 },
    caseMode: 'cut',
    focus: ['crank-arm', 'connecting-rod', 'anchor-post'],
    kidKey: k(`${s(6)}.kid`),
    dadKey: k(`${s(6)}.dad`),
    actions: [
      { at: 3, view: 'top' },
      { at: 9, view: 'overview' },
      { at: 9.5, focus: ['clutch-knob'] },
      { at: 11, set: { oscillate: false } },
      { at: 11.5, say: 'dad', key: k(`${s(6)}.dad2`) },
    ],
    detailKey: k(`${s(6)}.detail`),
  },
]
