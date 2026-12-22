// Single source of truth for the electric fan (docs/mechanisms/electric-fan.md). Pure data: no three.js.
// Scene units: 1 unit = 100 mm. The fan blows along +X. Y is up, Z points at the default camera.
// "Head" coordinates are measured from the swivel axis (the vertical line through the top of the
// pole): x forward, y up from the motor axis, z towards the camera.

export const UNIT_MM = 100
/** world height of the motor axis (the swivel axis meets it here) */
export const HEAD_Y = 9

/** Physics (SI units). A shaded-pole style induction motor on 50 Hz mains, 4 poles. */
export const PHYS = {
  supplyHz: 50,
  polePairs: 2,
  /** slip-region torque: τ = motorK · v² · (ωs − ω), v = coil tap voltage fraction */
  motorK: 0.0115,
  /** air drag on the blades: τ = dragK · ω² */
  dragK: 1.19e-5,
  /** bearing friction, N·m (only while turning) */
  frictionNm: 0.02,
  /** rotor + blades, kg·m² */
  inertia: 0.008,
  /** the speed switch picks a coil tap: fraction of the mains voltage that reaches the coil (off, 1, 2, 3) */
  taps: [0, 0.35, 0.55, 1] as readonly number[],
  /** blade tip radius, m (the scene blade is 1.45 units = 145 mm) */
  bladeR: 0.145,
  bladePitchDeg: 25,
  /** air speed = airEff · ω · R · tan(pitch): the blade pushes air along its slope, but it slips */
  airEff: 0.2,
  /** the oscillation gearbox: 1-start worm → 24-tooth wheel, 8-tooth pinion → 48-tooth gear */
  wormStarts: 1,
  wheelTeeth: 24,
  pinionTeeth: 8,
  outputTeeth: 48,
} as const

export const MODEL = {
  maxStep: 1 / 120,
  timeBase: 1,
  /** on-screen spin of the blades = ω × this, so they do not strobe */
  visualFactor: 0.04,
  animDefault: 1,
  tiltMin: -10,
  tiltMax: 20,
  /** how fast the clutch knob moves, 1/s */
  clutchRate: 6,
  /** the gear train only turns once the knob is nearly down */
  clutchEngaged: 0.95,
  /** streak speed on screen, units/s per m/s of air */
  streakSpeed: 3,
  /** below this rotor speed (rad/s) it counts as stopped */
  stopOmega: 0.5,
  /** the oscillation counts as running above this rotor speed (rad/s) */
  oscOmega: 10,
  /** dial pointer angle for off, 1, 2, 3 (rad) */
  dial: [-1, -0.33, 0.33, 1] as readonly number[],
} as const

/** Case, motor and gear train, in head coordinates. */
export const DIMS = {
  segments: { round: 48, small: 12, tube: 8, ring: 40 },
  base: {
    /** lathe profile [radius, y] */
    profile: [
      [0, 0],
      [2.6, 0],
      [2.6, 0.15],
      [2.2, 0.38],
      [0.5, 0.42],
      [0.25, 0.55],
      [0, 0.55],
    ] as [number, number][],
    top: 0.42,
  },
  dial: {
    x: 0,
    z: 1.7,
    y: 0.47,
    r: 0.42,
    h: 0.16,
    pointer: [0.08, 0.06, 0.3] as [number, number, number],
  },
  pole: { r: 0.2, y0: 0.4, top: HEAD_Y - 2.6 },
  /** the fixed plate on the pole top and the post that holds the rod's far end */
  anchor: { plateR: 1.6, plateH: 0.1, postR: 0.06, topY: -1.33, plateTopY: -2.5 },
  /** swivel sleeve on the pole, the tilt hinge, and the lug under the case */
  neck: {
    sleeve: { r: 0.4, y: [-2.5, -2.0] as [number, number] },
    tongue: { x: 0.18, z: 0.22, y: [-2, -1.45] as [number, number] },
    hingeY: -1.65,
    barrel: { r: 0.12, len: 1.3 },
    knob: { r: 0.22, w: 0.25, z: 0.65 },
  },
  case: {
    x: [-1.7, 0.58] as [number, number],
    y: [-1.05, 1.05] as [number, number],
    z: [-1.7, 1.7] as [number, number],
    lug: { x: 0.2, z: 0.3, y: [-1.65, -1.05] as [number, number] },
    /** corner radius of the case */
    round: 0.6,
  },
  motor: { x: [0.6, 2.5] as [number, number], ro: 1.05, wall: 0.08, hole: 0.14, bevel: 0.2 },
  stator: { cx: 1.55, len: 1.1, ri: 0.7, ro: 0.88 },
  coils: { count: 4, rIn: 0.5, rOut: 0.7, wide: 0.42, len: 1.5, firstAngle: Math.PI / 4 },
  rotor: { cx: 1.55, len: 1, r: 0.42, bars: 12, bar: 0.07 },
  shaft: { r: 0.1, x: [-1.5, 3.4] as [number, number] },
  worm: { cx: -0.5, len: 1.2, coreR: 0.08, threadR: 0.1, tubeR: 0.04, turns: 7, pitchR: 0.1 },
  gear: {
    module: 0.04,
    wheel: { w: 0.14, y: 0 },
    pinion: { w: 0.18, y: 0.22 },
    out: { w: 0.14, y: 0.22 },
    axleR: 0.06,
    /** hub bore: the gears are drawn solid, with a small bore for the axle */
    bore: 0.05,
    cx: -0.5,
  },
  clutch: {
    stemR: 0.06,
    stemY: [-0.1, 1.6] as [number, number],
    knob: { r: 0.26, h: 0.28, y: 1.75 },
    /** the knob pulls up by this much to disengage */
    lift: 0.5,
  },
  crank: { armY: -1.16, armT: 0.08, armW: 0.16, hubR: 0.15, pinR: 0.05, pinY: -1.38 },
  rod: { w: 0.14, t: 0.07 },
  blades: {
    count: 5,
    r0: 0.28,
    R: 1.45,
    rootW: 0.26,
    maxW: 0.84,
    thick: 0.05,
    x: 3.25,
    samples: 20,
  },
  hub: { x: [3, 3.5] as [number, number], r: 0.3, noseLen: 0.35 },
  guard: {
    R: 1.75,
    rearX: 2.8,
    rimX: 3.05,
    tipX: 4.25,
    wire: 0.025,
    spokes: 24,
    wires: 24,
    rearRings: [0.65, 1.1, 1.5] as number[],
    frontRings: [0.55, 1, 1.4] as number[],
    bossR: 0.38,
    collarR: 0.33,
    shellT: 0.05,
    samples: 24,
  },
  streaks: {
    count: 36,
    rMin: 0.4,
    rMax: 1.3,
    x0: 3.7,
    length: 5,
    size: [0.55, 0.025, 0.025] as [number, number, number],
  },
} as const

