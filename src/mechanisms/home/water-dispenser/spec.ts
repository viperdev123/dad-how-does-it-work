// Single source of truth for the water dispenser (docs/mechanisms/water-dispenser.md). Pure data: no three.js.
// Scene units: 1 unit = 100 mm, so 1 unit³ = 1 litre. The dispenser faces +X (taps at the front), Y is up, and the
// cutaway plane is z = 0, so the camera on the +Z side looks into the section.

export const UNIT_MM = 100

type P2 = readonly [number, number]
type P3 = readonly [number, number, number]

/** Physics of one dispenser (SI units; 1 L of water = 1 kg). */
export const PHYS = {
  /** specific heat of water, J/(kg·K) */
  waterC: 4186,
  boilC: 100,
  minColdC: 1,
} as const

export const HOT = {
  /** water held in the hot tank, L */
  vol: 1.5,
  heaterW: 500,
  /** heat leaking through the insulation, W/K */
  loss: 0.5,
  /** thermostat: on below onC, off above offC */
  onC: 85,
  offC: 90,
  /** thermal fuse: opens for good at or above this while the heater is on */
  fuseC: 98,
  /** the float switch lets the heater run only while the tank holds at least this share of its water */
  floatMinFrac: 0.85,
  startC: 82,
} as const

export const COLD = {
  /** water held in the cold tank, L */
  vol: 2.0,
  /** heat leaking in through the insulation, W/K */
  loss: 1.0,
  /** compressor: on above onC, off below offC */
  onC: 10,
  offC: 6,
  compW: 90,
  /** coefficient of performance at copRefC, falling by copSlope per kelvin of warmer room */
  cop: 1.7,
  copRefC: 25,
  copSlope: 0.03,
  copMin: 1.0,
  startC: 12,
} as const

export const FLOW = {
  /** water out of one open tap, L per model second */
  lps: 0.02,
  /** a tap lever follows the finger at this rate, 1/s */
  leverRate: 0.5,
  /** how far the hot lever moves while the child lock still blocks it */
  blockedLever: 0.12,
  /** flow indicator rate, 1/s */
  flowRate: 0.6,
  /** the hot flow needs the lock pin out at least this far */
  lockOpenAt: 0.9,
  lockRate: 0.35,
  /** air bubbles entering the bottle per litre that leaves it */
  bubblesPerL: 8,
  airRate: 0.5,
} as const

export const BOTTLE = {
  capL: 19,
  startL: 17,
  /** the bottle is lifted off and put back this long (model s); it is full at the half-way point */
  swapDur: 30,
  /** how high it rises while being swapped */
  swapLift: 3.2,
} as const

export const MODEL = {
  /** model seconds per sub-step at most */
  maxStep: 0.5,
  /** model time = scaled dt × timeBase: the default 0.5× speed runs 15× faster than real */
  timeBase: 30,
  animDefault: 0.5,
  ambientMin: 15,
  ambientMax: 40,
  ambientDefault: 30,
  /** the hot tank is "hot" for dad's lines above this */
  warmC: 60,
  /** show kWh per day only after this much model time (s) */
  perDayAfter: 600,
  /** compressor shake, scene units, and its pace in rad per model second */
  shake: 0.012,
  shakeRate: 8,
} as const

/** Doses used to open tour steps. */
export const TOUR = {
  hotC: 90,
  coldC: 8,
} as const

// ---- the 3D scene ----

export const SEG = { round: 48, small: 12, tube: 8, helix: 28, pole: 0.004, maxLen: 0.12 }

/** The cabinet: a rounded shell, closed on top, open inside; walls cut by the section plane. */
export const CAB = {
  outerX: 1.6,
  outerZ: 1.6,
  yBottom: 0.3,
  yTop: 8.7,
  wall: 0.08,
  /** corner radius seen from the side: bottom, top */
  round: [0.3, 0.9] as readonly [number, number],
  bevel: 0.28,
  /** hole in the top deck for the throat of the bottle seat */
  holeR: 0.56,
  feet: { r: 0.2, h: 0.3, x: 1.15, z: 1.15 },
} as const

