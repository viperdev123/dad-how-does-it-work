// Single source of truth for the mechanical watch (docs/mechanisms/mechanical-watch.md). Pure data and
// a little layout geometry: no three.js.
// Scene units: 1 unit = 10 mm. The dial is in the XY plane and faces +Z, 12 o'clock is +Y, 3 o'clock
// (the crown) is +X. The cutaway plane is z = 0 and the camera on the +Z side looks into the section.

export const UNIT_MM = 10

const TAU = Math.PI * 2
export const deg = (d: number) => (d * Math.PI) / 180
export type V2 = readonly [number, number]

const polar = (c: V2, d: number, a: number): V2 => [c[0] + d * Math.cos(a), c[1] + d * Math.sin(a)]

// ---------- the gear train: teeth and modules ----------

/** Tooth counts. A wheel and the pinion on the same arbor turn together. */
export const TEETH = {
  barrel: 80,
  centrePinion: 10,
  centre: 64,
  thirdPinion: 8,
  third: 60,
  fourthPinion: 8,
  fourth: 96,
  escapePinion: 6,
  escape: 15,
  cannon: 10,
  minuteWheel: 40,
  minutePinion: 10,
  hourWheel: 30,
  ratchet: 60,
  crownWheel: 36,
  windingPinion: 12,
} as const

/** Gear module (mm / 10) of each meshing pair. */
export const MODULE = {
  barrel: 0.015,
  centre: 0.016,
  third: 0.0145,
  fourth: 0.0094,
  cannon: 0.0125,
  hour: 0.015625,
  winding: 0.0125,
  /** the winding pinion on the stem against the face teeth of the crown wheel */
  face: 0.008,
} as const

export const pitchDist = (m: number, z1: number, z2: number) => (m * (z1 + z2)) / 2

/** Beat rate: 28,800 half-oscillations per hour = 8 per second = a 4 Hz balance. */
export const BEAT = { vph: 28800, perSecond: 8, hz: 4 } as const

/** The escape wheel moves half a tooth pitch per beat. */
export const ESC = {
  teeth: TEETH.escape,
  stepRad: TAU / (2 * TEETH.escape),
  /** tip and root radius of the wheel */
  rTip: 0.17,
  rRoot: 0.115,
  /** angle of the escape wheel after beat 0, tuned so the pallets rest against its teeth */
  phase0: deg(2),
  /** the balance angle (±) in which the impulse jewel is in the fork slot */
  zoneRad: deg(34),
  /** below this amplitude (× zone) the watch cannot keep going and stops */
  stallFactor: 1.05,
  restartFactor: 1.1,
} as const

// ---------- main plate layout ----------

export const MOVEMENT_R = 1.5

/** Lever escapement: the stones sit 2.5 tooth pitches apart as seen from the escape wheel. */
export const LEVER = {
  halfSpan: (2.5 * TAU) / ESC.teeth / 2,
  /** direction from the escape wheel towards the fork pivot, and onwards to the balance */
  axisAngle: deg(45),
  /** fork pivot to balance axis */
  dFB: 0.5,
  /** radius of the impulse jewel on the roller */
  jewelR: 0.1,
  /** fork pivot to the middle of the slot */
  leverLen: 0.4,
}
/** Escape wheel to fork pivot: the stones are perpendicular to the lines to both pivots. */
export const D_EF = ESC.rTip / Math.cos(LEVER.halfSpan)
/** fork pivot to a pallet stone */
export const STONE_ARM = ESC.rTip * Math.tan(LEVER.halfSpan)

const dist = {
  barrel: pitchDist(MODULE.barrel, TEETH.barrel, TEETH.centrePinion),
  centre: pitchDist(MODULE.centre, TEETH.centre, TEETH.thirdPinion),
  third: pitchDist(MODULE.third, TEETH.third, TEETH.fourthPinion),
  fourth: pitchDist(MODULE.fourth, TEETH.fourth, TEETH.escapePinion),
  minute: pitchDist(MODULE.cannon, TEETH.cannon, TEETH.minuteWheel),
  hour: pitchDist(MODULE.hour, TEETH.minutePinion, TEETH.hourWheel),
  winding: pitchDist(MODULE.winding, TEETH.ratchet, TEETH.crownWheel),
}

