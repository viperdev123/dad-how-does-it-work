// Single source of truth for the washing machine (docs/mechanisms/washing-machine.md). Pure data: no three.js.
// Scene units: 1 unit = 100 mm. The machine faces +X (door on the +X side), the drum axis runs along X
// at height AXIS.y, and the cutaway plane is z = 0, so the camera on the +Z side looks into the section.

export const UNIT_MM = 100
/** metres → scene units */
export const M_TO_U = 1000 / UNIT_MM

export type ProgramId = 'cotton' | 'delicate' | 'spin'
export type PhaseId = 'fill' | 'wash' | 'drain' | 'spin'

/** Physics of one front loader (SI units unless noted). */
export const PHYS = {
  g: 9.81,
  /** inner radius of the drum wall, m */
  drumR: 0.26,
  /** inner radius of the outer tub and its length, m */
  tubR: 0.29,
  tubLen: 0.4,
  rho: 1000,
  /** tap water in: litres per second (10 L/min) */
  inflowLps: 10 / 60,
  /** drain pump: litres per second (20 L/min) */
  pumpLps: 20 / 60,
  inletC: 15,
  ambientC: 20,
  waterCp: 4186,
  clothCp: 1300,
  /** metal and plastic that warm up with the water, J/K */
  machineCap: 8000,
  heaterW: 2000,
  /** heat leaking through the tub, W/K */
  lossK: 4,
  /** the heater is covered by water above this level, m */
  heaterMinLevel: 0.035,
  /** switch thresholds on the level: the valve opens this far below the target, m */
  valveBand: 0.004,
  /** a drained tub: below this volume the pump stops, L */
  emptyL: 0.05,
  /** cloth soaks up to wSoak kg of water per kg of dry cloth with time constant soakTau */
  wSoak: 1.2,
  soakTau: 50,
  soakStart: 0.9,
  /** spin: weq = eqA + eqB / √g (the water the cloth still holds after a long spin), time constant */
  eqA: 0.13,
  eqB: 6.8,
  spinTau: 45,
  /** fill level: h = base + perKg × load, m */
  levelBase: 0.09,
  levelPerKg: 0.008,
  /** the heater hysteresis, K */
  heatBand: 1,
} as const

/** Belt drive. Radii in mm; the ratio comes from them. */
export const PULLEY = { drumMm: 120, motorMm: 15 } as const
export const RATIO = PULLEY.drumMm / PULLEY.motorMm

export const PROGRAMS: Record<
  ProgramId,
  { phases: PhaseId[]; washS: number; tumbleRpm: number; targetC: number; spinMax: number }
> = {
  cotton: {
    phases: ['fill', 'wash', 'drain', 'spin'],
    washS: 1200,
    tumbleRpm: 52,
    targetC: 40,
    spinMax: 1400,
  },
  delicate: {
    phases: ['fill', 'wash', 'drain', 'spin'],
    washS: 720,
    tumbleRpm: 40,
    targetC: 30,
    spinMax: 800,
  },
  spin: { phases: ['drain', 'spin'], washS: 0, tumbleRpm: 0, targetC: 0, spinMax: 1400 },
}
export const PROGRAM_IDS: ProgramId[] = ['cotton', 'delicate', 'spin']

export const TUMBLE = {
  /** one direction lasts this long (s), after a short rest */
  run: 40,
  rest: 2,
  /** drum speed follows its target at this rate, 1/s */
  rate: 2,
} as const

export const SPIN = {
  /** distribution: slow spin that spreads the cloth round the wall */
  distRpm: 90,
  distHold: 25,
  /** ramp and brake, rpm per second */
  rampRpmS: 8,
  brakeRpmS: 15,
  holdS: 300,
  follow: 3,
} as const

export const MODEL = {
  /** model seconds per sub-step at most */
  maxStep: 0.1,
  /** model time = scaled dt × timeBase, so the default 0.5× animation speed runs 15× faster than real */
  timeBase: 30,
  animDefault: 0.5,
  /** the motor at the top spin speed, rpm */
  motorMaxRpm: 1400 * (PULLEY.drumMm / PULLEY.motorMm),
  spinMin: 400,
  spinMax: 1400,
  spinDefault: 1000,
  loadMin: 1,
  loadMax: 8,
  loadDefault: 4,
  /** on-screen drum speed (rad per model second): saturating so 1000 rpm does not strobe */
  visMax: 0.9,
  visHalf: 8,
  /** the small pulley never spins faster than this on screen, rad per model second */
  motorVisCap: 2.2,
  pumpVis: 1.6,
  /** the "done" bell fades in model seconds */
  dingDecay: 1 / 30,
  /** the element's glow follows the heater at this rate, 1/s */
  glowRate: 0.3,
  /** a wobble this large (m) gets a "tub is shaking" line */
  wobbleLoud: 0.006,
} as const

