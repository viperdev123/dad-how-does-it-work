// The guided tour is data (docs/mechanisms/turbofan-engine.md §6). Texts live in i18n/*.json under `tour`.
import type { TourStep } from '@/stage/tour/types'
import { NS } from './parts'

const k = (key: string) => `${NS}.tour.${key}`
const s = (n: number) => `s${n}`

/** Every step sets the throttle and both switches itself, so #tour-N works from any state. */
export const tour: TourStep[] = [
  {
    id: 'big-idea',
    titleKey: k(`${s(1)}.title`),
    view: 'overview',
    state: { throttle: 35, highlightBypass: false, showAirflow: true },
    caseMode: 'cut',
    kidKey: k(`${s(1)}.kid`),
    dadKey: k(`${s(1)}.dad`),
    actions: [{ at: 5, say: 'dad', key: k(`${s(1)}.dad2`) }],
    detailKey: k(`${s(1)}.detail`),
  },
  {
    id: 'suck',
    titleKey: k(`${s(2)}.title`),
    view: 'fan',
    state: { throttle: 35, highlightBypass: false, showAirflow: true },
    focus: ['fan-blades', 'spinner'],
    kidKey: k(`${s(2)}.kid`),
    dadKey: k(`${s(2)}.dad`),
    actions: [{ at: 5, say: 'dad', key: k(`${s(2)}.dad2`) }],
    detailKey: k(`${s(2)}.detail`),
  },
  {
    id: 'squeeze',
    titleKey: k(`${s(3)}.title`),
    view: 'compressor',
    state: { throttle: 55, highlightBypass: false, showAirflow: true },
    focus: ['lp-compressor-rotor', 'hp-compressor-rotor'],
    kidKey: k(`${s(3)}.kid`),
    dadKey: k(`${s(3)}.dad`),
    actions: [
      { at: 2, set: { throttle: 90 } },
      { at: 6, say: 'dad', key: k(`${s(3)}.dad2`) },
    ],
    detailKey: k(`${s(3)}.detail`),
  },
  {
    id: 'bang',
    titleKey: k(`${s(4)}.title`),
    view: 'combustor',
    state: { throttle: 70, highlightBypass: false, showAirflow: true },
    focus: ['fuel-nozzles', 'combustor-liner'],
    kidKey: k(`${s(4)}.kid`),
    dadKey: k(`${s(4)}.dad`),
    actions: [
      { at: 2, set: { throttle: 100 } },
      { at: 6, say: 'dad', key: k(`${s(4)}.dad2`) },
    ],
    detailKey: k(`${s(4)}.detail`),
  },
  {
    id: 'blow',
    titleKey: k(`${s(5)}.title`),
    view: 'turbine',
    state: { throttle: 100, highlightBypass: false, showAirflow: true },
    focus: ['hp-turbine', 'lp-turbine-rotor', 'hp-shaft', 'lp-shaft'],
    kidKey: k(`${s(5)}.kid`),
    dadKey: k(`${s(5)}.dad`),
    actions: [
      { at: 3, view: 'exhaust' },
      { at: 6, say: 'dad', key: k(`${s(5)}.dad2`) },
    ],
    detailKey: k(`${s(5)}.detail`),
  },
  {
    id: 'bypass',
    titleKey: k(`${s(6)}.title`),
    view: 'bypass',
    state: { throttle: 100, highlightBypass: true, showAirflow: true },
    focus: ['bypass-vanes', 'fan-blades'],
    kidKey: k(`${s(6)}.kid`),
    dadKey: k(`${s(6)}.dad`),
    actions: [{ at: 5, say: 'dad', key: k(`${s(6)}.dad2`) }],
    detailKey: k(`${s(6)}.detail`),
  },
  {
    id: 'try-it',
    titleKey: k(`${s(7)}.title`),
    view: 'overview',
    state: { throttle: 20, highlightBypass: false, showAirflow: true },
    dadKey: k(`${s(7)}.dad`),
    detailKey: k(`${s(7)}.detail`),
  },
]
