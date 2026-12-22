// Single source of truth for the vacuum cleaner (docs/mechanisms/vacuum-cleaner.md). Pure data: no three.js.
// Scene units: 1 unit = 100 mm. Y is up, the floor is y = 0, Z points at the default camera.
// The nozzle is on the left (−X), the machine on the right. The cutaway keeps z ≤ 0.

export const UNIT_MM = 100

type V3 = [number, number, number]
type V2 = [number, number]

/** Physics (SI units) */
export const PHYS = {
  /** motor speed at full power, rpm */
  maxRpm: 28000,
  /** the motor catches up with the switch with this time constant, s */
  spinTau: 0.6,
  /** fan at full speed: suction with no flow (Pa) and flow with no suction (m³/s) */
  fanP0: 20000,
  fanQmax: 0.035,
  /** switch positions (off, low, medium, max) → fraction of full speed */
  levels: [0, 0.6, 0.8, 1] as readonly number[],
  /** series resistances, Pa/(m³/s)² (Δp = R·Q²) */
  rNozzle: 3.0e6,
  rHose: 1.0e6,
  rCyclone: 2.0e6,
  rPre: 1.0e6,
  rHepa: 2.0e6,
  rExhaust: 0.1e6,
  /** the nozzle resistance is multiplied by this on carpet (the pile blocks the air) */
  carpetNozzle: 2.2,
  /** a fully clogged pre-filter is this many times more resistant (R × (1 + clogGain·clog)) */
  clogGain: 24,
  /** a blocked hose still leaks about 0.7 L/s */
  rBlock: 5e10,
  /** cyclone */
  cycloneR: 0.1,
  inletArea: Math.PI * 0.025 ** 2,
  turns: 2.5,
  gap: 0.04,
  airMu: 1.8e-5,
  dustRho: 1200,
  /** house dust by mass: lognormal, median and geometric spread (µm) */
  dustMedianUm: 30,
  dustSigma: 3,
  /** the machine is rated at this flow (m³/s); used for scaling dust and streaks */
  qRef: 0.025,
  /** bin: fraction filled per second at the rated flow, hard floor, 100% collection */
  fillRate: 0.0135,
  carpetLoad: 2.5,
  /** above this fill the dust starts to blow back out of the bin */
  fullStart: 0.85,
  /** how much collection is lost when the bin is completely full */
  fullLoss: 0.5,
  brushRpm: 5000,
  g: 9.80665,
} as const

export const MODEL = {
  maxStep: 1 / 60,
  timeBase: 1,
  animDefault: 1,
  /** on-screen spin of the impeller = ω × this, so it does not strobe */
  visualFactor: 0.004,
  brushFactor: 0.012,
  /** seconds for a streak to go once round the whole air path at the rated flow */
  cycleSeconds: 8,
  /** below this flow (m³/s) the air looks still */
  stillQ: 0.0008,
  clogMax: 100,
} as const

/** The look of the dust bin and the heap in it */
export const BIN = {
  cx: 1.5,
  floorY: 0.8,
  outerR: 1.05,
  topY: 5.0,
  wall: 0.04,
  /** the swirl chamber (inside the bin shell) and the cone below it */
  chamberR: 1.0,
  chamberTopY: 5.0,
  coneTopY: 3.9,
  coneTipY: 2.4,
  coneTipR: 0.4,
  coneWall: 0.05,
  heapBaseY: 0.86,
  heapMaxH: 1.5,
  heapR: 0.97,
} as const

export const NOZZLE = {
  x: [-9.6, -6.2] as V2,
  y: [0.12, 1.05] as V2,
  width: 2.6,
  corner: [0.2, 0.15, 0.5, 0.5] as [number, number, number, number],
  bevel: 0.12,
  /** brush roll */
  roll: { x: -8.4, y: 0.52, coreR: 0.24, bristleLen: 0.17, len: 2.3, rows: 14, cols: 24 },
  bristle: [0.035, 0.17, 0.035] as V3,
  collar: { r: 0.27, h: 0.3 },
} as const

