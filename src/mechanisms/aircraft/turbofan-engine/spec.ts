// Single source of truth for the turbofan (docs/mechanisms/turbofan-engine.md). Pure data: no three.js.
// Scene units: 1 unit = 0.5 m (the fan is 6 units = 3 m across). The engine axis is X: air comes in at
// −X and leaves at +X. The camera looks from +Z.

export const UNIT_M = 0.5

/** Thermodynamics. SI units, pressures in kPa. Sea level, engine standing still. */
export const PHYS = {
  t0: 288.15,
  p0: 101.325,
  gammaCold: 1.4,
  gammaHot: 1.333,
  cpCold: 1005,
  cpHot: 1150,
  /** lower heating value of jet fuel, J/kg */
  lhv: 43e6,
  etaBurner: 0.99,
  /** total pressure lost in the combustor */
  burnerLoss: 0.05,
  etaFan: 0.9,
  etaLpc: 0.88,
  etaHpc: 0.88,
  etaHpt: 0.9,
  etaLpt: 0.91,
  etaMech: 0.99,
  etaNozzle: 0.98,
} as const

/** The engine at 100% (take-off). Everything else is scaled from these. */
export const DESIGN = {
  mdotFan: 1100,
  bpr: 9,
  fanPr: 1.5,
  lpcPr: 1.8,
  hpcPr: 14,
  hptPr: 3.6,
  /** the core flow follows N2 to this power (it falls off faster than speed) */
  coreFlowExp: 1.3,
  /** HPT pressure ratio = 1 + (hptPr − 1) · N2^this */
  hptExp: 2,
} as const

/** Spool speeds against the throttle (fractions of 100%). */
export const SPOOL = {
  n1Idle: 0.22,
  n2Idle: 0.58,
  n1Exp: 1.15,
  /** time constants, s: [spooling up, spooling down] */
  tauN1: [4.5, 5.5],
  tauN2: [2.2, 3.0],
  /** extra turbine inlet temperature while the spool is still catching up with the throttle, K */
  accelBoostK: 120,
  /** the lag at which the boost is complete (fraction of N2) */
  accelFullLag: 0.42,
} as const

export const MODEL = {
  maxStep: 1 / 60,
  timeBase: 1,
  animDefault: 1,
  throttleDefault: 35,
  throttleKeyStep: 10,
  /** on-screen spin at 100%, turns per second (kept low so the blade rows do not strobe) */
  rev1: 0.5,
  rev2: 1.0,
  /** how fast the air streaks move along the path at 100%, path lengths per second */
  streakRate: 0.1,
  /** a spool is still catching up when its speed is this far (fraction) below the target */
  lagLimit: 0.03,
  /** exhaust gas hotter than this (K) is flagged */
  hotExhaustK: 1050,
  /** a throttle at or above this counts as full power */
  fullThrottle: 90,
  /** glow (emissive) runs from this temperature to the second */
  glowStartK: 800,
  glowFullK: 1700,
} as const

export const TOUR_THROTTLE = { idle: 0, cruise: 55, full: 100 } as const

/** Fixed colours of the air streaks, from cold to hot: [temperature K, 0xRRGGBB]. */
export const STREAK_COLORS: readonly (readonly [number, number])[] = [
  [288, 0x5aa9ff],
  [400, 0x4fd3e8],
  [650, 0xd9f06a],
  [1000, 0xffb43a],
  [1500, 0xff5a1e],
  [1800, 0xffe0b0],
]

/** Stations along the gas path: where the x position of each model station is drawn (docs §3). */
export const STATION_X = {
  inlet: -7,
  fanFace: -5.4,
  fanExit: -4.5,
  lpcExit: -2.3,
  hpcExit: 0.3,
  burnerExit: 1.95,
  hptExit: 2.6,
  lptExit: 4.55,
  tail: 8.8,
} as const

// ---------- gas path profiles: [x, radius] ----------