// ---- derived layout (kept here so build.ts has no magic numbers) ----
const G = DIMS.gear
const pitchR = (z: number) => (G.module * z) / 2
export const GEAR_R = {
  wheel: pitchR(PHYS.wheelTeeth),
  pinion: pitchR(PHYS.pinionTeeth),
  out: pitchR(PHYS.outputTeeth),
}
/** the worm axis is the motor axis; the wheel's pitch circle touches the worm's pitch cylinder */
export const WHEEL_Z = -(GEAR_R.wheel + DIMS.worm.pitchR)
/** pinion and output gear mesh along +Z */
export const OUT_Z = WHEEL_Z + GEAR_R.pinion + GEAR_R.out
/** height of the guard dome above its rim and the sphere it lies on */
export const DOME = (() => {
  const { R, rimX, tipX } = DIMS.guard
  const h = tipX - rimX
  const rs = (R * R + h * h) / (2 * h)
  return { h, rs, cx: tipX - rs }
})()
/** x of the dome surface at radius r */
export const domeX = (r: number) => DOME.cx + Math.sqrt(Math.max(0, DOME.rs ** 2 - r * r))

/**
 * The oscillation linkage in the horizontal plane (x, z): a crank on the output gear, a rod, and a
 * post fixed to the stand. The head turns about the swivel axis so that the rod keeps its length.
 */
export const OSC = {
  /** crank centre = output gear axis, relative to the swivel axis */
  cx: G.cx,
  cz: OUT_Z,
  crankR: 0.45,
  rodLen: 1.5485,
  /** the post, fixed to the stand */
  ax: -1,
  az: -1,
} as const

export const AUDIO = { hum: 0.012, humFullOmega: 140, whoosh: 0.5 } as const

/** Exploded view: world-space offset per part. Parts that are cut (clip) only move in x and y. */
export const EXPLODE: Record<string, [number, number, number]> = {
  'front-guard': [3.4, 0, 0],
  'fan-blades': [2, 0, 0],
  'blade-hub': [2, 0, 0],
  'rear-guard': [0.8, 0, 0],
  'motor-housing': [1.2, 3.2, 0],
  stator: [1.2, -2.4, 0],
  'stator-coils': [1.2, -1.2, 0],
  rotor: [1.2, 0, 0],
  'motor-shaft': [-0.4, 0, 0],
  'gearbox-case': [-1, 3.2, 0],
  worm: [-1.6, 0, 0],
  'worm-wheel': [-0.6, -1.4, 0],
  pinion: [-0.6, 0.9, 0],
  'output-gear': [0.4, 0.5, 0],
  'clutch-knob': [-0.6, 1.3, 0],
  'crank-arm': [0.8, -1.4, 0],
  'connecting-rod': [-0.6, -2.2, 0],
  'anchor-post': [-1.4, 0, 0],
  'neck-bracket': [0, -0.9, 0],
  'tilt-knob': [0, -0.9, 1.4],
  pole: [0, 0, -1.6],
  base: [0, -0.6, 0],
  'speed-switch': [0, 0.8, 1.2],
}

const H = HEAD_Y
export const VIEWS = [
  { id: 'overview', position: [6.5, H - 2.6, 25], target: [1.4, H - 3.8, 0] },
  { id: 'motor', position: [5.5, H + 0.8, 7.5], target: [1.5, H, 0] },
  { id: 'gearbox', position: [-1, H + 2.2, 7], target: [-0.5, H - 0.2, 0.1] },
  { id: 'linkage', position: [-1.2, H - 4.6, 6.4], target: [-0.5, H - 1.4, 0] },
  { id: 'blades', position: [10.5, H + 1.2, 6.5], target: [3.4, H, 0] },
  { id: 'top', position: [1.2, H + 13, 0.8], target: [1.2, H, 0] },
] as const
