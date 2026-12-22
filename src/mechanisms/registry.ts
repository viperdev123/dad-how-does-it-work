import discBrake from './car/disc-brake'
import manualGearbox from './car/manual-gearbox'
import airConditioner from './home/air-conditioner'
import airFryer from './home/air-fryer'
import electricFan from './home/electric-fan'
import type { CategoryDef, CategoryId, MechanismModule } from './types'

export const categories: CategoryDef[] = [
  { id: 'car', order: 1 },
  { id: 'home', order: 2 },
]

const soon = (id: string, category: CategoryId, order: number): MechanismModule => ({
  id,
  category,
  status: 'soon',
  order,
  i18n: async () => ({ th: {}, en: {} }),
})

// The only file touched when adding a mechanism (plus its own folder).
export const mechanisms: MechanismModule[] = [
  manualGearbox,
  discBrake,
  soon('four-stroke-engine', 'car', 3),
  airConditioner,
  electricFan,
  airFryer,
]

export const isCategory = (v: string): v is CategoryId => categories.some((c) => c.id === v)
export const byCategory = (c: CategoryId) =>
  mechanisms.filter((m) => m.category === c).sort((a, b) => a.order - b.order)
export const findMechanism = (c: string, id: string) =>
  mechanisms.find((m) => m.category === c && m.id === id)