/** Suspended tub on springs: a damped oscillator driven by the lump of wet cloth. */
export const WOBBLE = {
  /** drum + tub + motor, kg */
  massBase: 29,
  /** resonance of the suspension at refMass, Hz */
  hz: 3.3,
  refMass: 33,
  zeta: 0.18,
  /** the lump: mass = lumpBase + lumpPerKg × load, kg, at distance ecc from the axis, m */
  lumpBase: 0.5,
  lumpPerKg: 0.2,
  ecc: 0.23,
  /** drawing: scene units per metre of wobble, and the largest shake drawn */
  gain: M_TO_U,
  maxDraw: 0.35,
} as const

// ---- the 3D scene ----

export const SEG = { round: 48, small: 12, tube: 8, patch: 10 }

/** Height of the drum axis. */
export const AXIS = { y: 4.7 } as const

/** The cabinet: a rounded white box, open at the back so the drive can be seen. */
export const HOUSE = {
  x: [-3.3, 3.3] as [number, number],
  y: [0, 8.9] as [number, number],
  halfZ: 3.3,
  wall: 0.12,
  floor: 0.25,
  /** front panel thickness */
  front: 0.2,
  round: 0.45,
  /** the door opening in the front panel */
  holeR: 2.1,
  topInner: 8.78,
  /** the drawer slot in the front panel */
  slot: { y: [7.8, 8.6] as [number, number], z: [-2.9, -0.9] as [number, number] },
} as const

export const TUB = {
  x: [-2.3, 2.1] as [number, number],
  rOut: 3.0,
  wall: 0.1,
  hubR: 0.55,
  /** inner radius of the front lip */
  lipR: 2.3,
  fillet: 0.12,
} as const

export const DRUM = {
  x: [-1.8, 1.7] as [number, number],
  rIn: 2.6,
  thick: 0.05,
  /** the front lip narrows the opening */
  lipX: 1.98,
  lipR: 1.95,
  /** the back plate */
  plateX: [-1.86, -1.8] as [number, number],
  hubR: 0.62,
  hubX: [-2.0, -1.5] as [number, number],
  boreR: 0.21,
  /** the wall is 48 identical curved patches, each with one column of holes per row */
  patches: 48,
  rows: 10,
  rowPitch: 0.34,
  rowCenterX: -0.05,
  holeR: 0.075,
} as const

export const LIFTER = {
  count: 3,
  len: 3.3,
  x: -0.05,
  baseHalf: 0.45,
  topHalf: 0.16,
  height: 0.6,
  round: 0.06,
  tint: 0xf0a030,
} as const

export const SHAFT = {
  r: 0.2,
  x: [-3.2, -1.45] as [number, number],
  nut: { r: 0.3, len: 0.1 },
} as const

export const BEARING_HOUSING = {
  bore: 0.22,
  neck: 0.6,
  flange: 1.05,
  x: [-2.7, -2.3] as [number, number],
  flangeX: [-2.45, -2.3] as [number, number],
} as const

/** Pulleys and belt share a plane perpendicular to X. */
export const DRIVE = {
  x: [-3.1, -2.75] as [number, number],
  /** the belt runs in the groove between the flanges */
  beltX: [-3.05, -2.8] as [number, number],
  beltThick: 0.07,
  flange: 0.1,
  flangeThick: 0.04,
  /** drum pulley: disc with lightening holes */
  disc: { x: [-2.98, -2.88] as [number, number], holes: 5, holeR: 0.28, holeAt: 0.72, hubR: 0.4 },
  motor: { y: 0.95, z: -2.2 },
  ribs: 18,
  rib: { w: 0.22, h: 0.06, len: 0.1 },
  /** the small pulley carries one balance weight so its spin can be seen */
  weight: { r: 0.06, at: 0.1 },
} as const
export const MOTOR = {
  r: 0.55,
  x: [-2.6, -0.4] as [number, number],
  capR: 0.48,
  fins: 6,
  shaftR: 0.08,
  bracket: {
    x: [-1.5, -1.2] as [number, number],
    y: [1.4, 2.7] as [number, number],
    z: [-2.4, -2.0] as [number, number],
  },
} as const

export const DOOR = {
  x: [3.3, 3.62] as [number, number],
  rOut: 2.55,
  rIn: 1.72,
  fillet: 0.14,
  glassR: 1.78,
  glassRimX: 3.55,
  glassApexX: 2.75,
  glassThick: 0.05,
  glassSteps: 16,
} as const

