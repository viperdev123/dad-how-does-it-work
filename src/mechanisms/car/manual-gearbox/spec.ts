// Single source of truth for every number of the manual gearbox (docs/mechanisms/manual-gearbox.md §2).
// Pure data: no three.js. Units are scene units (1 unit ≈ 3 cm).

export type GearId = '1' | '2' | '3' | '5' | 'R'
export type Gear = 'N' | '1' | '2' | '3' | '4' | '5' | 'R'
export type SyncId = 's12' | 's34' | 's5R'

/** Centre distance main shaft ↔ countershaft. */
export const A = 2.6
/** Every forward pair (and the drive pair) sums to this many teeth. */
export const TOTAL_TEETH = 57
/** Module. */
export const M = (2 * A) / TOTAL_TEETH
export const HELIX_DEG = 22

export const Z_IN = 25
export const Z_CSIN = 32
/** Constant-mesh drive pair ratio. */
export const K = Z_CSIN / Z_IN
export const Z_IDLER = 18

export interface GearSpec {
  /** axial position */ x: number
  /** teeth on the free gear (main shaft) */ zm: number
  /** teeth on the countershaft gear */ zc: number
  /** face width */ w: number
  sync: SyncId
  /** sleeve travel direction that engages this gear */ dir: 1 | -1
  spur?: boolean
}

export const GEARS: Record<GearId, GearSpec> = {
  '3': { x: -2.3, zm: 29, zc: 28, w: 0.42, sync: 's34', dir: 1 },
  '2': { x: -1.3, zm: 35, zc: 22, w: 0.48, sync: 's12', dir: -1 },
  '1': { x: 0.2, zm: 42, zc: 15, w: 0.58, sync: 's12', dir: 1 },
  '5': { x: 1.2, zm: 22, zc: 35, w: 0.4, sync: 's5R', dir: -1 },
  R: { x: 2.5, zm: 34, zc: 13, w: 0.42, sync: 's5R', dir: 1, spur: true },
}
export const GEAR_IDS = Object.keys(GEARS) as GearId[]

export const DRIVE_PAIR = { x: -3.6, w: 0.5 }

export const SYNCS: Record<SyncId, { x: number; w: number }> = {
  s34: { x: -2.95, w: 0.5 },
  s12: { x: -0.6, w: 0.55 },
  s5R: { x: 1.85, w: 0.5 },
}
export const SYNC_IDS = Object.keys(SYNCS) as SyncId[]
/** 's12' → '12': suffix used by part ids and flow ids (hub-12, sync12, blk12). */
export const syncSuffix = (k: SyncId) => k.slice(1)

/** gear → [synchro, sleeve direction] */
export const GEAR_SYNC: Record<Exclude<Gear, 'N'>, [SyncId, 1 | -1]> = {
  '1': ['s12', 1],
  '2': ['s12', -1],
  '3': ['s34', 1],
  '4': ['s34', -1],
  '5': ['s5R', -1],
  R: ['s5R', 1],
}

export const RATIO: Record<Exclude<Gear, 'N'>, number> = {
  '1': (K * 42) / 15,
  '2': (K * 35) / 22,
  '3': (K * 29) / 28,
  '4': 1,
  '5': (K * 22) / 35,
  R: -(K * 34) / 13,
}

/** Tooth counts shown in the "formula" readout, per gear (main : counter). */
export const TEETH_TEXT: Record<Exclude<Gear, 'N' | '4'>, string> = {
  '1': '42:15',
  '2': '35:22',
  '3': '29:28',
  '5': '22:35',
  R: '34:13',
}

export const TRAVEL = 0.17 // sleeve travel from the neutral position
export const FINAL_DRIVE = 4.1
export const TIRE_C = (Math.PI * (16 * 25.4 + 2 * 205 * 0.55)) / 1000 // 205/55R16, metres

