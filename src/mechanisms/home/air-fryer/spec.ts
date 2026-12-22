// Single source of truth for the air fryer (docs/mechanisms/air-fryer.md). Pure data: no three.js.
// Scene units: 1 unit = 100 mm. The fryer faces +X (the basket pulls out toward +X), Y is up, and the
// cutaway plane is z = 0, so the camera on the +Z side looks into the section.

export const UNIT_MM = 100

/** Physics of one air fryer (SI units). */
export const PHYS = {
  elementW: 1500,
  ambientC: 25,
  /** effective heat capacity of the air, the walls and the basket that warm up with it, J/K */
  airHeatCap: 1200,
  /** heat leaking through the walls, W/K */
  lossBase: 5,
  /** extra leak when the basket is pulled out (the chamber is open), W/K at basketPos = 1 */
  lossOpen: 25,
  /** thermostat switches the element on below set − hyst and off above set + hyst, K */
  hyst: 5,
  /** surface layer of the food (the part that dries and browns), J/K */
  surfaceCap: 120,
  /** the rest of the food, J/K */
  coreCap: 900,
  /** conduction between the surface layer and the core, W/K */
  condK: 1.2,
  /** area of the food touched by the air, m² */
  foodArea: 0.06,
  /** convection coefficient, W/(m²·K): hNatural + (hForced − hNatural) · fan^0.8 */
  hNatural: 8,
  hForced: 70,
  /** free water on the food surface, kg */
  moisture0: 0.015,
  /** latent heat of vaporisation, J/kg */
  latent: 2.26e6,
  boilC: 100,
  /** browning (Maillard) starts here, full rate at brownFullC */
  brownStartC: 150,
  brownFullC: 200,
  /** browning time constant at full rate, s */
  brownTau: 40,
  /** the coil is this much hotter than the air while the element is on and the fan is still */
  coilRiseK: 520,
  /** the moving air takes this share of that excess away at full fan */
  coilFanCooling: 0.3,
  coilRate: 0.15,
  /** fan speed follows its target at this rate, 1/s */
  fanRate: 0.4,
  /** the basket slides at this rate, 1/s */
  basketRate: 0.4,
} as const

export const MODEL = {
  /** model seconds per sub-step at most */
  maxStep: 0.1,
  /** model time = scaled dt × timeBase, so the default 0.5× animation speed runs 15× faster than real */
  timeBase: 30,
  animDefault: 0.5,
  tempMin: 80,
  tempMax: 200,
  tempDefault: 180,
  tempKeyStep: 10,
  timerMin: 1,
  timerMax: 30,
  timerDefault: 15,
  /** the safety switch is closed only while the basket is this close to home (0..1) */
  switchClosedBelow: 0.05,
  /** on-screen fan spin at full speed, rad per model second (kept low so it does not strobe) */
  fanSpin: 2.2,
  /** the "done" bell fades in model seconds */
  dingDecay: 1 / 30,
  /** the coil starts to glow here, full glow at glowFullC */
  glowStartC: 300,
  glowFullC: 650,
  /** doneness: weight of dryness vs browning */
  dryWeight: 0.5,
  doneAt: 0.9,
  /** below this surface temperature the water is not boiling off yet */
  coolAirC: 60,
} as const

/** Doneness at the start of tour steps that skip ahead. */
export const TOUR = {
  setC: 180,
  timerMin: 15,
  hotAirC: 178,
} as const

// ---- the 3D scene ----

export const SEG = { round: 40, small: 10, tube: 8 }

/** The housing: a rectangular shell with a bay for the basket at the bottom and the machinery on top. */
export const HOUSE = {
  /** half sizes of the outer shell */
  outerX: 2.1,
  outerZ: 1.9,
  wall: 0.1,
  floor: 0.12,
  /** the bay for the basket is below this; the head with the fan and the coil is above */
  bayTop: 2.0,
  /** top plate: [bottom, top] */
  topPlate: [4.5, 4.6] as [number, number],
  /** soft shape: corner radius seen from the side (bottom, top), rounding of the edges, cavity margin */
  round: { bottom: 0.45, top: 1.0 },
  bevel: 0.3,
  cavityMarginZ: 0.15,
} as const

export const BASKET = {
  /** half sizes of the basket body */
  halfX: 1.5,
  halfZ: 1.55,
  floorY: 0.4,
  floorThick: 0.04,
  wallThick: 0.06,
  wallTop: 1.9,
  feet: { half: 0.06, x: 1.35, z: 1.35 },
  /** perforated floor: holes in a grid */
  holes: { r: 0.06, step: 0.3, count: 9 },
  /** corner radius of the tray seen from above */
  round: 0.18,
  arm: { z: 1.4, w: 0.12, y: [0.3, 0.42] as [number, number] },
  /** front panel, flush with the housing front when the basket is home */
  panel: { x: [2.0, 2.1] as [number, number], y: [0.12, 2.0] as [number, number], halfZ: 1.8 },
  handle: {
    stub: {
      x: [2.1, 2.4] as [number, number],
      y: [1.02, 1.13] as [number, number],
      z: 0.7,
      w: 0.1,
    },
    bar: { x: [2.4, 2.55] as [number, number], y: [0.95, 1.2] as [number, number], halfZ: 0.8 },
  },
  /** how far it slides along +X when pulled out */
  travel: 4.0,
} as const

