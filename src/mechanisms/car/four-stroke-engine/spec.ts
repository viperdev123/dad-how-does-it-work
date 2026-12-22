// Single source of truth for the four-stroke engine (docs/mechanisms/four-stroke-engine.md). Pure data: no three.js.
// Scene units: 1 unit = 40 mm (bore 80 mm, stroke 88 mm). The crankshaft axis is Z through the origin,
// the cylinder axis is +Y, the camera looks from +Z. The belt, flywheel and pulleys are on the −Z side.
import { camNose } from './geom'

export const UNIT_MM = 40
export const UNIT_M = UNIT_MM / 1000

/** Cylinder, crank and rod (scene units). */
export const ENGINE = {
  bore: 2,
  crankR: 1.1,
  rodLen: 3.7,
  /** wrist pin centre → piston crown */
  pinToCrown: 0.85,
  compressionRatio: 10,
} as const

export const STROKE = ENGINE.crankR * 2
export const AREA = Math.PI * (ENGINE.bore / 2) ** 2
export const DISPLACEMENT = AREA * STROKE
export const CLEARANCE_VOL = DISPLACEMENT / (ENGINE.compressionRatio - 1)
export const CLEARANCE_H = STROKE / (ENGINE.compressionRatio - 1)
/** wrist pin height at top dead centre */
export const PIN_TDC_Y = ENGINE.crankR + ENGINE.rodLen
/** top of the block = the crown at TDC */
export const DECK_Y = PIN_TDC_Y + ENGINE.pinToCrown
/** the flat roof of the combustion chamber */
export const ROOF_Y = DECK_Y + CLEARANCE_H

/** The four strokes, in order, each 180° of crank angle: the cycle is 720°. */
export const STROKES = ['intake', 'compression', 'power', 'exhaust'] as const
export type StrokeId = (typeof STROKES)[number]
export const STROKE_DEG = 180
export const CYCLE_DEG = 720

/** Valve timing in crank degrees (0° = TDC at the start of the intake stroke). */
export const TIMING = {
  /** intake opens 10° before TDC and closes 40° after BDC */
  intake: { open: 710, duration: 230 },
  /** exhaust opens 40° before BDC and closes 10° after TDC */
  exhaust: { open: 500, duration: 230 },
  /** spark 25° before TDC of the power stroke */
  spark: 335,
  sparkDur: 6,
} as const

/** Gas model (docs §2). Pressures in Pa, temperatures in K. */
export const GAS = {
  pAtm: 101325,
  /** manifold pressure with the throttle shut, as a fraction of atmospheric */
  mapIdle: 0.3,
  /** exhaust back pressure */
  pExhaust: 116000,
  /** crankcase pressure on the underside of the piston */
  pCrankcase: 101325,
  gamma: 1.28,
  /** Wiebe burn: mass fraction = 1 − exp(−a·x^(m+1)) */
  wiebeA: 5,
  wiebeM: 2,
  burnDur: 50,
  /** heat released relative to the charge energy: Q·(γ−1) / (p·V) at intake close */
  heatRatio: 5.0,
  tIntake: 330,
  /** how fast the pressure falls after the exhaust valve opens (crank degrees) */
  blowdownTau: 14,
  /** intake suction dip, fraction of manifold pressure */
  intakeDip: 0.08,
  /** half-width of the intake/exhaust pressure hand-over around the valve opening (deg) */
  overlapRamp: 20,
} as const

/** Cam lobes. Base circle, lift and duration are the design inputs; the nose follows from them. */
export const CAM = (() => {
  const base = 0.45
  const lift = 0.3
  const half = (TIMING.intake.duration / 2 / 2) * (Math.PI / 180)
  const { c, rn } = camNose(base, lift, half)
  return { base, lift, half, noseDist: c, noseR: rn, width: 0.5 }
})()

/** Timing belt drive: teeth counts give the 2:1 ratio. */
export const BELT = {
  pitch: 0.17,
  crankTeeth: 10,
  camTeeth: 20,
  width: 0.45,
  thick: 0.05,
  toothH: 0.05,
  toothW: 0.07,
  /** plane of the belt (behind the flywheel) */
  z: -3.9,
  flange: 0.1,
  flangeT: 0.06,
} as const
export const pulleyR = (teeth: number) => (teeth * BELT.pitch) / (2 * Math.PI)
export const CRANK_PULLEY_R = pulleyR(BELT.crankTeeth)
export const CAM_PULLEY_R = pulleyR(BELT.camTeeth)

export const MODEL = {
  maxStep: 1 / 120,
  /** model time = scaled dt × timeBase, so the default animation speed 0.5× is the base rate */
  timeBase: 2,
  /** on-screen crank speed = real speed × this, otherwise it would be a blur */
  visualFactor: 0.025,
  animDefault: 0.5,
  rpmMin: 400,
  rpmMax: 6000,
  rpmDefault: 1200,
  rpmKeyStep: 200,
  throttleDefault: 60,
  throttleKeyStep: 10,
  /** the plate is never fully shut, like a real idle gap (fraction of full opening) */
  throttleIdleGap: 0.08,
  startAngle: 20,
  /** the table of the closed part of the cycle, degrees per entry */
  tableStep: 0.25,
  maxQueuedStroke: 3,
} as const

