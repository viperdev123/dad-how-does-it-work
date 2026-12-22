// The guided tour is data (docs/mechanisms/blood-pressure-monitor.md §6). Texts live in i18n/*.json under `tour`.
import type { TourStep } from '@/stage/tour/types'
import { mapOf } from './model'
import { NS } from './parts'
import { DEVICE, TOUR } from './spec'

const k = (key: string) => `${NS}.tour.${key}`
const s = (n: number) => `s${n}`

const MAP = mapOf(TOUR.sbp, TOUR.dbp)

/** The patient every step sets by itself (so #tour-N works from cold). */
const patient = { sbp: TOUR.sbp, dbp: TOUR.dbp, hr: TOUR.hr, tight: 100 }

export const tour: TourStep[] = [
  {
    id: 'inflate',
    titleKey: k(`${s(1)}.title`),
    view: 'overview',
    state: { ...patient, running: false },
    caseMode: 'cut',
    focus: ['air-pump', 'cuff-bladder'],
    kidKey: k(`${s(1)}.kid`),
    dadKey: k(`${s(1)}.dad`),
    actions: [
      { at: 1, set: { running: true } },
      { at: 6, say: 'dad', key: k(`${s(1)}.dad2`) },
    ],
    detailKey: k(`${s(1)}.detail`),
  },
  {
    id: 'squeezed',
    titleKey: k(`${s(2)}.title`),
    view: 'artery',
    state: { ...patient, cuffP: TOUR.sbp + DEVICE.targetMargin },
    focus: ['brachial-artery', 'blood'],
    kidKey: k(`${s(2)}.kid`),
    dadKey: k(`${s(2)}.dad`),
    actions: [{ at: 4, say: 'dad', key: k(`${s(2)}.dad2`) }],
    detailKey: k(`${s(2)}.detail`),
  },
  {
    id: 'bleed',
    titleKey: k(`${s(3)}.title`),
    view: 'inside',
    state: { ...patient, cuffP: TOUR.sbp + 20 },
    focus: ['release-valve', 'pressure-sensor'],
    kidKey: k(`${s(3)}.kid`),
    dadKey: k(`${s(3)}.dad`),
    actions: [{ at: 5, say: 'dad', key: k(`${s(3)}.dad2`) }],
    detailKey: k(`${s(3)}.detail`),
  },
  {
    id: 'systolic',
    titleKey: k(`${s(4)}.title`),
    view: 'overview',
    state: { ...patient, cuffP: TOUR.sbp + 9 },
    focus: ['brachial-artery', 'envelope-bars', 'threshold-lines'],
    kidKey: k(`${s(4)}.kid`),
    dadKey: k(`${s(4)}.dad`),
    actions: [
      { at: 3, view: 'artery' },
      { at: 7, say: 'dad', key: k(`${s(4)}.dad2`) },
    ],
    detailKey: k(`${s(4)}.detail`),
  },
  {
    id: 'map',
    titleKey: k(`${s(5)}.title`),
    view: 'graph',
    state: { ...patient, cuffP: MAP + 9 },
    focus: ['envelope-bars', 'envelope-ribbon'],
    kidKey: k(`${s(5)}.kid`),
    dadKey: k(`${s(5)}.dad`),
    actions: [{ at: 5, say: 'dad', key: k(`${s(5)}.dad2`) }],
    detailKey: k(`${s(5)}.detail`),
  },
  {
    id: 'diastolic',
    titleKey: k(`${s(6)}.title`),
    view: 'graph',
    state: { ...patient, cuffP: TOUR.dbp + 14 },
    focus: ['envelope-bars', 'threshold-lines', 'result-markers'],
    dadKey: k(`${s(6)}.dad`),
    actions: [
      { at: 6, say: 'dad', key: k(`${s(6)}.dad2`) },
      { at: 11, view: 'screen' },
      { at: 11, focus: ['display', 'display-digits'] },
    ],
    detailKey: k(`${s(6)}.detail`),
  },
]