/** The inner wall of the gas path (spinner, drums, inner casings, exhaust plug). */
export const HUB: readonly (readonly [number, number])[] = [
  [-6.15, 0],
  [-6.0, 0.25],
  [-5.65, 0.6],
  [-5.25, 0.85],
  [-4.95, 0.98],
  [-4.3, 0.95],
  [-3.8, 0.9],
  [-3.4, 0.86],
  [-2.3, 0.88],
  [-1.95, 0.72],
  [-1.5, 0.74],
  [0.2, 0.86],
  [0.5, 0.76],
  [1.9, 0.74],
  [2.05, 0.76],
  [2.6, 0.74],
  [3.0, 0.64],
  [4.5, 0.58],
  [7.2, 0],
]

/** The outer wall of the core gas path (inside of the core casing). */
export const CASE: readonly (readonly [number, number])[] = [
  [-3.75, 1.26],
  [-3.3, 1.24],
  [-2.3, 1.2],
  [-1.95, 1.04],
  [-1.5, 1.0],
  [0.2, 0.96],
  [0.5, 1.28],
  [1.8, 1.32],
  [2.05, 1.06],
  [2.8, 1.08],
  [3.0, 1.1],
  [4.4, 1.34],
  [4.6, 1.2],
  [5.0, 0.95],
]

/** Wall thickness of the core casing. */
export const CASE_WALL = 0.1

/** The nacelle: inside and outside surfaces in x order, and the rounded nose. */
export const NACELLE = {
  inner: [
    [-5.8, 3.08],
    [-4.9, 3.1],
    [-3.5, 3.08],
    [-2.0, 3.0],
    [-0.2, 2.8],
    [1.6, 2.5],
    [3.2, 2.3],
    [3.98, 2.24],
  ] as [number, number][],
  outer: [
    [-6.05, 3.3],
    [-5.85, 3.65],
    [-5.2, 3.8],
    [-4.4, 3.86],
    [-3.0, 3.78],
    [-1.0, 3.45],
    [1.0, 3.0],
    [2.6, 2.6],
    [3.6, 2.4],
    [3.96, 2.36],
  ] as [number, number][],
  /** the very front of the lip: [x, radius] */
  nose: [-6.12, 3.2] as [number, number],
  fillet: 0.2,
} as const

export const SEGMENTS = { round: 64, small: 12, shell: 10 } as const

// ---------- blade rows ----------

export interface RowDef {
  /** axial centre of the row */
  x: number
}

/** A blade row: the shape is worked out from the gas path radius at x. */
export interface BladeLook {
  count: number
  /** chord = span / aspect, but never below minChord */
  aspect: number
  minChord: number
  rootTwist: number
  tipTwist: number
  /** section thickness as a fraction of chord */
  thickness: number
  camber: number
  /** gap kept between a rotor tip and the casing */
  tipGap: number
  sweep?: number
}

export const FAN = {
  x: -4.95,
  rootR: 0.95,
  tipR: 3.0,
  blade: {
    count: 20,
    rootChord: 0.8,
    tipChord: 1.05,
    rootTwist: 0.9,
    tipTwist: 0.55,
    rootThickness: 0.12,
    tipThickness: 0.04,
    camber: 0.05,
    sweep: 0.3,
    pivot: 0.5,
  },
  disc: {
    /** the disc profile [radius, x], a solid wheel with a thick rim */
    profile: [
      [0.3, -5.05],
      [0.6, -5.12],
      [0.95, -5.14],
      [0.95, -4.76],
      [0.6, -4.84],
      [0.3, -4.9],
    ] as [number, number][],
    fillet: 0.05,
  },
} as const

/** Outlet guide vanes in the bypass duct. */
export const OGV = {
  x: -3.5,
  count: 40,
  chord: 0.6,
  twist: -0.5,
  thickness: 0.12,
  camber: 0.06,
  /** how far the ends sink into the walls */
  embed: 0.03,
} as const