/** Reverse idler position, derived (never hard-coded). */
export const IDLER = (() => {
  const d1 = (M * (34 + Z_IDLER)) / 2
  const d2 = (M * (13 + Z_IDLER)) / 2
  const y = (d2 * d2 - d1 * d1 - A * A) / (2 * A)
  return { y, z: Math.sqrt(d1 * d1 - y * y) }
})()

// ---- model constants (§5) ----
export const MODEL = {
  rpmMin: 800,
  rpmMax: 6000,
  rpmDefault: 1500,
  rpmStep: 50,
  rpmKeyStep: 250,
  clutchPressRate: 9,
  clutchReleaseRate: 5,
  sleeveSpeed: 2.6, // units/s
  sleeveEngageClutch: 0.85,
  blockerPos: 0.5, // sleeve is held here by the blocker ring
  engagedPos: 0.97,
  syncTolerance: 4, // rad/s
  coastRate: 0.25,
  driveRate: 1.4,
  syncRate: 6,
  reverseStopRate: 2.5,
  freeSpinUpRate: 5,
  freeSpinDownRate: 0.6,
  /** visual rotation = real rad/s × this × dt */
  visualFactor: 0.045,
  /** model time = scaled dt × this, so the default 0.5× animation speed matches the prototype */
  timeBase: 2,
  maxStep: 1 / 60,
  animDefault: 0.5,
  highRpm: 5000,
  reverseMovingKmh: 3,
} as const

// ---- geometry dimensions (§2.5) ----
export const DIMS = {
  segments: { shaft: 40, gearBig: 72, ring: 56, small: 10, cone: 64 },
  crank: { r: 0.42, len: 0.5, x: -7.25 },
  flywheel: { r: 2.3, w: 0.28, x: -6.82 },
  ringGear: { teeth: 118, module: 0.042, w: 0.2, bore: 2.25, x: -6.86 },
  flyBolts: { count: 6, r: 0.07, len: 0.08, ringR: 0.7, x: -7.0 },
  pressurePlate: { ri: 0.95, ro: 1.75, w: 0.14, x: -6.44, travel: 0.07 },
  cover: {
    profile: [
      [2.05, -6.66],
      [2.05, -6.5],
      [1.95, -6.36],
      [1.25, -6.16],
      [1.12, -6.12],
    ] as [number, number][],
  },
  fingers: {
    count: 18,
    size: [0.035, 0.62, 0.14] as [number, number, number],
    y: 0.78,
    x: -6.02,
    travel: 0.05,
    tiltFrom: -0.25,
    tiltTo: 0.1,
  },
  releaseBearing: { ri: 0.3, ro: 0.52, w: 0.22, x: -5.55, travel: 0.2 },
  disc: {
    x: -6.6,
    travel: 0.03,
    friction: { ri: 0.55, ro: 1.72, w: 0.08 },
    plate: { ri: 0.2, ro: 0.55, w: 0.1 },
    hub: { r: 0.36, len: 0.3, dx: 0.08 },
    springs: { count: 6, r: 0.07, len: 0.26, ringR: 0.8, x: 0.07 },
  },
  inputShaft: { r: 0.22, len: 3.7, cx: -5.15 },
  dog: { teeth: 28, ra: 0.62, w: 0.1, bore: 0.3, gearOffset: 0.05, inX: -3.3 },
  cone: { r0: 0.3, r1: 0.5, r2: 0.42, len: 0.1 },
  countershaft: { r: 0.26, len: 6.9, cx: -0.6, holes: 6 },
  mainShaft: { r: 0.24, len: 7.9, cx: 0.67 },
  flange: {
    r: 0.72,
    w: 0.14,
    x: 4.45,
    boltR: 0.08,
    boltLen: 0.1,
    boltRing: 0.5,
    boltX: 4.54,
    bolts: 4,
    boltPhase: 0.78,
  },
  idler: { w: 0.42, bore: 0.18, stubR: 0.18, stubLen: 1.3, stubDx: 0.3 },
  hub: {
    profile: [
      [0.24, -0.15],
      [0.62, -0.15],
      [0.62, 0.15],
      [0.24, 0.15],
    ] as [number, number][],
  },
  blocker: {
    profile: [
      [0.5, -0.035],
      [0.64, -0.035],
      [0.66, 0.035],
      [0.52, 0.035],
    ] as [number, number][],
    gap: 0.04,
  },
  sleeve: { ri: 0.64, ro: 0.92, rtop: 0.96, grooveR: 0.84, grooveHalf: 0.07, chamfer: 0.04 },
  fork: {
    ringR: 0.86,
    tube: 0.045,
    arm: [0.1, 1.3, 0.12] as [number, number, number],
    armY: 1.55,
    bridge: [0.18, 0.12] as [number, number],
    bridgeY: 2.22,
    bridgeExtra: 0.16,
    rail: { r: 0.07, len: 7.2, y: 2.3, cx: -0.4 },
    railZ: { s34: 0, s12: -0.5, s5R: 0.5 } as Record<SyncId, number>,
  },
  bearings: [
    { id: 'bearing-in', shaft: 'input', ri: 0.22, x: -4.45 },
    { id: 'bearing-cs-front', shaft: 'counter', ri: 0.26, x: -4.45 },
    { id: 'bearing-cs-rear', shaft: 'counter', ri: 0.26, x: 3.3 },
    { id: 'bearing-main', shaft: 'main', ri: 0.24, x: 3.55 },
  ] as const,
  case: {
    outer: { w: 4.9, h: 7.3, r: 1.5, y0: -4.55 },
    inner: { w: 4.7, h: 7.1, r: 1.4, y0: -4.45 },
    xFrom: -4.45,
    length: 8.0,
    cover: { w: 0.12, xFront: -4.45, xBack: 3.55 },
    covers: { mainHole: 0.3, csHole: 0.34 },
    bell: [
      [0.4, -4.45],
      [2.5, -4.45],
      [2.75, -5.0],
      [2.95, -6.4],
      [2.95, -7.0],
      [2.85, -7.0],
      [2.85, -6.4],
      [2.65, -5.0],
      [2.4, -4.6],
    ] as [number, number][],
  },
} as const

