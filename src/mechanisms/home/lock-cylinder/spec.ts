// Single source of truth for the lock cylinder (docs/mechanisms/lock-cylinder.md). Pure data: no three.js.
// Scene units: 1 unit = 10 mm. The cylinder axis is X, the key goes in toward +X from the face at
// x = PLUG.xFront, Y is up and the cutaway plane is z = 0, so the camera on the +Z side looks into the section.

export const UNIT_MM = 10

/** The plug: the round core that turns when the key is right. */
export const PLUG = {
  r: 0.78,
  xFront: -0.15,
  xEnd: 3.62,
  tailR: 0.45,
  tailEnd: 4.1,
  chamfer: 0.06,
  /** bore of the housing (a hair bigger than the plug: this gap is the shear line) */
  bore: 0.8,
} as const

/** Height of the shear line above the axis: the top of the plug. */
export const SHEAR_Y = PLUG.r

export const KEYWAY = {
  x: [-0.25, 3.15] as [number, number],
  y: [-0.55, 0.5] as [number, number],
  halfW: 0.09,
  round: 0.03,
} as const

export const HOUSING = {
  collar: { r: 2.05, x: [-0.15, 0.12] as [number, number] },
  r: 1.85,
  xBack: 3.62,
  chamberTop: 1.66,
  chamberR: 0.15,
  /** corner rounding of the lathe profile */
  fillet: 0.1,
} as const

/** The five pin stacks. Lengths are `keyMin + code × step`. */
export const PINS = {
  count: 5,
  x: [0.45, 0.95, 1.45, 1.95, 2.45] as readonly number[],
  r: 0.125,
  holeR: 0.15,
  /** the lock's own code: how many steps long each key pin is above the shortest */
  code: [3, 1, 4, 0, 2] as readonly number[],
  step: 0.06,
  cMax: 5,
  keyMin: 0.3,
  driverLen: 0.38,
  /** a pin counts as lined up when its gap at the shear line is within this many steps */
  tolSteps: 0.3,
  /** how far the bore of each plug hole sits off the housing bore (mm / 10): the bigger, the earlier it binds */
  bindOffset: [0.012, 0.031, 0.004, 0.022, 0.017] as readonly number[],
  tipLen: 0.1,
} as const

export const TOL = PINS.tolSteps * PINS.step
/** top of a blade with no cut */
export const BLADE_TOP_Y = SHEAR_Y - PINS.keyMin
/** key pins hang down to here when nothing lifts them */
export const REST_Y = BLADE_TOP_Y - (PINS.cMax + 1) * PINS.step

export const SPRING = {
  r: 0.095,
  wire: 0.017,
  turns: 7,
  /** length when relaxed (it is always a little compressed) */
  free: 0.9,
  /** shortest it can get: coil bound */
  solid: 0.2,
} as const

/** Cuts in steps (0 = uncut). `worn` is the right key rubbed down; `wrong` was cut for another lock. */
export const KEYS = {
  correct: [3, 1, 4, 0, 2],
  worn: [2.55, 0.8, 3.5, 0, 1.9],
  wrong: [3, 4, 2, 1, 5],
} as const satisfies Record<string, readonly number[]>
export type KeyId = keyof typeof KEYS
export const KEY_IDS = Object.keys(KEYS) as KeyId[]

export const KEY = {
  length: 3.1,
  bottomY: -0.45,
  thick: 0.12,
  /** blade tip chamfer: the top edge climbs from REST_Y over this length */
  tipRamp: 0.25,
  /** the flat bottom of each cut is this wide (half) */
  flatHalf: 0.07,
  /** tip when fully out of the lock */
  tipOut: -1.0,
  bow: { len: 1.5, gap: 0.1, halfH: 0.62, thick: 0.2, hole: 0.2, round: 0.42 },
  shoulder: { len: 0.12, halfH: 0.62 },
  bevel: 0.025,
} as const
export const KEY_TIP_FULL = PLUG.xFront + KEY.length

/** The cam on the end of the plug and the bolt it pushes (a scotch yoke). */
export const CAM = {
  /** arm length from the axis to the pin */
  r: 1.6,
  x: [3.9, 4.2] as [number, number],
  hubR: 0.5,
  armHalfW: 0.22,
  pinR: 0.14,
  pinX: [4.2, 4.72] as [number, number],
  round: 0.2,
} as const