export const LPC: { rotors: number[]; stators: number[]; blade: BladeLook; stator: BladeLook } = {
  rotors: [-3.55, -3.1, -2.65],
  stators: [-3.33, -2.88, -2.43],
  blade: {
    count: 32,
    aspect: 1.1,
    minChord: 0.2,
    rootTwist: 0.9,
    tipTwist: 0.55,
    thickness: 0.1,
    camber: 0.05,
    tipGap: 0.03,
  },
  stator: {
    count: 36,
    aspect: 1.1,
    minChord: 0.2,
    rootTwist: -0.6,
    tipTwist: -0.4,
    thickness: 0.1,
    camber: 0.05,
    tipGap: 0,
  },
}

export const HPC: { rotors: number[]; stators: number[]; blade: BladeLook; stator: BladeLook } = {
  rotors: [-1.7, -1.35, -1.0, -0.65, -0.3, 0.05],
  stators: [-1.52, -1.17, -0.82, -0.47, -0.12, 0.2],
  blade: {
    count: 28,
    aspect: 1.4,
    minChord: 0.1,
    rootTwist: 0.85,
    tipTwist: 0.55,
    thickness: 0.1,
    camber: 0.05,
    tipGap: 0.02,
  },
  stator: {
    count: 32,
    aspect: 1.4,
    minChord: 0.1,
    rootTwist: -0.6,
    tipTwist: -0.4,
    thickness: 0.1,
    camber: 0.05,
    tipGap: 0,
  },
}

export const HPT = {
  nozzleX: 2.1,
  rotorX: 2.42,
  nozzle: {
    count: 24,
    aspect: 1.1,
    minChord: 0.2,
    rootTwist: 0.6,
    tipTwist: 0.6,
    thickness: 0.18,
    camber: 0.12,
    tipGap: 0,
  } as BladeLook,
  blade: {
    count: 30,
    aspect: 1.3,
    minChord: 0.2,
    rootTwist: 0.75,
    tipTwist: 0.5,
    thickness: 0.14,
    camber: 0.1,
    tipGap: 0.02,
  } as BladeLook,
} as const

export const LPT: { rotors: number[]; stators: number[]; blade: BladeLook; stator: BladeLook } = {
  rotors: [3.15, 3.55, 3.95, 4.35],
  stators: [2.88, 3.35, 3.75, 4.15],
  blade: {
    count: 40,
    aspect: 2.0,
    minChord: 0.2,
    rootTwist: 0.8,
    tipTwist: 0.5,
    thickness: 0.12,
    camber: 0.08,
    tipGap: 0.02,
  },
  stator: {
    count: 36,
    aspect: 2.0,
    minChord: 0.2,
    rootTwist: -0.5,
    tipTwist: -0.4,
    thickness: 0.12,
    camber: 0.08,
    tipGap: 0,
  },
}

/** How far a blade root sinks into the drum so it never floats. */
export const ROOT_EMBED = 0.03
/** Thickness of drum shells (so a cut shows a wall, not a sheet). */
export const DRUM_WALL = 0.05
/** Samples along a drum or casing. */
export const PROFILE_SAMPLES = 36

// ---------- combustor ----------
export const COMBUSTOR = {
  x0: 0.55,
  x1: 1.95,
  /** liner walls: [outer radius, inner radius] at the dome and at the exit */
  outer: [1.14, 1.0] as [number, number],
  inner: [0.8, 0.76] as [number, number],
  /** how far the dome bulges forward */
  dome: 0.22,
  nozzles: {
    count: 18,
    x: 0.58,
    stemR: 0.035,
    stemFrom: 1.28,
    stemTo: 0.92,
    tipR: 0.07,
    tipLen: 0.22,
  },
} as const

// ---------- shafts and bearings ----------
export const SHAFTS = {
  lp: {
    x0: -4.9,
    x1: 4.4,
    r: 0.16,
    collars: [-4.3, -2.6, 2.9, 3.9],
    collarR: 0.24,
    collarW: 0.1,
    lug: 0.1,
  },
  hp: {
    x0: -1.95,
    x1: 2.5,
    ro: 0.34,
    ri: 0.2,
    collars: [-1.2, 0.5, 1.9],
    collarR: 0.42,
    collarW: 0.1,
    lug: 0.1,
  },
} as const