/** Real-world conversion for the torque and power readouts. */
export const PHYS = {
  boreM: ENGINE.bore * UNIT_M,
  strokeM: STROKE * UNIT_M,
  /** friction mean effective pressure, Pa (the readouts show brake torque) */
  fmep: 90000,
} as const

export const VALVE = {
  x: 0.58,
  seatR: 0.4,
  headR: 0.37,
  stemR: 0.07,
  stemLen: 2.56,
  guideTop: 7.25,
  /** spring: bottom at the guide, top under the retainer (valve closed) */
  retainerY: 8.15,
  retainerR: 0.3,
  retainerT: 0.1,
  springR: 0.26,
  springWire: 0.035,
  springCoils: 7,
  bucketR: 0.3,
  bucketH: 0.3,
} as const
/** height of the cam axis above the roof: stem tip + bucket + base circle */
export const CAM_Y = ROOF_Y + VALVE.stemLen + VALVE.bucketH + CAM.base

export const DIMS = {
  case: {
    halfW: 2.45,
    wall: 0.3,
    bottom: -2.8,
    top: 2.4,
    innerTop: 2.05,
    opening: 1.1,
    halfD: 1.7,
    plate: 0.3,
    round: 1.3,
    bevel: 0.08,
    bossR: 0.78,
    bossLen: 0.55,
  },
  barrel: {
    y0: 2.4,
    ro: 1.4,
    flangeR: 1.9,
    flangeH: 0.35,
    finR: 1.75,
    finT: 0.12,
    finPitch: 0.4,
    finY0: 3.0,
  },
  head: { y1: 7.0, ro: 1.6, finR: 1.8, finT: 0.1, finPitch: 0.3, finY0: 6.0, guideR: 0.17 },
  cover: {
    halfW: 1.95,
    y0: 7.0,
    y1: 10.6,
    wall: 0.25,
    halfD: 1.3,
    plate: 0.25,
    round: 0.5,
    bevel: 0.06,
  },
  piston: {
    r: 0.985,
    crownT: 0.35,
    skirtBelow: 0.55,
    wall: 0.16,
    rings: [0.62, 0.5, 0.38],
    ringT: 0.05,
    ringR: 1.0,
    pinR: 0.2,
    pinLen: 1.85,
  },
  rod: {
    bigR: 0.62,
    bigHole: 0.36,
    smallR: 0.34,
    smallHole: 0.2,
    /** beam half-width at the big end and at the small end */
    beam: [0.3, 0.17],
    beamStart: 0.45,
    beamEnd: 0.3,
    beamDepth: 0.36,
    eye: 0.6,
    shellR: 0.345,
    shellLen: 0.5,
    bevel: 0.04,
  },
  crank: {
    journalR: 0.45,
    pinR: 0.34,
    pinHalf: 0.62,
    webIn: 0.4,
    webOut: 0.62,
    lobeR: 0.52,
    hubR: 0.68,
    cwR: 1.7,
    cwSpan: 75,
    frontEnd: 1.55,
    backEnd: -3.3,
    noseR: 0.2,
    noseEnd: -4.2,
  },
  flywheel: { r: 2.0, z: -2.95, thick: 0.6, hubR: 0.7, rimR: 1.55, rimT: 0.2, markR: 1.9 },
  pulley: { markR: 0.82 },
  camshaft: { shaftR: 0.2, z0: -4.3, z1: 1.3, journalR: 0.26, journalZ: 0.95 },
  throttle: {
    x0: -3.9,
    x1: -3.1,
    ro: 0.5,
    flangeR: 0.62,
    flangeT: 0.12,
    ri: 0.4,
    plateR: 0.38,
    plateT: 0.04,
    shaftR: 0.05,
  },
  intake: {
    r: 0.33,
    bend: 0.4,
    flangeR: 0.55,
    flangeT: 0.12,
    points: [
      [-VALVE.x, ROOF_Y + 0.03],
      [-VALVE.x, 6.66],
      [-3.1, 6.66],
    ],
  },
  filter: { x0: -6.3, x1: -3.9, y: 6.66, h: 1.9, d: 2.0, round: 0.25, inset: 0.18 },
  injector: { x: -2.1, bodyR: 0.17, len: 1.1 },
  exhaust: {
    r: 0.33,
    bend: 0.4,
    points: [
      [VALVE.x, ROOF_Y + 0.03],
      [VALVE.x, 6.66],
      [3.1, 6.66],
      [3.1, 3.0],
      [3.7, 3.0],
    ],
    muffler: { x0: 3.7, x1: 7.6, y: 3.0, r: 0.95 },
  },
  plug: {
    x: 0,
    threadR: 0.14,
    hexR: 0.21,
    hexH: 0.28,
    ceramicR: 0.115,
    ceramicTop: 8.1,
    terminalR: 0.06,
    terminalTop: 8.28,
    electrode: 0.06,
  },
  gas: { r: 0.965 },
} as const

