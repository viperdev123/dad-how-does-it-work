// The guided tour is data (docs/mechanisms/washing-machine.md §6). Texts live in i18n/*.json under `tour`.
import type { TourStep } from '@/stage/tour/types'
import { NS } from './parts'
import { PROGRAMS, TOUR } from './spec'

const k = (key: string) => `${NS}.tour.${key}`
const s = (n: number) => `s${n}`

/** The state every step sets by itself (so #tour-N works from cold). */
const base = {
  running: true,
  program: 'cotton',
  loadKg: 4,
  spinRpm: TOUR.spinRpm,
  unbalanced: false,
  phase: 'idle',
  level: 0,
  rpm: 0,
  w: 0,
  tempC: 20,
}
/** a soaked load washing in a full tub */
const washing = {
  ...base,
  phase: 'wash',
  level: TOUR.washLevel,
  rpm: PROGRAMS.cotton.tumbleRpm,
  w: 1.2,
  tempC: PROGRAMS.cotton.targetC,
}

export const tour: TourStep[] = [
  {
    id: 'tub-in-tub',
    titleKey: k(`${s(1)}.title`),
    view: 'overview',
    state: { ...base, running: false },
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
    id: 'fill',
    titleKey: k(`${s(2)}.title`),
    view: 'top',
    state: { ...base, phase: 'fill', level: TOUR.fillLevel, tempC: 16, w: 0.3 },
    focus: ['inlet-valve', 'detergent-drawer', 'pressure-switch'],
    kidKey: k(`${s(2)}.kid`),
    dadKey: k(`${s(2)}.dad`),
    actions: [{ at: 6, say: 'dad', key: k(`${s(2)}.dad2`) }],
    detailKey: k(`${s(2)}.detail`),
  },
  {
    id: 'heater',
    titleKey: k(`${s(3)}.title`),
    view: 'bottom',
    state: { ...washing, tempC: TOUR.tubC, rpm: 0 },
    focus: ['heater'],
    timeScale: 1.5,
    kidKey: k(`${s(3)}.kid`),
    dadKey: k(`${s(3)}.dad`),
    actions: [{ at: 6, say: 'dad', key: k(`${s(3)}.dad2`) }],
    detailKey: k(`${s(3)}.detail`),
  },
  {
    id: 'tumble',
    titleKey: k(`${s(4)}.title`),
    view: 'drum',
    state: washing,
    focus: ['lifters', 'clothes'],
    timeScale: 0.3,
    kidKey: k(`${s(4)}.kid`),
    dadKey: k(`${s(4)}.dad`),
    actions: [{ at: 7, say: 'dad', key: k(`${s(4)}.dad2`) }],
    detailKey: k(`${s(4)}.detail`),
  },
  {
    id: 'drive',
    titleKey: k(`${s(5)}.title`),
    view: 'drive',
    state: washing,
    focus: ['drive-motor', 'motor-pulley', 'drum-pulley', 'drive-belt'],
    timeScale: 0.3,
    kidKey: k(`${s(5)}.kid`),
    dadKey: k(`${s(5)}.dad`),
    actions: [{ at: 7, say: 'dad', key: k(`${s(5)}.dad2`) }],
    detailKey: k(`${s(5)}.detail`),
  },
  {
    id: 'drain',
    titleKey: k(`${s(6)}.title`),
    view: 'bottom',
    state: { ...washing, phase: 'drain', rpm: 0 },
    focus: ['drain-pump', 'drain-hose'],
    kidKey: k(`${s(6)}.kid`),
    dadKey: k(`${s(6)}.dad`),
    actions: [{ at: 6, say: 'dad', key: k(`${s(6)}.dad2`) }],
    detailKey: k(`${s(6)}.detail`),
  },
  {
    id: 'spin',
    titleKey: k(`${s(7)}.title`),
    view: 'drum',
    state: { ...washing, phase: 'spin', level: 0, rpm: TOUR.spinRpm, tempC: 30 },
    focus: ['clothes', 'drum'],
    kidKey: k(`${s(7)}.kid`),
    dadKey: k(`${s(7)}.dad`),
    actions: [{ at: 6, say: 'dad', key: k(`${s(7)}.dad2`) }],
    detailKey: k(`${s(7)}.detail`),
  },
  {
    id: 'wobble',
    titleKey: k(`${s(8)}.title`),
    view: 'overview',
    state: {
      ...washing,
      phase: 'spin',
      level: 0,
      rpm: TOUR.wobbleStartRpm,
      unbalanced: true,
      tempC: 30,
    },
    focus: ['springs', 'dampers'],
    timeScale: 0.12,
    dadKey: k(`${s(8)}.dad`),
    actions: [
      { at: 3, view: 'top' },
      { at: 6, say: 'dad', key: k(`${s(8)}.dad2`) },
    ],
    detailKey: k(`${s(8)}.detail`),
  },
]