/** Inner ring radius and axial position of each bearing. */
export const BEARINGS: readonly { x: number; ri: number }[] = [
  { x: -4.45, ri: 0.16 },
  { x: 3.7, ri: 0.16 },
  { x: -1.8, ri: 0.34 },
  { x: 2.3, ri: 0.34 },
]
/** the cage turns this fraction of the shaft angle */
export const CAGE_RATIO = 0.4

// ---------- air streaks ----------
export const STREAKS = {
  core: 220,
  bypass: 300,
  size: [0.5, 0.04, 0.04] as [number, number, number],
  x0: -7.2,
  x1: 9.2,
  /** the share of the inlet circle (from the inside) that goes into the core */
  coreShare: 0.165,
  /** where the splitter lip is: the streaks divide here */
  splitX: -3.75,
  /** radial inset from the walls as a fraction, so streaks do not graze them */
  inset: 0.12,
  opacity: 0.9,
  /** the swirl as the air passes the fan, rad per unit of x */
  swirl: 0.25,
} as const

/** Hot-section glow colour and strength. */
export const GLOW = { color: 0xff5a10, gain: 1.3 } as const

/** Bypass flow highlight tube: two lines through the duct (x, radius) top and bottom. */
export const BYPASS_TUBE: [number, number, number][] = [
  [-6.4, 2.0, 0],
  [-4.0, 2.3, 0],
  [-1.0, 2.1, 0],
  [2.0, 1.95, 0],
  [4.6, 1.9, 0],
  [6.6, 1.9, 0],
]

export const AUDIO = { whine: 0.02, whineBase: 180, whineSpan: 900, roar: 0.8 } as const

/** Exploded view: world-space offset per part. */
export const EXPLODE: Record<string, [number, number, number]> = {
  nacelle: [0, 7.8, 0],
  'core-casing': [0, -4.2, 0],
  spinner: [-3.2, 0, 0],
  'fan-blades': [-2.4, 0, 0],
  'fan-disc': [-2.4, 0, 0],
  'bypass-vanes': [-1.4, 3.2, 0],
  'lp-compressor-rotor': [-1.6, 0, 0],
  'lp-compressor-stators': [-1.6, 0, 0],
  'hp-compressor-rotor': [-0.8, 0, 0],
  'hp-compressor-stators': [-0.8, 0, 0],
  'combustor-liner': [0.4, 0, 0],
  'fuel-nozzles': [0.4, 1.8, 0],
  'hp-turbine-nozzle': [1.2, 0, 0],
  'hp-turbine': [1.2, 0, 0],
  'lp-turbine-rotor': [2.0, 0, 0],
  'lp-turbine-stators': [2.0, 0, 0],
  'exhaust-plug': [3.4, 0, 0],
  'lp-shaft': [0, 1.5, 0],
  'hp-shaft': [0, 0.8, 0],
  bearings: [0, 2.6, 0],
}

export const VIEWS = [
  { id: 'overview', position: [-0.4, 4.6, 22], target: [0.4, 0, 0] },
  { id: 'fan', position: [-9.5, 3.2, 8.5], target: [-4.6, 0, 0] },
  { id: 'bypass', position: [-1.8, 7.5, 12], target: [0.4, 1.8, 0] },
  { id: 'compressor', position: [-1.9, 2.4, 9.5], target: [-1.9, 0, 0] },
  { id: 'combustor', position: [1.4, 2.2, 8.8], target: [1.4, 0, 0] },
  { id: 'turbine', position: [3.6, 2.4, 10], target: [3.4, 0, 0] },
  { id: 'exhaust', position: [10, 2.4, 10], target: [5.2, 0, 0] },
] as const