export const VIEWS = [
  { id: 'overview', position: [-0.4, 5.2, 17.5], target: [-1.6, -1.1, 0] },
  { id: 'synchro', position: [1.6, 2.6, 6.4], target: [-0.6, 0.1, 0] },
  { id: 'clutch', position: [-3.2, 2.2, 6.2], target: [-6.3, -0.2, 0] },
  { id: 'reverse', position: [5.8, 0.8, 5.0], target: [2.4, -1.3, 0.8] },
  { id: 'top', position: [-1.0, 13, 3.0], target: [-1.0, -1.2, 0] },
  // tour only: zoomed inside the 1-2 synchro (not offered as a view button)
  { id: 'synchro-inside', position: [-0.2, 1.1, 2.2], target: [-0.75, 0.55, 0], tourOnly: true },
] as const

/** Exploded view (manual-gearbox.md §4): world-space offsets per group of parts. */
export const EXPLODE = {
  countershaft: [0, -1.6, 0],
  case: [0, 0, -3.5],
  clutch: [-1.8, 0, 0],
  fork: [0, 1.2, 0],
  idler: [0, 0, 1.2],
  /** main-shaft parts spread along x by `1 + factor` around `fromX` */
  spread: { factor: 0.25, fromX: -0.6 },
} as const

/** Sound (manual-gearbox.md §11). */
export const AUDIO = {
  whineGain: 0.02,
  /** output speed (rad/s) at which the whine reaches full gain */
  whineFullW: 60,
  reverseGainFactor: 4,
} as const

/** Power-path tubes start at the crankshaft end and finish at the output flange. */
export const FLOW_TUBE = { startX: -7.0, endX: 4.45 } as const