/** Timing marks and visual finishing. */
export const FINISH = {
  segRound: 56,
  segSmall: 20,
  segTube: 12,
  fillet: 0.08,
  filletSeg: 4,
  tooth: 0.16,
  /** how much of the belt teeth the instanced mesh draws (teeth are spaced by the belt pitch) */
  beltPerCircle: 160,
  /** overlap of a shell plate into the wall ring, to avoid a seam */
  plateLap: 0.01,
} as const

/** Colours the changing gas can take. */
export const GAS_COLORS = {
  fresh: 0x6fb2ff,
  burnt: 0xff7a1c,
  exhaust: 0x8f949b,
} as const
export const SPARK_COLOR = 0xbfe6ff

export const AUDIO = { loadMin: 0.15 } as const

/** Exploded view: world-space offset per part. */
export const EXPLODE: Record<string, [number, number, number]> = {
  'cam-cover': [0, 4.2, 0],
  'intake-camshaft': [-1.2, 4.2, 0],
  'exhaust-camshaft': [1.2, 4.2, 0],
  'intake-valve': [-1.0, 2.2, 0],
  'exhaust-valve': [1.0, 2.2, 0],
  'spark-plug': [0, 3.2, 0],
  'cylinder-head': [0, 1.8, 0],
  'combustion-gas': [0, 1.0, 0],
  cylinder: [0, 0.3, 0],
  'piston-rings': [2.6, 1.2, 0],
  piston: [0, -0.4, 0],
  'connecting-rod': [0, -1.6, 0],
  crankshaft: [0, -3.2, 0],
  'engine-block': [0, -3.6, 0],
  flywheel: [0, -3.2, -3.2],
  'crank-sprocket': [0, -3.2, -5.2],
  'timing-belt': [0, 0, -5.2],
  'intake-manifold': [-1.6, 0.5, 0],
  'throttle-body': [-2.2, 0.5, 0],
  'air-filter': [-3.2, 0.5, 0],
  'fuel-injector': [-1.4, 2.0, 0],
  'exhaust-pipe': [2.4, 0.5, 0],
}

export const VIEWS = [
  { id: 'overview', position: [0.6, 3.8, 27], target: [0.6, 3.6, 0] },
  { id: 'cylinder', position: [0, 5.4, 15.5], target: [0, 5.4, 0] },
  { id: 'valvetrain', position: [0, 8.4, 10], target: [0, 8.2, 0] },
  { id: 'crank', position: [0, -0.2, 11.5], target: [0, -0.2, 0] },
  { id: 'timing', position: [8, 5, -29], target: [0, 3.8, -3.9] },
  { id: 'side', position: [21, 5.5, 10], target: [1.2, 3.4, -1] },
] as const

/** Tour: crank angles each stroke step starts from, and the engine settings it uses. */
export const TOUR = {
  rpm: 500,
  rpmFast: 1500,
  throttle: 85,
  throttleLow: 25,
  sparkLead: 15,
} as const

/** Profiles and small shape numbers used by build.ts. */
export const SHAPE = {
  /** valve (r, y) from the head face upwards */
  valve: [
    [0, 0],
    [0.34, 0],
    [0.37, 0.04],
    [0.35, 0.1],
    [0.2, 0.2],
    [0.08, 0.34],
    [0.07, 0.42],
    [0.07, VALVE.stemLen],
    [0, VALVE.stemLen],
  ],
  /** crank web outline: samples around the full turn */
  webSamples: 180,
  webDepth: 0.22,
  webBevel: 0.03,
  /** flywheel (r, z) from the middle plane */
  flywheel: [
    [0.35, -0.3],
    [0.8, -0.3],
    [0.9, -0.1],
    [1.5, -0.1],
    [1.55, -0.3],
    [2.0, -0.3],
    [2.0, 0.3],
    [1.55, 0.3],
    [1.5, 0.1],
    [0.9, 0.1],
    [0.8, 0.3],
    [0.35, 0.3],
    [0.35, -0.3],
  ],
  ceramic: [
    [0.115, 0],
    [0.115, 0.12],
    [0.14, 0.15],
    [0.14, 0.2],
    [0.115, 0.23],
    [0.115, 0.35],
    [0.14, 0.38],
    [0.14, 0.43],
    [0.115, 0.46],
    [0.115, 0.82],
  ],
  mark: { w: 0.07, h: 0.16, t: 0.03, color: 0xffd21f },
  gasSegments: 40,
  sparkR: 0.09,
  muffler: { cap: 0.22, tailR: 0.2, tailLen: 0.7 },
  finRound: 0.03,
} as const