/** The air path, from the floor to the exhaust; one list per piece so that the hose and the pipes follow it */
export const WAND = {
  pts: [
    [-6.75, 0.95, 0],
    [-5.0, 3.3, 0],
  ] as V3[],
  r: 0.17,
} as const
export const HANDLE = {
  pts: [
    [-5.0, 3.3, 0],
    [-5.0, 4.0, 0],
    [-4.0, 4.0, 0],
  ] as V3[],
  r: 0.2,
  bend: 0.5,
} as const
export const HOSE = {
  pts: [
    [-4.0, 4.0, 0],
    [-3.3, 3.5, 0],
    [-2.8, 2.2, 0],
    [-2.5, 0.9, 0],
    [-1.9, 0.4, 0],
    [-1.2, 1.2, 0],
    [-0.9, 2.8, 0],
    [-0.8, 4.2, 0],
    [-0.5, 4.45, 0],
  ] as V3[],
  r: 0.2,
  /** where the blockage sits, as a point of the hose list */
  blockAt: 3,
  blockSize: [0.34, 0.17, 0.17] as V3,
} as const
export const INLET = {
  pts: [
    [-0.5, 4.45, 0],
    [0.15, 4.45, 0],
    [0.15, 4.45, -0.75],
    [1.5, 4.45, -0.75],
  ] as V3[],
  r: 0.25,
  bend: 0.3,
  y: 4.45,
  /** the duct centre line is this far from the axis: tangent to the wall */
  offsetZ: 0.75,
} as const

export const CYCLONE = {
  finder: { r: 0.45, wall: 0.05, y0: 3.6, y1: 5.5 },
  lid: { r: 1.15, y0: 5.0, y1: 5.2, capTop: 5.7, ductR: 0.35, ductY: 5.35, ductX1: 3.4 },
} as const

/** The housing and what is in it (a vertical column centred on x = column.x) */
export const HOUSING = {
  x: [3.0, 6.2] as V2,
  y: [0.8, 5.9] as V2,
  depth: 3.0,
  corner: [0.25, 0.35, 1.3, 0.7] as [number, number, number, number],
  bevel: 0.18,
  column: 4.6,
} as const
export const CHASSIS = {
  x: [-0.35, 6.4] as V2,
  y: [0.5, 0.85] as V2,
  depth: 3.0,
  corner: 0.14,
  bevel: 0.1,
} as const
export const WHEELS = {
  rear: { x: 5.1, y: 0.42, r: 0.42, w: 0.32, z: 1.62 },
  front: { x: 0.35, y: 0.25, r: 0.25, w: 0.2, z: 1.0 },
} as const
export const SWITCH = { x: 3.95, y: HOUSING.y[1], z: -0.2, size: [0.5, 0.14, 0.3] as V3 } as const

export const FILTERS = {
  pre: { y0: 4.35, y1: 4.95, r: 0.95, pitch: 0.13, plate: 0.04 },
  hepa: { y0: 1.5, y1: 2.0, r: 1.3, pitch: 0.12, plate: 0.035 },
  frame: 0.06,
  /** crest and trough of a pleat, fraction of the filter's thickness */
  trough: 0.7,
} as const

export const FAN = {
  /** impeller base height; the column centre is HOUSING.column */
  y: 3.45,
  r: 0.8,
  eyeR: 0.4,
  plate: 0.06,
  vaneH: 0.4,
  shroud: 0.06,
  vanes: 9,
  vaneT: 0.035,
  vaneR0: 0.42,
  /** how far a vane sweeps back between its root and tip, rad */
  vaneSweep: 0.85,
  hubR: 0.14,
  motor: { r: 0.62, y0: 2.1, y1: 3.4, cap: 0.1 },
  coils: { r: 0.5, y0: 2.35, y1: 3.1 },
  shaft: { r: 0.09, y0: 2.15, y1: 3.55 },
} as const

export const EXHAUST = {
  x: HOUSING.x[1] + 0.02,
  y0: 0.9,
  slats: 5,
  size: [0.08, 0.1, 2.3] as V3,
  pitch: 0.12,
} as const

export const FLOOR = {
  x: [-11, 7.4] as V2,
  z: [-3.2, 3.2] as V2,
  thick: 0.12,
  /** pile of the carpet, under and in front of the nozzle */
  pile: { count: 3200, x: [-10.4, -5.4] as V2, z: [-1.7, 1.7] as V2, h: 0.09, r: 0.028 },
  hardTint: 0xcfc9bd,
  carpetTint: 0x8a5a4a,
} as const

/** Paint colours */
export const TINT = {
  nozzle: 0x2f6fb5,
  housing: 0xe6e8e4,
  chassis: 0x34383e,
  preClean: 0x4f93d6,
  preDirty: 0x4a423a,
  hepa: 0xf1f1ec,
  heap: 0xa8743a,
  glass: 0x8fbbe6,
  handle: 0x2f6fb5,
} as const

/** Particles that show the air and the dust (not parts, never picked) */
export const PARTICLES = {
  streaks: { count: 150, size: [0.2, 0.026, 0.026] as V3, color: 0x7fc8ff, opacity: 0.6 },
  dust: { count: 90, color: 0x8a5a2b, minR: 0.03, maxR: 0.07 },
} as const