/** Bottle (inverted): outer profile as r,y from the neck tip up. */
export const BOTTLE_SHAPE = {
  neckR: 0.3,
  neckTipY: 7.95,
  neckTopY: 8.95,
  shoulderH: 0.55,
  bodyR: 1.28,
  bodyTopY: 13.5,
  baseH: 0.6,
  baseDimple: 0.25,
  wall: 0.04,
  /** the water surface sits this many wall thicknesses inside the outer skin (clear of the inner face) */
  waterGap: 2,
  steps: 12,
} as const

/** Seat cradle that carries the shoulders and the throat down to the cold tank. */
export const SEAT = {
  throatR: 0.5,
  throatBottomY: 7.55,
  /** the shoulder cradle sits this far below the bottle's shoulder */
  gap: 0.06,
  rimR: 1.36,
  rimTopY: 9.85,
  skirtR: 1.5,
  wall: 0.05,
} as const

export const TANK_WALL = 0.07

/** Cold tank outer profile (r, y) from the bottom centre; revolved about its axis. */
export const COLD_SHAPE = {
  axisX: -0.1,
  axisZ: 0,
  outer: [
    [0, 4.9],
    [0.95, 4.9],
    [0.95, 7.2],
    [0.5, 7.55],
  ] as readonly P2[],
  fillet: 0.16,
  /** water profile: the tank inside plus the throat up to the surface where the bottle neck dips in */
  water: [
    [0, 5.02],
    [0.85, 5.02],
    [0.85, 7.12],
    [0.4, 7.46],
    [0.38, 8.15],
  ] as readonly P2[],
  waterFillet: 0.12,
} as const

export const HOT_SHAPE = {
  axisX: -0.1,
  axisZ: 0,
  outer: [
    [0, 2.7],
    [0.6, 2.7],
    [0.6, 4.2],
    [0.3, 4.45],
  ] as readonly P2[],
  fillet: 0.14,
  water: [
    [0, 2.82],
    [0.5, 2.82],
    [0.5, 4.12],
    [0.24, 4.34],
  ] as readonly P2[],
  waterFillet: 0.1,
  /** full water level (y) */
  fullY: 4.25,
  emptyY: 2.82,
} as const

export const EVAP = {
  /** helix around the cold tank */
  r: 1.03,
  y0: 5.05,
  y1: 7.15,
  turns: 6,
  startAngle: Math.PI + 0.25,
  tubeR: 0.045,
  perTurn: 40,
  /** suction line back to the compressor: from the helix end, down the back */
  suction: [
    [-1.22, 7.15, -0.5],
    [-1.22, 1.2, -0.5],
    [-0.9, 1.2, -0.12],
  ] as readonly P3[],
  pipeR: 0.04,
  bend: 0.2,
} as const

export const COMP = {
  x: -0.5,
  z: 0,
  r: 0.42,
  y0: 0.42,
  y1: 1.45,
  fillet: 0.2,
  basePlate: { x: [-0.98, -0.02] as P2, y: [0.38, 0.44] as P2, z: [-0.55, 0.55] as P2 },
  /** terminal box on the side */
  box: { x: [-0.38, -0.2] as P2, y: [1.0, 1.28] as P2, z: [0.38, 0.55] as P2 },
} as const

export const COND = {
  x: -1.4,
  rows: 8,
  yTop: 2.2,
  pitch: 0.2,
  z: 1.3,
  tubeR: 0.035,
  bend: 0.1,
  /** discharge line from the compressor top to the first row */
  discharge: [
    [-0.5, 1.5, -0.15],
    [-0.5, 2.6, -0.15],
    [-1.4, 2.6, -0.15],
    [-1.4, 2.6, -1.3],
  ] as readonly P3[],
  pipeR: 0.04,
} as const

