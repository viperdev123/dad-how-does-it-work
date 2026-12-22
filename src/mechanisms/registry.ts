import turbofanEngine from './aircraft/turbofan-engine'
import discBrake from './car/disc-brake'
import fourStrokeEngine from './car/four-stroke-engine'
import manualGearbox from './car/manual-gearbox'
import scooterCvt from './car/scooter-cvt'
import shockAbsorber from './car/shock-absorber'
import airConditioner from './home/air-conditioner'
import airFryer from './home/air-fryer'
import washingMachine from './home/washing-machine'
import electricFan from './home/electric-fan'
import hairDryer from './home/hair-dryer'
import ledDimmer from './home/led-dimmer'
import lockCylinder from './home/lock-cylinder'
import riceCooker from './home/rice-cooker'
import vacuumCleaner from './home/vacuum-cleaner'
import waterDispenser from './home/water-dispenser'
import ballpointPen from './tools/ballpoint-pen'
import bloodPressureMonitor from './tools/blood-pressure-monitor'
import mechanicalWatch from './tools/mechanical-watch'
import waterHeater from './home/water-heater'
import type { CategoryDef, CategoryId, MechanismModule } from './types'

export const categories: CategoryDef[] = [
  { id: 'car', order: 1 },
  { id: 'home', order: 2 },
  { id: 'aircraft', order: 3 },
  { id: 'tools', order: 4 },
]

// The only file touched when adding a mechanism (plus its own folder).
export const mechanisms: MechanismModule[] = [
  manualGearbox,
  discBrake,
  fourStrokeEngine,
  shockAbsorber,
  airConditioner,
  electricFan,
  airFryer,
  washingMachine,
  lockCylinder,
  turbofanEngine,
  mechanicalWatch,
  riceCooker,
  waterHeater,
  hairDryer,
  vacuumCleaner,
  ledDimmer,
  waterDispenser,
  ballpointPen,
  bloodPressureMonitor,
  scooterCvt,
]

export const isCategory = (v: string): v is CategoryId => categories.some((c) => c.id === v)
export const byCategory = (c: CategoryId) =>
  mechanisms.filter((m) => m.category === c).sort((a, b) => a.order - b.order)
export const findMechanism = (c: string, id: string) =>
  mechanisms.find((m) => m.category === c && m.id === id)