/** The air path outside the cyclone. Both lists are walked at constant speed along the curve. */
export const AIR_PRE: V3[] = [
  [-9.4, 0.17, 0],
  [-8.4, 0.17, 0],
  [-7.4, 0.35, 0],
  [-6.75, 0.95, 0],
  [-5.0, 3.3, 0],
  [-5.0, 4.0, 0],
  [-4.0, 4.0, 0],
  ...HOSE.pts.slice(1),
  [0.15, 4.45, 0],
  [0.2, 4.45, -0.6],
  [0.7, 4.45, -0.75],
  [1.5, 4.45, -0.75],
]
/** from the top of the vortex finder to the exhaust */
export const AIR_POST: V3[] = [
  [1.5, 5.0, 0],
  [1.5, 5.35, 0],
  [2.4, 5.35, 0],
  [3.6, 5.35, 0],
  [4.6, 5.25, 0],
  [4.6, 4.95, 0],
  [4.6, 4.3, 0],
  [4.6, 4.0, 0],
  [4.6, 3.8, 0],
  [5.1, 3.7, 0],
  [5.5, 3.6, 0],
  [5.75, 3.3, 0],
  [5.75, 2.6, 0],
  [5.65, 2.1, 0],
  [5.55, 1.75, 0],
  [5.5, 1.3, 0],
  [5.7, 1.05, 0],
  [6.3, 1.1, 0],
  [7.2, 1.1, 0],
]

/** Where a streak is in the cycle: [0, pre) along AIR_PRE, then the swirl down, up, then AIR_POST */
export const CYCLE = { pre: 0.38, down: 0.62, up: 0.72 } as const
/** The air swirls this many turns going down the cone and this many going up the finder */
export const SWIRL = {
  turnsDown: 3,
  turnsUp: 2,
  endY: 2.75,
  upR: 0.2,
  wallGap: 0.22,
  startAngle: -Math.PI / 2,
}

/** Spread of the particles around the centre line of the path (z, and the other way across the pipe). */
/** the spread everywhere else, and how far (units) a zone takes to fade in at its edges */
export const SPREAD = { base: 0.1, edge: 0.4 } as const
export const ZONES: { x: V2; y: V2; sz: number; sn: number }[] = [
  { x: [-10.4, -6.6], y: [-1, 1.5], sz: 1.1, sn: 0.04 },
  // the pre-filter
  { x: [3.6, 5.6], y: [4.2, 5.1], sz: 0.7, sn: 0.65 },
  // the impeller eye and the volute
  { x: [4.0, 5.3], y: [3.5, 4.2], sz: 0.4, sn: 0.3 },
  // beside the motor
  { x: [5.4, 6.2], y: [2.0, 3.5], sz: 0.5, sn: 0.2 },
  // through the HEPA
  { x: [4.5, 6.2], y: [1.4, 2.1], sz: 0.9, sn: 0.55 },
  { x: [4.5, 7.5], y: [0.8, 1.4], sz: 0.7, sn: 0.1 },
]

export const AUDIO = { whine: 0.007, whoosh: 0.5, baseHz: 260, spanHz: 700 } as const

export const VIEWS = [
  { id: 'overview', position: [-1.2, 4.4, 20.5], target: [-1.2, 2.3, 0] },
  { id: 'nozzle', position: [-8.0, 2.6, 6.6], target: [-8.0, 0.6, 0] },
  { id: 'hose', position: [-3.4, 3.2, 9.4], target: [-3.2, 2.3, 0] },
  { id: 'cyclone', position: [1.8, 3.2, 8.4], target: [1.6, 2.7, 0] },
  { id: 'filter', position: [4.2, 5.2, 8.2], target: [3.8, 4.6, 0] },
  { id: 'fan', position: [5.0, 3.2, 6.4], target: [4.8, 2.9, 0] },
  { id: 'exhaust', position: [5.8, 1.9, 7.6], target: [5.2, 1.6, 0] },
] as const

/** Exploded view: world-space offset per part. Cut parts only move in x and y. */
export const EXPLODE: Record<string, [number, number, number]> = {
  'floor-nozzle': [0, 1.3, 0],
  'brush-roll': [0, 0.5, 0],
  'dust-bin': [0, -1.1, 0],
  'dust-heap': [0, -1.1, 0],
  'cyclone-cone': [0, 0.2, 0],
  'vortex-finder': [0, 1.0, 0],
  'cyclone-lid': [0, 1.9, 0],
  'tangential-inlet': [-0.8, 0.3, 0],
  'pre-filter': [0, 1.3, 0],
  impeller: [0, 0.5, 0],
  motor: [0, -0.4, 0],
  'motor-coils': [0, -0.4, 0],
  'motor-shaft': [0, -0.2, 0],
  'hepa-filter': [0, -1.0, 0],
  'exhaust-grille': [1.0, -0.4, 0],
  'motor-housing': [1.6, 1.0, 0],
  'body-shell': [0, -0.6, 0],
  wheels: [0, -0.7, 0],
}
