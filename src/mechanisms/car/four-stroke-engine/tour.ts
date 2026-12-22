// The guided tour is data (docs/mechanisms/four-stroke-engine.md §6). Texts live in i18n/*.json under `tour`.
import type { TourStep } from '@/stage/tour/types'
import { NS } from './parts'
import { STROKE_DEG, TIMING, TOUR } from './spec'

const k = (key: string) => `${NS}.tour.${key}`
const s = (n: number) => `s${n}`

/** One stroke played slowly, then the crank holds at its end. */
const stroke = (angle: number, turn = STROKE_DEG) => ({
  rpm: TOUR.rpm,
  throttle: TOUR.throttle,
  ignition: true,
  mode: 'step',
  angle,
  stepLeft: turn,
})
const running = (rpm: number, throttle: number, angle = 0) => ({
  rpm,
  throttle,
  ignition: true,
  mode: 'run',
  angle,
})

/** Every step sets rpm, throttle, spark, mode and crank angle itself, so #tour-N works from cold. */
export const tour: TourStep[] = [
  {
    id: 'what-it-does',
    titleKey: k(`${s(1)}.title`),
    view: 'overview',
    state: running(TOUR.rpmFast, 60, 20),
    caseMode: 'cut',
    kidKey: k(`${s(1)}.kid`),
    dadKey: k(`${s(1)}.dad`),
    actions: [{ at: 6, say: 'dad', key: k(`${s(1)}.dad2`) }],
    detailKey: k(`${s(1)}.detail`),
  },
  {
    id: 'intake',
    titleKey: k(`${s(2)}.title`),
    view: 'cylinder',
    state: stroke(0),
    focus: ['intake-valve', 'piston'],
    kidKey: k(`${s(2)}.kid`),
    dadKey: k(`${s(2)}.dad`),
    actions: [{ at: 4, say: 'dad', key: k(`${s(2)}.dad2`) }],
    detailKey: k(`${s(2)}.detail`),
  },
  {
    id: 'compression',
    titleKey: k(`${s(3)}.title`),
    view: 'cylinder',
    state: stroke(STROKE_DEG),
    focus: ['piston', 'cylinder-head'],
    kidKey: k(`${s(3)}.kid`),
    dadKey: k(`${s(3)}.dad`),
    actions: [{ at: 4, say: 'dad', key: k(`${s(3)}.dad2`) }],
    detailKey: k(`${s(3)}.detail`),
  },
  {
    id: 'power',
    titleKey: k(`${s(4)}.title`),
    view: 'cylinder',
    // starts just before the spark so the firing can be seen, and ends at the bottom of the stroke
    state: stroke(TIMING.spark - TOUR.sparkLead, 3 * STROKE_DEG - (TIMING.spark - TOUR.sparkLead)),
    focus: ['spark-plug', 'piston'],
    kidKey: k(`${s(4)}.kid`),
    dadKey: k(`${s(4)}.dad`),
    actions: [{ at: 4, say: 'dad', key: k(`${s(4)}.dad2`) }],
    detailKey: k(`${s(4)}.detail`),
  },
  {
    id: 'exhaust',
    titleKey: k(`${s(5)}.title`),
    view: 'cylinder',
    state: stroke(3 * STROKE_DEG),
    focus: ['exhaust-valve', 'piston'],
    kidKey: k(`${s(5)}.kid`),
    dadKey: k(`${s(5)}.dad`),
    actions: [{ at: 4, say: 'dad', key: k(`${s(5)}.dad2`) }],
    detailKey: k(`${s(5)}.detail`),
  },
  {
    id: 'valves',
    titleKey: k(`${s(6)}.title`),
    view: 'valvetrain',
    state: running(TOUR.rpm, TOUR.throttle, 640),
    focus: ['intake-camshaft', 'exhaust-camshaft', 'intake-valve', 'exhaust-valve'],
    kidKey: k(`${s(6)}.kid`),
    dadKey: k(`${s(6)}.dad`),
    actions: [{ at: 7, say: 'dad', key: k(`${s(6)}.dad2`) }],
    detailKey: k(`${s(6)}.detail`),
  },
  {
    id: 'timing',
    titleKey: k(`${s(7)}.title`),
    view: 'timing',
    state: running(TOUR.rpm, TOUR.throttle, 0),
    focus: ['timing-belt', 'crank-sprocket', 'intake-camshaft', 'exhaust-camshaft'],
    kidKey: k(`${s(7)}.kid`),
    dadKey: k(`${s(7)}.dad`),
    actions: [{ at: 8, say: 'dad', key: k(`${s(7)}.dad2`) }],
    detailKey: k(`${s(7)}.detail`),
  },
  {
    id: 'crank-flywheel',
    titleKey: k(`${s(8)}.title`),
    view: 'side',
    state: running(TOUR.rpm, TOUR.throttle, 0),
    focus: ['connecting-rod', 'crankshaft', 'flywheel'],
    kidKey: k(`${s(8)}.kid`),
    dadKey: k(`${s(8)}.dad`),
    actions: [{ at: 8, say: 'dad', key: k(`${s(8)}.dad2`) }],
    detailKey: k(`${s(8)}.detail`),
  },
  {
    id: 'throttle',
    titleKey: k(`${s(9)}.title`),
    view: 'overview',
    state: running(TOUR.rpmFast, TOUR.throttleLow, 20),
    focus: ['throttle-body'],
    kidKey: k(`${s(9)}.kid`),
    dadKey: k(`${s(9)}.dad`),
    actions: [
      { at: 7, set: { throttle: 100 } },
      { at: 7.2, say: 'dad', key: k(`${s(9)}.dad2`) },
    ],
    detailKey: k(`${s(9)}.detail`),
  },
  {
    id: 'try-it',
    titleKey: k(`${s(10)}.title`),
    view: 'overview',
    state: running(TOUR.rpmFast, 60, 20),
    dadKey: k(`${s(10)}.dad`),
    detailKey: k(`${s(10)}.detail`),
  },
]
