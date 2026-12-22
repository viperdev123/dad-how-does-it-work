// The guided tour is data (docs/mechanisms/air-conditioner.md §6). Texts live in i18n/*.json under `tour`.
import type { TourStep } from '@/stage/tour/types'
import { NS } from './parts'

const k = (key: string) => `${NS}.tour.${key}`
const s = (n: number) => `s${n}`

/** Every step sets power, set point, outdoor temperature, fan, room temperature and the compressor itself, so #tour-N works from cold. */
export const tour: TourStep[] = [
  {
    id: 'moving-heat',
    titleKey: k(`${s(1)}.title`),
    view: 'overview',
    state: { power: true, setTemp: 18, outTemp: 35, fan: '2', roomTemp: 30, compOn: true },
    timeScale: 0.3,
    caseMode: 'cut',
    kidKey: k(`${s(1)}.kid`),
    dadKey: k(`${s(1)}.dad`),
    actions: [{ at: 5, say: 'dad', key: k(`${s(1)}.dad2`) }],
    detailKey: k(`${s(1)}.detail`),
  },
  {
    id: 'evaporator',
    titleKey: k(`${s(2)}.title`),
    view: 'indoor',
    state: { power: true, setTemp: 18, outTemp: 35, fan: '2', roomTemp: 30, compOn: true },
    timeScale: 0.3,
    focus: ['evaporator-coil', 'blower-fan'],
    kidKey: k(`${s(2)}.kid`),
    dadKey: k(`${s(2)}.dad`),
    actions: [{ at: 6, say: 'dad', key: k(`${s(2)}.dad2`) }],
    detailKey: k(`${s(2)}.detail`),
  },
  {
    id: 'compressor',
    titleKey: k(`${s(3)}.title`),
    view: 'compressor',
    state: { power: true, setTemp: 18, outTemp: 35, fan: '2', roomTemp: 30, compOn: true },
    timeScale: 0.3,
    focus: ['compressor', 'compressor-motor'],
    kidKey: k(`${s(3)}.kid`),
    dadKey: k(`${s(3)}.dad`),
    actions: [{ at: 6, say: 'dad', key: k(`${s(3)}.dad2`) }],
    detailKey: k(`${s(3)}.detail`),
  },
  {
    id: 'condenser',
    titleKey: k(`${s(4)}.title`),
    view: 'outdoor',
    state: { power: true, setTemp: 18, outTemp: 35, fan: '2', roomTemp: 30, compOn: true },
    timeScale: 0.3,
    focus: ['condenser-coil', 'condenser-fan'],
    kidKey: k(`${s(4)}.kid`),
    dadKey: k(`${s(4)}.dad`),
    actions: [{ at: 6, say: 'dad', key: k(`${s(4)}.dad2`) }],
    detailKey: k(`${s(4)}.detail`),
  },
  {
    id: 'expansion',
    titleKey: k(`${s(5)}.title`),
    view: 'valve',
    state: { power: true, setTemp: 18, outTemp: 35, fan: '2', roomTemp: 30, compOn: true },
    timeScale: 0.3,
    focus: ['expansion-valve', 'liquid-line'],
    kidKey: k(`${s(5)}.kid`),
    dadKey: k(`${s(5)}.dad`),
    actions: [{ at: 6, say: 'dad', key: k(`${s(5)}.dad2`) }],
    detailKey: k(`${s(5)}.detail`),
  },
  {
    id: 'thermostat',
    titleKey: k(`${s(6)}.title`),
    view: 'overview',
    state: { power: true, setTemp: 24, outTemp: 35, fan: '2', roomTemp: 25.2, compOn: true },
    dadKey: k(`${s(6)}.dad`),
    actions: [{ at: 8, say: 'dad', key: k(`${s(6)}.dad2`) }],
    timeScale: 1,
    detailKey: k(`${s(6)}.detail`),
  },
]
