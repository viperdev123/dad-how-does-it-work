// The guided tour is data (docs/mechanisms/rice-cooker.md §6). Texts live in i18n/*.json under `tour`.
import type { TourStep } from '@/stage/tour/types'
import { NS } from './parts'
import { MODEL, TOUR } from './spec'

const k = (key: string) => `${NS}.tour.${key}`
const s = (n: number) => `s${n}`

/** The state every step sets by itself (so #tour-N works from cold). */
const base = {
  waterG: MODEL.waterDefault,
  riceG: MODEL.riceDefault,
  cook: true,
  lidOpen: false,
  tempC: 25,
  absorb: 0,
  gel: 0,
  warm: false,
}

export const tour: TourStep[] = [
  {
    id: 'what-it-is',
    titleKey: k(`${s(1)}.title`),
    view: 'overview',
    state: { ...base, cook: false },
    caseMode: 'cut',
    kidKey: k(`${s(1)}.kid`),
    dadKey: k(`${s(1)}.dad`),
    actions: [
      { at: 5, set: { cook: true } },
      { at: 6, say: 'dad', key: k(`${s(1)}.dad2`) },
    ],
    detailKey: k(`${s(1)}.detail`),
  },
  {
    id: 'plate',
    titleKey: k(`${s(2)}.title`),
    view: 'inside',
    state: { ...base, tempC: TOUR.warmupC },
    focus: ['heating-plate', 'heater-element'],
    kidKey: k(`${s(2)}.kid`),
    dadKey: k(`${s(2)}.dad`),
    actions: [{ at: 5, say: 'dad', key: k(`${s(2)}.dad2`) }],
    detailKey: k(`${s(2)}.detail`),
  },
  {
    id: 'rice-water',
    titleKey: k(`${s(3)}.title`),
    view: 'pot',
    state: { ...base, tempC: TOUR.midC, absorb: 0.25 },
    focus: ['rice', 'water'],
    kidKey: k(`${s(3)}.kid`),
    dadKey: k(`${s(3)}.dad`),
    actions: [{ at: 6, say: 'dad', key: k(`${s(3)}.dad2`) }],
    detailKey: k(`${s(3)}.detail`),
  },
  {
    id: 'boiling',
    titleKey: k(`${s(4)}.title`),
    view: 'pot',
    state: { ...base, tempC: TOUR.nearBoilC, absorb: 0.6, gel: 0.3 },
    focus: ['water', 'steam', 'steam-vent'],
    kidKey: k(`${s(4)}.kid`),
    dadKey: k(`${s(4)}.dad`),
    actions: [{ at: 6, say: 'dad', key: k(`${s(4)}.dad2`) }],
    detailKey: k(`${s(4)}.detail`),
  },
  {
    id: 'keep-warm',
    titleKey: k(`${s(5)}.title`),
    view: 'inside',
    state: { ...base, cook: false, tempC: TOUR.warmC, absorb: 1, freeG: 0, gel: 0.95, warm: true },
    focus: ['warm-thermostat', 'warm-lamp'],
    kidKey: k(`${s(5)}.kid`),
    dadKey: k(`${s(5)}.dad`),
    actions: [{ at: 6, say: 'dad', key: k(`${s(5)}.dad2`) }],
    detailKey: k(`${s(5)}.detail`),
  },
  {
    id: 'sensor',
    titleKey: k(`${s(6)}.title`),
    view: 'sensor',
    state: { ...base, tempC: TOUR.hotC, absorb: 0.8, gel: 0.5 },
    focus: ['thermal-sensor', 'sensor-spring'],
    kidKey: k(`${s(6)}.kid`),
    dadKey: k(`${s(6)}.dad`),
    actions: [{ at: 6, say: 'dad', key: k(`${s(6)}.dad2`) }],
    detailKey: k(`${s(6)}.detail`),
  },
  {
    id: 'magnet',
    titleKey: k(`${s(7)}.title`),
    view: 'sensor',
    state: { ...base, tempC: TOUR.boilC, absorb: 0.9, freeG: 60, gel: 0.6 },
    focus: ['magnet', 'ferrite-disc', 'release-spring', 'cook-lever'],
    kidKey: k(`${s(7)}.kid`),
    dadKey: k(`${s(7)}.dad`),
    actions: [{ at: 6, say: 'dad', key: k(`${s(7)}.dad2`) }],
    detailKey: k(`${s(7)}.detail`),
  },
  {
    id: 'click',
    titleKey: k(`${s(8)}.title`),
    view: 'sensor',
    state: { ...base, cook: false, tempC: TOUR.dryC, absorb: 1, freeG: 0, gel: 0.85 },
    focus: ['ferrite-disc', 'magnet', 'cook-lever'],
    timeScale: TOUR.clickSpeed,
    kidKey: k(`${s(8)}.kid`),
    dadKey: k(`${s(8)}.dad`),
    actions: [
      { at: 5, set: { cook: true } },
      { at: 5.5, say: 'dad', key: k(`${s(8)}.dad2`) },
    ],
    waitFor: { key: 'tripped', equals: true, hintKey: k(`${s(8)}.wait`) },
    detailKey: k(`${s(8)}.detail`),
  },
]