export const SEAL = {
  /** centre line of the bellows as [radius, x] */
  line: [
    [2.3, 2.05],
    [2.55, 2.4],
    [2.2, 2.8],
    [2.1, 3.12],
  ] as [number, number][],
  half: 0.05,
  fillet: 0.35,
} as const

export const SPRING = {
  x: [-1.0, 1.0] as [number, number],
  z: -0.3,
  top: HOUSE.topInner,
  /** rest length: from the cabinet top to the tub top */
  len: 1.1,
  r: 0.22,
  wire: 0.045,
  turns: 9,
  segs: 24,
} as const

export const DAMPER = {
  x: [-1.2, 0.1] as [number, number],
  z: -0.3,
  baseY: 0.3,
  bodyLen: 0.9,
  bodyR: 0.2,
  rodR: 0.07,
  rodLen: 1.0,
  /** the rod top touches the tub bottom */
  rodTopY: 1.72,
} as const

export const VALVE = {
  body: {
    x: [-3.0, -2.0] as [number, number],
    y: [7.85, 8.65] as [number, number],
    z: [-2.7, -1.9] as [number, number],
  },
  coil: { r: 0.3, len: 0.5, z: -2.85, x: -2.5, y: 8.25 },
  nipple: { r: 0.17, len: 0.25 },
  glow: 0x4aa3ff,
  glowGain: 2.2,
} as const

export const HOSE = {
  r: 0.12,
  /** valve → drawer, then drawer → tub; points [x, y, z] */
  toDrawer: [
    [-1.95, 8.25, -2.3],
    [-0.8, 8.2, -2.15],
    [0.85, 8.15, -1.9],
  ] as [number, number, number][],
  toTub: [
    [2.0, 7.82, -1.85],
    [2.0, 7.4, -1.9],
    [1.8, 6.95, -2.0],
  ] as [number, number, number][],
  /** thin air tube from the pressure switch to the tub bottom */
  air: {
    r: 0.05,
    pts: [
      [-1.2, 8.0, -2.85],
      [-0.8, 6.2, -3.08],
      [-0.8, 3.8, -3.08],
      [-0.8, 2.97, -2.55],
    ] as [number, number, number][],
  },
} as const

export const DRAWER = {
  x: [0.8, 3.3] as [number, number],
  y: [7.85, 8.55] as [number, number],
  z: [-2.8, -1.0] as [number, number],
  wall: 0.06,
  dividers: [-1.6, -2.2],
  frontX: [3.2, 3.38] as [number, number],
  frontY: [7.8, 8.6] as [number, number],
  frontZ: [-2.9, -0.9] as [number, number],
  handle: {
    x: [3.38, 3.5] as [number, number],
    y: [8.1, 8.3] as [number, number],
    z: [-2.2, -1.6] as [number, number],
  },
  siphon: { r: 0.1, h: 0.5, x: 1.3, z: -2.5 },
  round: 0.05,
} as const

export const SWITCH = {
  body: { x: -1.2, y: 8.25, z: -2.95, w: 0.8, h: 0.55, d: 0.5 },
  cap: { r: 0.22, len: 0.12 },
  round: 0.06,
} as const

export const PUMP = {
  x: [1.5, 2.1] as [number, number],
  y: 0.85,
  z: 0,
  r: 0.5,
  wall: 0.05,
  motorR: 0.4,
  motorX: [1.0, 1.5] as [number, number],
  impeller: { r: 0.38, vanes: 6, vaneW: 0.07, hubR: 0.1 },
  sump: { x: 1.8, r: 0.22, y: [1.3, 1.72] as [number, number] },
  outlet: {
    r: 0.12,
    pts: [
      [2.05, 0.85, 0],
      [2.7, 0.85, 0],
      [2.7, 0.45, 0],
      [2.7, 0.45, -3.0],
      [-3.6, 0.45, -3.0],
      [-3.6, 6.8, -3.0],
    ] as [number, number, number][],
    bend: 0.4,
  },
} as const

export const HEATER = {
  y: 1.83,
  /** the two legs of the hairpin sit at ±legZ and run to the front bend */
  legZ: 0.45,
  x: [-2.55, 1.4] as [number, number],
  tubeR: 0.065,
  glowColor: 0xff4a00,
  glowGain: 2.4,
  bendSegs: 14,
} as const

export const WATER = {
  x: [-1.7, 1.6] as [number, number],
  /** the water lining stays this far inside the drum wall */
  inset: 0.03,
  tint: 0x3e9be8,
  /** hidden while it is below the drum floor by this much */
  minDepth: 0.05,
  /** rebuild the segment only after the level moved this far (units) */
  rebuild: 0.015,
  segs: 36,
} as const