const C: V2 = [0, 0]
const FOURTH: V2 = [0, -0.85]
/** the third wheel: dist.centre from the centre and dist.third from the fourth, on the left */
function third(): V2 {
  const d = Math.hypot(FOURTH[0] - C[0], FOURTH[1] - C[1])
  const a = (dist.centre ** 2 - dist.third ** 2 + d ** 2) / (2 * d)
  const h = Math.sqrt(dist.centre ** 2 - a ** 2)
  const ex = (FOURTH[0] - C[0]) / d
  const ey = (FOURTH[1] - C[1]) / d
  return [C[0] + a * ex + h * ey, C[1] + a * ey - h * ex]
}
const BARREL = polar(C, dist.barrel, deg(40))
const ESCAPE = polar(FOURTH, dist.fourth, deg(-30))
const FORK = polar(ESCAPE, D_EF, LEVER.axisAngle)
const BALANCE = polar(FORK, LEVER.dFB, LEVER.axisAngle)

/** Pivot (arbor) positions in the XY plane. */
export const POS = {
  centre: C,
  barrel: BARREL,
  third: third(),
  fourth: FOURTH,
  escape: ESCAPE,
  fork: FORK,
  balance: BALANCE,
  /** the crown wheel sits on the 3 o'clock line, so the stem can reach its face teeth */
  crownWheel: [BARREL[0] + Math.sqrt(dist.winding ** 2 - BARREL[1] ** 2), 0] as V2,
  /** the minute wheel arbor of the motion works */
  minuteWheel: polar(C, dist.minute, deg(200)),
} as const

/** Distances between the pivots that must equal the pitch distances (checked by the tests). */
export const MESH_DIST = dist

// ---------- height layers (z) ----------

export const Z = {
  plate: [-0.6, -0.54],
  pivotBottom: -0.58,
  barrelDrum: [-0.54, -0.38],
  barrelTeeth: [-0.5, -0.42],
  centre: [-0.34, -0.3],
  third: [-0.26, -0.22],
  fourth: [-0.18, -0.14],
  /** escape wheel, pallet fork and roller table share one plane */
  escape: [-0.12, -0.095],
  balanceRim: [-0.085, -0.055],
  hairspring: [-0.05, -0.044],
  bridge: [-0.04, 0],
  ratchet: [0.01, 0.05],
  minuteWheel: [0.02, 0.06],
  hourWheel: [0.09, 0.13],
  dial: [0.2, 0.236],
  hourHand: [0.272, 0.288],
  minuteHand: [0.312, 0.328],
  secondsHand: [0.352, 0.364],
  /** axis of the winding stem, above the crown teeth */
  stem: 0.126,
} as const

// ---------- parts ----------

export const ARBOR = { r: 0.014, seg: 12 }

export const BARREL_D = {
  /** inner radius of the drum wall and of the open face */
  wallIn: 0.53,
  wallOut: 0.572,
  teethBore: 0.5,
  floor: 0.012,
  hubR: 0.05,
  /** the toothed ring; the teeth follow MODULE.barrel */
  bevel: 0.004,
}

export const SPRING = {
  coreR: 0.036,
  wallR: 0.525,
  pitch: 0.021,
  thick: 0.008,
  z: [-0.525, -0.455],
  /** strip length in turns, and turns on the arbor at 0 % / 100 % wound */
  turns: 16,
  arborMin: 3,
  arborMax: 13,
  perTurn: 36,
  transition: 1.1,
}

export const WIND = {
  /** the barrel turns this much per second while the crown is held */
  turnsPerSecond: 0.5,
  /** a full spring: barrel turns. The barrel runs 8 hours per turn, so 5 turns = 40 hours */
  fullTurns: 5,
  startTurns: 3.5,
}

export const AMP = {
  /** balance amplitude, rad, at an empty and a full spring */
  min: deg(200),
  max: deg(300),
  /** amplitude follows its target at this rate, 1/s */
  rate: 1.2,
  /** the spring is "empty" below this fraction of full */
  emptyBelow: 0.02,
}

export const TORQUE = { floor: 0.25, span: 0.75 }

/** Time scale options (model seconds per real second) and when the fast motion blurs. */
export const SPEEDS = ['0.02', '0.25', '1', '60', '600'] as const
export const SPEED_DEFAULT = '1'
export const BLUR = { from: 3, to: 12 }

export const START_CLOCK = 10 * 3600 + 8 * 60 + 36

export const GEAR_SEG = { bevel: 0.004, bore: 0.026 }

export const PLATE = { r: MOVEMENT_R, bevel: 0.012, holeR: 0.03 }

