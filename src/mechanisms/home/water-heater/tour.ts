// The guided tour is data (docs/mechanisms/water-heater.md §6). Texts live in i18n/*.json under `tour`.
import type { TourStep } from '@/stage/tour/types'
import { NS } from './parts'

const k = (key: string) => `${NS}.tour.${key}`
const s = (n: number) => `s${n}`

/** Every step sets every input, so #tour-N works from any state. */
const base = {
  tap: 50,
  knob: 'high',
  inletTemp: 25,
  elcbOn: true,
  earthed: true,
  fault: false,
  jammed: false,
  testHeld: false,
}

export const tour: TourStep[] = [
  {
    id: 'no-tank',
    titleKey: k(`${s(1)}.title`),
    view: 'overview',
    state: { ...base },
    timeScale: 0.5,
    caseMode: 'cut',
    kidKey: k(`${s(1)}.kid`),
    dadKey: k(`${s(1)}.dad`),
    actions: [{ at: 5, say: 'dad', key: k(`${s(1)}.dad2`) }],
    detailKey: k(`${s(1)}.detail`),
  },
  {
    id: 'flow-switch',
    titleKey: k(`${s(2)}.title`),
    view: 'sensor',
    state: { ...base, tap: 12 },
    timeScale: 0.5,
    focus: ['flow-piston', 'flow-magnet', 'reed-switch'],
    kidKey: k(`${s(2)}.kid`),
    dadKey: k(`${s(2)}.dad`),
    actions: [
      { at: 7, set: { tap: 40 } },
      { at: 8, say: 'dad', key: k(`${s(2)}.dad2`) },
    ],
    detailKey: k(`${s(2)}.detail`),
  },
  {
    id: 'element',
    titleKey: k(`${s(3)}.title`),
    view: 'chamber',
    state: { ...base, tap: 40 },
    timeScale: 0.5,
    focus: ['heating-element', 'heating-chamber'],
    kidKey: k(`${s(3)}.kid`),
    dadKey: k(`${s(3)}.dad`),
    actions: [
      { at: 7, set: { knob: 'mid' } },
      { at: 8, say: 'dad', key: k(`${s(3)}.dad2`) },
    ],
    detailKey: k(`${s(3)}.detail`),
  },
  {
    id: 'hot-or-strong',
    titleKey: k(`${s(4)}.title`),
    view: 'chamber',
    state: { ...base, tap: 25 },
    timeScale: 0.5,
    focus: ['chamber-water'],
    kidKey: k(`${s(4)}.kid`),
    dadKey: k(`${s(4)}.dad`),
    actions: [
      { at: 7, set: { tap: 100 } },
      { at: 8, say: 'dad', key: k(`${s(4)}.dad2`) },
    ],
    detailKey: k(`${s(4)}.detail`),
  },
  {
    id: 'overheat',
    titleKey: k(`${s(5)}.title`),
    view: 'safety',
    state: { ...base, tap: 0, jammed: true },
    timeScale: 0.6,
    focus: ['thermal-cutout', 'bimetal-disc', 'relief-valve'],
    kidKey: k(`${s(5)}.kid`),
    dadKey: k(`${s(5)}.dad`),
    actions: [{ at: 8, say: 'dad', key: k(`${s(5)}.dad2`) }],
    detailKey: k(`${s(5)}.detail`),
  },
  {
    id: 'elcb',
    titleKey: k(`${s(6)}.title`),
    view: 'elcb',
    state: { ...base },
    timeScale: 0.5,
    focus: ['elcb', 'test-button'],
    kidKey: k(`${s(6)}.kid`),
    dadKey: k(`${s(6)}.dad`),
    actions: [
      { at: 5, set: { testHeld: true } },
      { at: 6, say: 'dad', key: k(`${s(6)}.dad2`) },
      { at: 9, set: { testHeld: false } },
      { at: 11, set: { elcbOn: true } },
    ],
    detailKey: k(`${s(6)}.detail`),
  },
  {
    id: 'earth',
    titleKey: k(`${s(7)}.title`),
    view: 'overview',
    state: { ...base, fault: true, earthed: false },
    timeScale: 0.5,
    focus: ['heating-chamber', 'plug'],
    kidKey: k(`${s(7)}.kid`),
    dadKey: k(`${s(7)}.dad`),
    actions: [
      { at: 9, focus: ['earth-wire'] },
      { at: 9, set: { earthed: true } },
      { at: 10, say: 'dad', key: k(`${s(7)}.dad2`) },
    ],
    detailKey: k(`${s(7)}.detail`),
  },
]