export const BOLT = {
  x: [4.3, 4.6] as [number, number],
  z: [-2.2, 0.7] as [number, number],
  y: [-1.0, 3.2] as [number, number],
  slotZ: [-1.82, 0.22] as [number, number],
  slotHalfH: 0.17,
  round: 0.22,
  /** the bolt withdraws by CAM.r × sin(angle) */
  travel: CAM.r,
} as const

export const LATCH = {
  back: { x: [4.75, 4.95] as [number, number], y: [-3.0, 2.1] as [number, number] },
  z: [-2.7, 1.1] as [number, number],
  rail: {
    x: [4.22, 4.95] as [number, number],
    zLeft: [-2.7, -2.3] as [number, number],
    zRight: [0.8, 1.1] as [number, number],
  },
  round: 0.08,
} as const

export const STRIKE = {
  x: [4.1, 4.95] as [number, number],
  y: [2.1, 4.4] as [number, number],
  z: [-2.7, 1.1] as [number, number],
  pocket: {
    x: [4.25, 4.65] as [number, number],
    y: [2.0, 4.0] as [number, number],
    z: [-2.3, 0.85] as [number, number],
  },
  round: 0.1,
} as const

export const WRENCH = {
  x: [-0.9, 0.35] as [number, number],
  y: [-0.52, -0.42] as [number, number],
  handleW: 0.12,
  handleTop: 2.4,
  thick: 0.12,
} as const

export const PICK = {
  /** pick shaft radius and the length behind its tip */
  r: 0.035,
  len: 3.2,
  handleLen: 0.9,
  handleR: 0.09,
  y: -0.04,
  /** how far the pick can push a pin (fraction 1 of the slider) */
  liftMax: 0.55,
  liftRate: 1.0,
  fallRate: 1.4,
} as const

export const MODEL = {
  /** model seconds per sub-step at most */
  maxStep: 1 / 30,
  animDefault: 1,
  /** the plug turns at this rate, deg/s */
  plugRate: 90,
  turnMax: 90,
  /** blocked by a pin: the plug still gives a little */
  blockedLash: 1,
  /** the key cannot be pulled out once the plug has turned this far */
  trapAngle: 2,
  /** fraction of the key travel counted as "all the way in" */
  fullInsert: 0.995,
  insertRate: 3,
  /** counted as unlocked from here */
  openAngle: 80,
  /** tension below this does not bind anything (deg of slider) */
  tensionMin: 1,
  /** picking: the plug can move this far before the first pin has set, and this much more per set pin */
  pickLash: 1.2,
  pickStep: 1.5,
  /** plug rotation from which a pin that is pushed too far gets stuck (overset) */
  oversetAngle: 0.5,
  thunkDecay: 2.5,
  keyKeyStep: 0.1,
} as const

export const VIEWS = [
  { id: 'overview', position: [-4.5, 5.0, 12.5], target: [2.3, 0.4, 0] },
  { id: 'side', position: [2.4, 0.4, 13.5], target: [2.4, 0.2, 0] },
  { id: 'pins', position: [1.5, 1.0, 6.0], target: [1.5, 0.7, 0] },
  { id: 'face', position: [-9.0, 1.0, 3.5], target: [0, 0, 0] },
  { id: 'latch', position: [4.4, 0.9, 14.5], target: [4.2, 0.9, 0] },
] as const

/** Exploded view: world-space offset per part. */
export const EXPLODE: Record<string, [number, number, number]> = {
  'lock-housing': [0, 3.4, -2.2],
  'pin-springs': [0, 2.8, 0],
  'driver-pins': [0, 1.7, 0],
  'key-pins': [0, 0.8, 0],
  key: [-2.6, 0, 0],
  'tension-wrench': [-1.6, -0.8, 0],
  pick: [-1.4, -1.2, 0],
  cam: [1.0, 0, 0],
  'latch-bolt': [2.2, 0, 0],
  'latch-case': [3.4, 0, 0],
  strike: [3.4, 1.2, 0],
}

export const AUDIO = {
  scrape: 0.35,
}

export const SEG = { round: 56, small: 12, tube: 8 }

export const PART_TINT = { latchCase: 0x535c68 } as const

/** Timing of the picking demo in the tour (tour seconds). */
export const TOUR = {
  tensionAt: 1,
  tension: 10,
  pickStart: 2,
  pickEvery: 2.2,
  pickHold: 1.4,
} as const