/** Bridges: circles joined by hulls. `screw` / `jewel` put a screw or a jewel at that node. */
interface BridgeNode {
  p: V2
  r: number
  screw?: boolean
  jewel?: boolean
}
interface BridgeDef {
  nodes: BridgeNode[]
  links: [number, number][]
}
const barrelTip = polar(BARREL, 0.62, deg(118))
const cockTip: V2 = [1.27, -0.2]
export const BRIDGES: Record<string, BridgeDef> = {
  'barrel-bridge': {
    nodes: [
      { p: POS.barrel, r: 0.17, jewel: true },
      { p: barrelTip, r: 0.12, screw: true },
      { p: polar(POS.barrel, 0.5, deg(-5)), r: 0.1, screw: true },
    ],
    links: [
      [0, 1],
      [0, 2],
    ],
  },
  'train-bridge': {
    nodes: [
      { p: POS.third, r: 0.15, jewel: true },
      { p: POS.centre, r: 0.15, jewel: true },
      { p: POS.fourth, r: 0.15, jewel: true },
      { p: polar(POS.third, 0.36, deg(205)), r: 0.1, screw: true },
      { p: polar(POS.fourth, 0.3, deg(210)), r: 0.1, screw: true },
      { p: polar(POS.centre, 0.31, deg(100)), r: 0.09, screw: true },
    ],
    links: [
      [0, 1],
      [0, 2],
      [0, 3],
      [2, 4],
      [1, 5],
    ],
  },
  'pallet-bridge': {
    nodes: [
      { p: POS.escape, r: 0.12, jewel: true },
      { p: POS.fork, r: 0.12, jewel: true },
      { p: polar(POS.escape, 0.22, deg(-85)), r: 0.085, screw: true },
      { p: polar(POS.fork, 0.2, deg(5)), r: 0.085, screw: true },
    ],
    links: [
      [0, 1],
      [0, 2],
      [1, 3],
    ],
  },
  'balance-cock': {
    nodes: [
      { p: POS.balance, r: 0.17, jewel: true },
      { p: cockTip, r: 0.1, screw: true },
      { p: polar(POS.balance, 0.4, deg(-100)), r: 0.1, screw: true },
    ],
    links: [
      [0, 1],
      [0, 2],
    ],
  },
}

export const JEWEL = { r: 0.052, hole: 0.019, h: 0.022, seg: 24 }
export const SCREW = { r: 0.034, h: 0.016, seg: 16 }

export const RATCHET = {
  bore: 0.02,
  arborTop: 0.075,
  arborR: 0.022,
  windows: 5,
  windowR: 0.105,
  windowAt: 0.215,
}
export const CROWN_WHEEL = {
  bore: 0.025,
  faceTeeth: TEETH.crownWheel,
  faceR: 0.144,
  faceH: 0.022,
  faceW: 0.014,
}
export const STEM = {
  r: 0.03,
  /** x range of the stem: from the winding pinion out to the crown */
  x: [POS.crownWheel[0] + CROWN_WHEEL.faceR - 0.06, 2.12] as const,
  pinionLen: 0.09,
}
export const CROWN = {
  x: [2.0, 2.4] as const,
  r: 0.3,
  flutes: 24,
  fluteW: 0.03,
  fluteH: 0.02,
}

export const MOTION = {
  boreHour: 0.05,
  cannonTube: [0, 0.335] as const,
  cannonTubeR: 0.04,
  pipe: [0.13, 0.29] as const,
  pipeR: 0.07,
  stud: [0, 0.14] as const,
  studR: 0.012,
}

/** Escape wheel and pallet fork details (local to the fork: +x points from the pivot to the escape wheel). */
export const FORK_D = {
  hubR: 0.045,
  armW: 0.034,
  leverW0: 0.036,
  leverW1: 0.03,
  slot: 0.028,
  horn: 0.07,
  hornW: 0.02,
  /** radius at which the stone centres sit on the escape wheel, and their size */
  stoneR: 0.18,
  stoneLen: 0.03,
  stoneW: 0.018,
  /** keeps the stone clear of the wheel by this much when it is "out" */
  bevel: 0.006,
}
export const ESC_D = {
  /** tooth profile in degrees: back root, back tip, front tip, face foot */
  back: 11,
  tipBack: 2.2,
  tipFront: 1.8,
  face: 4,
  windows: 5,
  windowR: 0.026,
  windowAt: 0.071,
  bore: 0.014,
}

export const BALANCE_D = {
  rimR: 0.33,
  rimTube: 0.02,
  arms: 3,
  armW: 0.034,
  hubR: 0.05,
  screws: 16,
  screwR: 0.016,
  screwH: 0.03,
  rollerR: 0.118,
  rollerZ: [-0.15, -0.125] as const,
  jewelZ: [-0.14, -0.088] as const,
  jewelHalfW: 0.012,
  staffR: 0.014,
  /** at rest the impulse jewel faces the fork pivot */
  restAngle: Math.atan2(POS.fork[1] - POS.balance[1], POS.fork[0] - POS.balance[0]),
}