export const CAP = {
  /** liquid line from the last condenser row to the evaporator, with the capillary coil on the way */
  lineR: 0.04,
  pre: [
    [-1.4, 0.8, -1.3],
    [-1.4, 0.8, -1.45],
    [-1.4, 3.0, -1.45],
    [-1.25, 3.0, -1.2],
  ] as readonly P3[],
  coil: { x: -1.25, z: -1.2, y0: 3.0, y1: 3.6, r: 0.11, turns: 5, tubeR: 0.018, perTurn: 20 },
  post: [
    [-1.25, 3.6, -1.2],
    [-1.25, 5.05, -1.2],
    [-1.25, 5.05, -0.4],
  ] as readonly P3[],
} as const

export const ELEMENT = {
  r: 0.36,
  y0: 2.95,
  y1: 3.5,
  turns: 3.5,
  tubeR: 0.035,
  perTurn: 40,
  glowColor: 0xff4a00,
  glowGain: 2.4,
  /** leads out through the bottom of the tank */
  leadY: 2.62,
} as const

export const THERMO = {
  /** flat can on the front wall of the hot tank */
  r: 0.14,
  x: [0.5, 0.82] as P2,
  y: 3.7,
  z: 0,
} as const

export const FUSE = {
  r: 0.1,
  x: [-1.02, -0.7] as P2,
  y: 3.9,
  z: 0,
  okColor: 0xd92b2b,
  blownColor: 0x1d1a18,
} as const

export const FLOAT = {
  pivot: [-0.42, 4.1, -0.2] as P3,
  arm: 0.62,
  armR: 0.025,
  ballR: 0.11,
  /** the arm angle is limited so the ball neither pokes through the top nor hits the element */
  minSin: -0.85,
  maxSin: 0.25,
} as const

export const PIPES = {
  r: 0.06,
  bend: 0.2,
  /** from the bottom of the cold tank down through the hot tank to its inlet */
  dip: { r: 0.07, y0: 2.85, y1: 4.98, x: -0.1, z: 0 },
  hot: [
    [0.3, 4.4, 0],
    [0.3, 4.65, 0],
    [1.2, 4.65, -0.3],
    [1.2, 3.75, -0.3],
    [1.72, 3.75, -0.3],
  ] as readonly P3[],
  cold: [
    [-0.1, 4.9, -0.8],
    [-0.1, 3.15, -0.8],
    [1.72, 3.15, -0.8],
  ] as readonly P3[],
} as const

export const CHASSIS = {
  plate: { x: [-1.5, -1.42] as P2, y: [0.4, 8.55] as P2, halfZ: 1.45 },
  hotShelf: { x: [-1.5, 0.55] as P2, y: [2.58, 2.7] as P2, z: [-0.45, 0.45] as P2 },
  coldArm: { x: [-1.5, -0.7] as P2, y: [4.78, 4.9] as P2, z: [-0.3, 0.3] as P2 },
  round: 0.03,
} as const

export const TAP = {
  /** where the tap boss meets the cabinet front */
  frontX: 1.6,
  hot: { y: 3.75, z: -0.3 },
  cold: { y: 3.15, z: -0.8 },
  body: { x: [1.6, 1.98] as P2, halfY: 0.13, halfZ: 0.15, round: 0.06 },
  bossR: 0.22,
  bossLen: 0.1,
  nozzle: { x: 1.9, r: 0.07, len: 0.2 },
  lever: { x: [1.64, 2.02] as P2, y: 0.2, halfY: 0.04, halfZ: 0.11, press: 0.42 },
  /** water stream: radius and where the tray is below the tap (the top of the grille) */
  stream: { r: 0.035, trayTopY: 2.52 },
  hotColor: 0xd23a2e,
  coldColor: 0x2f80d6,
  steam: { count: 6, r: 0.07, rise: 0.9, minC: 55 },
} as const

export const LOCK = {
  /** pin above the tip of the hot lever */
  x: 1.9,
  y: 0.36,
  r: 0.035,
  len: 0.3,
  knobR: 0.08,
  lift: 0.34,
  color: 0xf2c230,
} as const

