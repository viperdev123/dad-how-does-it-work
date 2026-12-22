// The guided tour is data (docs/mechanisms/lock-cylinder.md §6). Texts live in i18n/*.json under `tour`.
import type { TourAction, TourStep } from '@/stage/tour/types'
import { BIND_ORDER, pickPercent } from './model'
import { NS } from './parts'
import { TOUR } from './spec'

const k = (key: string) => `${NS}.tour.${key}`
const s = (n: number) => `s${n}`

/** The state every step sets by itself (so #tour-N works from cold). */
const base = {
  mode: 'key',
  keyId: 'correct',
  insert: 0,
  turn: 0,
  openCmd: false,
  pickPin: 1,
  pickLift: 0,
}

/** Pick the pins in the order they bind: lift each to its set height, then let go. */
const pickActions = (): TourAction[] => {
  const out: TourAction[] = [{ at: TOUR.tensionAt, set: { turn: TOUR.tension } }]
  BIND_ORDER.forEach((pin, n) => {
    const t = TOUR.pickStart + n * TOUR.pickEvery
    out.push({ at: t, set: { pickPin: pin + 1, pickLift: Math.round(pickPercent(pin)) } })
    out.push({ at: t + TOUR.pickHold, set: { pickLift: 0 } })
  })
  out.push({ at: TOUR.pickStart + BIND_ORDER.length * TOUR.pickEvery, set: { turn: 90 } })
  return out
}

export const tour: TourStep[] = [
  {
    id: 'what-it-is',
    titleKey: k(`${s(1)}.title`),
    view: 'overview',
    state: { ...base },
    caseMode: 'cut',
    kidKey: k(`${s(1)}.kid`),
    dadKey: k(`${s(1)}.dad`),
    actions: [{ at: 5, say: 'dad', key: k(`${s(1)}.dad2`) }],
    detailKey: k(`${s(1)}.detail`),
  },
  {
    id: 'no-key',
    titleKey: k(`${s(2)}.title`),
    view: 'pins',
    state: { ...base },
    focus: ['driver-pins', 'pin-springs'],
    kidKey: k(`${s(2)}.kid`),
    dadKey: k(`${s(2)}.dad`),
    actions: [
      { at: 3, set: { turn: 40 } },
      { at: 4, say: 'dad', key: k(`${s(2)}.dad2`) },
    ],
    detailKey: k(`${s(2)}.detail`),
  },
  {
    id: 'key-lifts',
    titleKey: k(`${s(3)}.title`),
    view: 'pins',
    state: { ...base },
    focus: ['key', 'key-pins'],
    kidKey: k(`${s(3)}.kid`),
    dadKey: k(`${s(3)}.dad`),
    actions: [
      { at: 1, set: { insert: 100 } },
      { at: 5, say: 'dad', key: k(`${s(3)}.dad2`) },
    ],
    detailKey: k(`${s(3)}.detail`),
  },
  {
    id: 'shear-line',
    titleKey: k(`${s(4)}.title`),
    view: 'pins',
    state: { ...base, insert: 100 },
    focus: ['plug', 'lock-housing'],
    kidKey: k(`${s(4)}.kid`),
    dadKey: k(`${s(4)}.dad`),
    actions: [
      { at: 4, set: { turn: 25 } },
      { at: 5, say: 'dad', key: k(`${s(4)}.dad2`) },
    ],
    detailKey: k(`${s(4)}.detail`),
  },
  {
    id: 'bolt',
    titleKey: k(`${s(5)}.title`),
    view: 'latch',
    state: { ...base, insert: 100 },
    focus: ['cam', 'latch-bolt'],
    kidKey: k(`${s(5)}.kid`),
    dadKey: k(`${s(5)}.dad`),
    actions: [
      { at: 1, set: { turn: 90 } },
      { at: 4, say: 'dad', key: k(`${s(5)}.dad2`) },
    ],
    detailKey: k(`${s(5)}.detail`),
  },
  {
    id: 'wrong-key',
    titleKey: k(`${s(6)}.title`),
    view: 'pins',
    state: { ...base, keyId: 'wrong', insert: 100 },
    focus: ['key-pins', 'driver-pins'],
    kidKey: k(`${s(6)}.kid`),
    dadKey: k(`${s(6)}.dad`),
    actions: [
      { at: 2, set: { turn: 60 } },
      { at: 3, say: 'dad', key: k(`${s(6)}.dad2`) },
    ],
    detailKey: k(`${s(6)}.detail`),
  },
  {
    id: 'worn-key',
    titleKey: k(`${s(7)}.title`),
    view: 'pins',
    state: { ...base, keyId: 'worn', insert: 100 },
    focus: ['key', 'key-pins'],
    kidKey: k(`${s(7)}.kid`),
    dadKey: k(`${s(7)}.dad`),
    actions: [
      { at: 2, set: { turn: 60 } },
      { at: 3, say: 'dad', key: k(`${s(7)}.dad2`) },
    ],
    detailKey: k(`${s(7)}.detail`),
  },
  {
    id: 'picking',
    titleKey: k(`${s(8)}.title`),
    view: 'pins',
    state: { ...base, mode: 'pick' },
    focus: ['tension-wrench', 'pick'],
    kidKey: k(`${s(8)}.kid`),
    dadKey: k(`${s(8)}.dad`),
    actions: [{ at: 1.5, say: 'dad', key: k(`${s(8)}.dad2`) }, ...pickActions()],
    detailKey: k(`${s(8)}.detail`),
  },
]