export const HAIR = {
  turns: 13,
  r0: 0.045,
  r1: 0.205,
  perTurn: 28,
  halfW: 0.0035,
  /** where the outer end is pinned (angle round the balance axis) */
  stud: deg(-100),
}

export const CASE = {
  outerR: 2,
  innerR: 1.62,
  bottomZ: -0.8,
  floorZ: -0.66,
  topZ: 0.52,
  seatZ: 0.4,
  bezelR: 1.56,
  round: 0.05,
  seg: 96,
  lug: { x: 0.9, y: 2.12, w: 0.3, len: 0.8, h: 0.56, z: -0.12, r: 0.1 },
}

export const CRYSTAL = {
  opacity: 0.08,
  r: 1.58,
  edgeZ: 0.4,
  topZ: 0.58,
  thick: 0.04,
  rim: 1.54,
  seg: 72,
}

export const DIAL_D = {
  r: 1.6,
  hole: 0.075,
  pin: 0.02,
  bevel: 0.006,
  marker: { r: 1.38, len: 0.2, w: 0.07, h: 0.012, count: 12 },
  tick: { r: 1.55, len: 0.07, w: 0.012, h: 0.006, count: 60 },
  sub: { r: 0.34, tickR: 0.27, tickLen: 0.045, tickW: 0.01, count: 12, recess: 0.0015 },
}

export const HANDS = {
  hour: { len: 0.82, w: 0.11, tail: 0.16, hub: 0.07 },
  minute: { len: 1.32, w: 0.08, tail: 0.2, hub: 0.05 },
  seconds: { len: 0.31, w: 0.016, tail: 0.1, hub: 0.032 },
  bevel: 0.003,
}

/** Part tints (paint role): the dial is cream, the seconds hand red, the jewels ruby. */
export const TINT = { dial: 0x1f2d4a, ruby: 0xc0143c, subdial: 0x2b3d63 }

export const SEG = { round: 40, small: 14 }

/** Exploded view offsets. */
export const EXPLODE: Record<string, readonly [number, number, number]> = {
  crystal: [0, 0, 2.6],
  dial: [0, 0, 1.9],
  'hour-hand': [0, 0, 2.2],
  'minute-hand': [0, 0, 2.5],
  'seconds-hand': [0, 0, 2.8],
  'cannon-pinion': [0, 0, 1.2],
  'minute-wheel': [0, 0, 1.2],
  'hour-wheel': [0, 0, 1.4],
  'crown-wheel': [0, 0, 1.05],
  'ratchet-wheel': [0, 0, 1.05],
  stem: [0.6, 0, 1.0],
  crown: [1.1, 0, 1.0],
  'barrel-bridge': [0, 0, 0.8],
  'train-bridge': [0, 0, 0.8],
  'pallet-bridge': [0, 0, 0.8],
  'balance-cock': [0, 0, 0.8],
  screws: [0, 0, 0.9],
  hairspring: [0, 0, 0.55],
  'balance-wheel': [0, 0, 0.35],
  'pallet-fork': [0, 0, 0.1],
  'escape-wheel': [0, 0, 0.1],
  'fourth-wheel': [0, 0, -0.1],
  'third-wheel': [0, 0, -0.3],
  'centre-wheel': [0, 0, -0.5],
  mainspring: [0, 0, -0.55],
  barrel: [0, 0, -0.7],
  jewels: [0, 0, -0.9],
  'main-plate': [0, 0, -1.4],
  case: [0, 0, -2.2],
}

export const AUDIO = { maxTicksPerFrame: 3, windClicksPerTurn: TEETH.ratchet }

export const VIEWS = [
  { id: 'face', position: [0, 0, 8.2], target: [0, 0, 0] },
  { id: 'overview', position: [3.8, -3.7, 6.9], target: [0.1, -0.05, 0] },
  { id: 'barrel', position: [1.6, 1.0, 3.6], target: [0.55, 0.4, -0.2] },
  { id: 'train', position: [0.3, -0.7, 5.6], target: [0, -0.35, -0.2] },
  { id: 'escapement', position: [0.85, -1.28, 1.45], target: [0.6, -0.93, -0.1] },
  { id: 'balance', position: [1.45, -1.0, 2.3], target: [0.9, -0.6, -0.06] },
  { id: 'motion', position: [0.9, 0.3, 2.9], target: [0.05, 0, 0.1] },
  { id: 'winding', position: [3.5, -1.6, 3.9], target: [1.4, 0, 0.05] },
] as const

/** Tour: the state each step starts from (a steady, half-wound watch). */
export const TOUR = { turns: 3.5, clock: START_CLOCK }