export const TRAY = {
  x: [1.5, 2.45] as P2,
  y: [2.28, 2.52] as P2,
  halfZ: 1.15,
  round: 0.08,
  wall: 0.06,
  slots: { cols: 3, rows: 6, w: 0.08, len: 0.3, stepX: 0.25, stepZ: 0.38 },
  grille: { y: 2.5, thick: 0.03 },
} as const

export const LAMP = {
  x: 1.62,
  y: 4.7,
  hotZ: -0.3,
  coldZ: -0.8,
  r: 0.08,
  hotColor: 0xff3b2a,
  coldColor: 0x3aa0ff,
  offColor: 0x30343a,
  gain: 2.6,
} as const

export const WATER_TINT = {
  coldLo: 0x9fe0ff,
  coldHi: 0xd8f2ff,
  hotLo: 0xe9f4ff,
  hotHi: 0xffa98a,
  bottle: 0x8fd0ff,
  /** temperatures that map to the ends of the cold and hot tints */
  coldFrom: 5,
  coldTo: 30,
  hotFrom: 30,
  hotTo: 95,
  evapOn: 0x9fd8ff,
  evapOff: 0xc8793f,
  condOn: 0xff8a3a,
  condOff: 0xc8793f,
  copper: 0xc8793f,
} as const

export const PAINT = {
  cabinet: 0xf1f3f5,
  seat: 0x2f6fb0,
  bottle: 0xcfe8ff,
} as const

export const BUBBLES = {
  count: 10,
  r: 0.09,
  /** side-to-side wobble inside the neck / the body */
  wobble: 0.1,
  topPad: 0.05,
} as const

export const STEAM = { color: 0xffffff }

/** Exploded view: world-space offset per part. */
export const EXPLODE: Record<string, [number, number, number]> = {
  cabinet: [-2.8, 0, -2.8],
  'bottle-seat': [0, 1.2, 0],
  bottle: [0, 3.6, 0],
  'bottle-water': [0, 3.6, 0],
  'air-bubbles': [0, 3.6, 0],
  'cold-tank': [0, 1.0, 0],
  'cold-water': [0, 1.0, 0],
  evaporator: [-0.9, 1.0, 0],
  'hot-tank': [0, -0.2, 0],
  'hot-water': [0, -0.2, 0],
  'heating-element': [0, -0.2, 0],
  thermostat: [0.8, -0.2, 0],
  'thermal-fuse': [-0.8, -0.2, 0],
  'float-switch': [-0.6, 0.6, 0],
  'cold-tap': [1.8, 0, 0],
  'hot-tap': [1.8, 0, 0],
  'child-lock': [1.8, 0.2, 0],
  'indicator-lights': [1.6, 0.6, 0],
  'drip-tray': [2.0, -0.5, 0],
  compressor: [0, -0.7, 0],
  condenser: [-1.0, -0.7, 0],
  'capillary-tube': [-1.0, 0, 0],
  chassis: [-1.4, 0, 0],
  'water-pipes': [0, -0.6, 0],
}

export const AUDIO = {
  compHz: 95,
  comp: 0.03,
  pour: 0.32,
  heater: 0.015,
  heaterHz: 50,
} as const

export const VIEWS = [
  { id: 'overview', position: [11, 9.5, 17.5], target: [0, 7.1, 0] },
  { id: 'bottle', position: [5.0, 11.5, 9.0], target: [0, 10.2, 0] },
  { id: 'cold', position: [3.6, 6.4, 7.2], target: [-0.3, 6.2, 0] },
  { id: 'hot', position: [4.4, 4.2, 6.6], target: [0.0, 3.6, -0.1] },
  { id: 'taps', position: [6.2, 4.2, 4.4], target: [1.8, 3.7, -0.5] },
  { id: 'compressor', position: [-0.8, 1.8, 6.4], target: [-0.9, 1.7, 0] },
] as const