export const DIAL = {
  x: 3.3,
  y: 8.3,
  z: -0.2,
  r: 0.4,
  len: 0.3,
  pointer: { w: 0.05, len: 0.28, h: 0.06 },
  /** the dial turns over this angle across a whole program, rad */
  sweep: 4.4,
  fillet: 0.08,
} as const

export const CLOTH = {
  max: 22,
  perKg: 2.5,
  seed: 11,
  size: { len: 1.0, thick: 0.3, width: 0.7 },
  round: 0.12,
  /** x spread along the drum */
  spread: 1.2,
  /** radius fraction of the cloth centres: against the wall (outer) and the deepest layer (inner) */
  rho: { outer: 0.92, inner: 0.76 },
  /** stuck cloth piles this share of the layer depth against the wall */
  stuckDepth: 0.3,
  /** tumble: the cloth rides the wall to a drop angle (rad from the bottom) then falls */
  dropMin: 1.5,
  dropMax: 2.4,
  /** share of a revolution spent riding up before the fall */
  rideShare: 0.72,
  /** where it lands, rad from the bottom (±) */
  landSpread: 0.5,
  /** pile at rest: angle spread from the bottom, rad */
  restSpread: 0.75,
  /** blends between the three states, 1/s */
  stickRate: 1.2,
  pileRate: 1.5,
  /** colour of dry and wet cloth (multiplies the per-item colour) */
  dryTint: 0xffffff,
  wetTint: 0x9aa7b8,
  colors: [0xf4efe6, 0x9ec5e8, 0xf2b6a8, 0xb8d8b0, 0xf2dc8c, 0xc9b6e4, 0xe8e8ee, 0x7fb2c6],
} as const

/** Exploded view: world-space offset per part. */
export const EXPLODE: Record<string, [number, number, number]> = {
  cabinet: [-3.2, 0, -4.2],
  door: [3.4, 0, 0],
  'door-seal': [2.0, 0, 0],
  'outer-tub': [0, 0.6, -1.2],
  drum: [0, 0.2, 0],
  lifters: [0, 1.6, 0],
  clothes: [0, 3.2, 0],
  water: [0, -0.8, 0],
  'drum-shaft': [-1.0, 0.8, 0],
  'bearing-housing': [-1.0, 0, 0],
  'drum-pulley': [-2.2, 0, 0],
  'motor-pulley': [-2.2, 0, 0],
  'drive-belt': [-1.6, 0, 0],
  'drive-motor': [-1.4, -0.5, -0.6],
  springs: [0, 1.4, 0],
  dampers: [0, -1.0, 0],
  'inlet-valve': [-0.6, 1.2, 0],
  'detergent-drawer': [1.5, 1.2, 0],
  'fill-hose': [0, 1.4, 0],
  heater: [0, -0.4, 1.8],
  'pressure-switch': [0, 1.2, -1.0],
  'drain-pump': [0.6, -1.0, 0],
  'drain-hose': [0, -1.0, 0],
  'program-dial': [1.6, 0.8, 0],
}

export const AUDIO = {
  motor: 0.02,
  motorMinHz: 50,
  motorMaxHz: 230,
  water: 0.35,
  pump: 0.018,
  pumpHz: 95,
  ding: 0.06,
  dingHz: 1320,
} as const

/** Glowing flow tubes: water in, water out. Points follow the hoses. */
export const FLOW_TUBES = {
  fill: [
    [-2.3, 8.25, -2.3],
    ...HOSE.toDrawer,
    [1.6, 8.1, -1.9],
    [2.0, 7.9, -1.85],
    ...HOSE.toTub.slice(1),
    [1.6, 6.3, -1.8],
  ] as [number, number, number][],
  drain: [[1.8, 1.65, 0], [1.8, 0.85, 0], ...PUMP.outlet.pts.slice(0)] as [
    number,
    number,
    number,
  ][],
} as const

/** Doneness of the tour: where each step starts. */
export const TOUR = {
  tubC: 22,
  fillLevel: 0.03,
  washLevel: 0.12,
  spinRpm: 1000,
  wobbleStartRpm: 140,
} as const

export const VIEWS = [
  { id: 'overview', position: [10.5, 8.4, 14.5], target: [0.2, 4.3, 0] },
  { id: 'drum', position: [1.5, 4.8, 12.8], target: [0, 4.6, 0] },
  { id: 'door', position: [15.0, 5.2, 6.0], target: [3.0, 4.6, 0] },
  { id: 'drive', position: [-10.5, 4.8, 8.0], target: [-2.9, 3.0, -1.0] },
  { id: 'top', position: [1.5, 11.5, 9.5], target: [0, 7.8, -1.2] },
  { id: 'bottom', position: [3.0, 1.2, 9.5], target: [0.5, 1.3, -0.3] },
] as const