export const FOOD = {
  count: 48,
  seed: 7,
  /** a chip */
  len: 1.0,
  thick: 0.14,
  /** centres lie within ±spread in x and z, y between yMin and yMax */
  spread: 0.8,
  yMin: 0.62,
  yMax: 1.15,
  tilt: 0.2,
  /** colours of raw and well-browned food */
  rawColor: 0xe9cf86,
  doneColor: 0x7a3f12,
  /** how much each of dryness and browning darkens it */
  dryTint: 0.3,
  brownTint: 0.7,
} as const

export const COIL = {
  y: 3.3,
  r0: 0.3,
  r1: 1.15,
  turns: 4,
  tubeR: 0.055,
  segsPerTurn: 48,
  /** the lead runs to the inner face of the right wall along +X */
  leadX: 2.0,
  glowColor: 0xff4a00,
  glowGain: 2.2,
} as const

export const FAN = {
  y: 3.85,
  hub: { r: 0.22, h: 0.2 },
  blades: { count: 9, len: 0.8, w: 0.32, thick: 0.03, pitch: 0.45, r0: 0.2 },
  motor: { r: 0.4, y: [3.95, 4.45] as [number, number] },
} as const

export const SENSOR = {
  stalk: { r: 0.03, y: 2.8, z: -0.3, x: [-2.0, -1.3] as [number, number] },
  bulb: { r: 0.1, x: -1.3 },
} as const

/** The safety switch at the back of the bay: the basket presses its plunger when it is home. */
export const SWITCH = {
  body: { x: [-2.0, -1.75] as [number, number], y: [0.9, 1.2] as [number, number], halfZ: 0.2 },
  plunger: { r: 0.08, len: 0.45, y: 1.05 },
  /** x of the plunger tip pressed by the basket and released */
  tipPressed: -1.5,
  tipReleased: -1.0,
} as const

export const DIAL = {
  r: 0.3,
  len: 0.2,
  x: 2.2,
  y: 3.3,
  tempZ: -0.8,
  timerZ: 0.8,
  pointer: { w: 0.04, len: 0.2, h: 0.08 },
  /** the dial turns ±sweep rad over its range */
  sweep: 2.2,
} as const

/** The hot-air loop (right half; the left half is its mirror in x): fan → coil → food → under the basket → up the side → fan. */
const loop = (sx: number): [number, number, number][] => [
  [sx * 1.0, FAN.y, 0],
  [sx * 0.55, FAN.y, 0],
  [sx * 0.55, COIL.y, 0],
  [sx * 0.55, 1.6, 0],
  [sx * 0.55, 0.27, 0],
  [sx * 1.75, 0.27, 0],
  [sx * 1.75, FAN.y, 0],
  [sx * 1.0, FAN.y, 0],
]
export const AIR_LOOPS: [number, number, number][][] = [loop(1), loop(-1)]

/** Exploded view: world-space offset per part. */
export const EXPLODE: Record<string, [number, number, number]> = {
  housing: [-2.8, 0, -2.8],
  'fan-motor': [0, 1.9, 0],
  fan: [0, 1.1, 0],
  'heating-element': [0, 0.3, 0],
  'temp-sensor': [-1.0, 0.9, 0],
  'temp-dial': [1.6, 1.0, 0],
  'timer-dial': [1.6, 1.0, 0],
  basket: [3.2, 0, 0],
  food: [3.2, 1.6, 0],
  'safety-switch': [-1.0, -0.8, 0],
}

export const AUDIO = {
  fan: 0.02,
  fanBaseHz: 110,
  fanSpanHz: 160,
  sizzle: 0.35,
  ding: 0.06,
  dingHz: 1320,
} as const

export const VIEWS = [
  { id: 'overview', position: [10.5, 5.6, 11.5], target: [0.6, 2.3, 0] },
  { id: 'inside', position: [0.6, 2.4, 9.2], target: [0.0, 2.3, 0] },
  { id: 'heater', position: [1.4, 4.4, 6.6], target: [0.0, 3.5, 0] },
  { id: 'basket', position: [4.6, 2.2, 7.4], target: [1.2, 1.0, 0] },
  { id: 'panel', position: [8.2, 3.9, 4.6], target: [2.2, 3.3, 0] },
] as const
