// Single source of truth for the hair dryer (docs/mechanisms/hair-dryer.md). Pure data: no three.js.
// Scene units: 1 unit = 25 mm. The air runs along +X, Y is up, the cutaway plane is z = 0 and the
// default camera is on the +Z side. Coordinates are measured from the dryer's axis (y = 0 on the axis);
// the whole rig is lifted by AXIS_Y so that the cord rests on the floor.

export const UNIT_MM = 25
/** world height of the dryer axis */
export const AXIS_Y = 8.1

/** Physics (SI units). A small permanent-magnet DC motor and a nichrome coil on 230 V mains. */
export const PHYS = {
  mainsV: 230,
  ambientC: 25,
  /** the speed switch: fraction of the full motor voltage (off, low = one diode in series, high) */
  motorV: [0, 0.5, 1] as readonly number[],
  /** the heat switch: coil power in W (cool, warm = diode in series, hot) */
  coilW: [0, 900, 1800] as readonly number[],
  /** motor torque at stall for full voltage, N·m, and its no-load speed, rad/s */
  stallNm: 0.06,
  noLoadOmega: 2200,
  /** fan drag τ = dragK ω², bearing/brush friction (only while turning) */
  dragK: 4.67e-9,
  frictionNm: 0.0008,
  /** with the intake blocked the fan has less air to push, so it loads the motor less */
  blockedDrag: 0.55,
  /** armature + fan, kg·m² */
  inertia: 1.2e-5,
  /** nozzle air speed per rad/s of the fan, m/s per (rad/s) */
  airK: 0.00831,
  /** share of the flow that still gets through a blocked intake */
  blockedFlow: 0.08,
  airDensity: 1.2,
  airCp: 1005,
  /** nozzle inner diameter, m */
  nozzleD: 0.055,
  /** heat transfer coil → air: hA = natural + forced · (ṁ/ṁref)^0.6, W/K */
  hANatural: 0.15,
  hAForced: 3.6,
  /** the reference mass flow for hAForced, kg/s (the full-speed flow) */
  mdotRef: 0.04,
  /** nichrome coil + mica frame, J/K */
  coilCap: 18,
  /** bimetal thermostat: opens at tripC, closes again at resetC; its sensor lags the air by sensorTau */
  tripC: 110,
  resetC: 85,
  sensorTau: 1,
  /** thermal fuse: melts for good here */
  fuseC: 185,
} as const

export const MODEL = {
  maxStep: 0.05,
  timeBase: 1,
  animDefault: 1,
  /** on-screen spin of the armature and fan = ω × this, so they do not strobe */
  visualFactor: 0.004,
  /** streak speed on screen, units/s per m/s of air */
  streakSpeed: 0.35,
  /** below this speed (rad/s) the motor counts as stopped */
  stopOmega: 5,
  /** the coil is "hot" (still glowing / dangerous to touch) above this */
  hotC: 150,
  /** the coil starts to glow here, full glow at glowFullC */
  glowStartC: 350,
  glowFullC: 650,
  /** model seconds that setScene runs so a tour step opens already settled */
  settleSeconds: 90,
  /** how fast the switch knobs and the cool-shot button move, 1/s */
  knobRate: 12,
  /** the air counts as warm for the dad's lines above this rise (K) */
  warmRiseK: 12,
  /** outlet °C above which the readout is flagged hot */
  scaldC: 60,
} as const

// ---- the 3D scene ----

export const SEG = { round: 40, small: 12, tube: 8, ring: 48, profile: 36 }

/** The sculpted body: [radius, x] control points of the outer surface (smoothed), wall thickness. */
export const BODY = {
  wall: 0.07,
  outer: [
    [1.5, 0.95],
    [1.62, 1.5],
    [1.72, 2.4],
    [1.74, 3.4],
    [1.7, 4.4],
    [1.62, 5.3],
    [1.5, 6.0],
    [1.42, 6.55],
  ] as [number, number][],
}

export const CAP = {
  wall: 0.07,
  /** rear intake cap, [radius, x] */
  outer: [
    [0.0, 0.0],
    [0.6, 0.02],
    [1.05, 0.12],
    [1.35, 0.35],
    [1.47, 0.65],
    [1.5, 0.95],
  ] as [number, number][],
  slots: { count: 28, x: 0.62, len: 0.5, width: 0.1, thick: 0.05 },
}

export const NOZZLE = {
  wall: 0.07,
  outer: [
    [1.42, 6.5],
    [1.4, 7.0],
    [1.33, 7.55],
    [1.27, 8.0],
    [1.22, 8.08],
  ] as [number, number][],
}

export const FILTER = {
  x: 1.05,
  radius: 1.42,
  rings: [0.3, 0.6, 0.9, 1.2, 1.4] as number[],
  spokes: 16,
  wire: 0.022,
  thick: 0.03,
}

export const MOTOR = {
  can: { x: [1.5, 3.1] as [number, number], ro: 0.75, wall: 0.05 },
  magnets: { x: [1.65, 2.95] as [number, number], ri: 0.6, ro: 0.7, arc: 1.9 },
  armature: { x: [1.95, 2.95] as [number, number], r: 0.5, slots: 8, wind: 0.09 },
  commutator: { x: [1.62, 1.92] as [number, number], r: 0.27, bars: 10 },
  brushes: { x: 1.77, y: 0.38, size: [0.24, 0.16, 0.2] as [number, number, number] },
  shaft: { r: 0.09, x: [1.55, 3.55] as [number, number] },
  support: { x: [1.2, 1.42] as [number, number], count: 4, thick: 0.1, r0: 0.7, r1: 1.52 },
}

export const FAN = {
  hub: { x: [3.3, 3.95] as [number, number], r: 0.62, noseLen: 0.3 },
  blades: {
    count: 9,
    x: 3.62,
    rRoot: 0.55,
    rTip: 1.38,
    rootChord: 0.5,
    tipChord: 0.34,
    rootTwist: 0.75,
    tipTwist: 0.42,
    thickness: 0.1,
    camber: 0.06,
  },
}

export const HEATER = {
  mica: { x: [4.4, 6.1] as [number, number], half: 0.98, thick: 0.05 },
  coil: {
    outer: { r: 1.0, turns: 16.5, wire: 0.035 },
    x: [4.5, 6.0] as [number, number],
    lug: { r: 0.06, len: 0.25 },
  },
  streakStart: 4.3,
}

export const SAFETY = {
  /** the thermostat sits on the top wall just after the coil, the fuse on the bottom wall */
  thermostat: { x: 6.25, z: -0.3, base: 1.28, canR: 0.3, canH: 0.28, discR: 0.22, discY: 1.02 },
  fuse: { x: 6.1, y: -1.18, z: -0.3, len: 0.75, r: 0.13, capLen: 0.14, capR: 0.15 },
}

/** The handle hangs under the body, leaning back by `tilt`. Local axes: y up the handle, x forward. */
export const HANDLE = {
  x: 3.6,
  y: -1.45,
  tiltDeg: 10,
  wall: 0.06,
  /** [radius, y] outer profile, y = 0 at the body */
  outer: [
    [0.86, 0.0],
    [0.87, -0.5],
    [0.8, -1.5],
    [0.74, -2.7],
    [0.72, -3.7],
    [0.76, -4.5],
    [0.7, -5.0],
    [0.3, -5.2],
  ] as [number, number][],
  /** the handle is an oval, this much narrower in z */
  squash: 0.82,
  bottomY: -5.2,
  strain: { r0: 0.3, r1: 0.14, len: 0.7 },
}

export const SWITCH = {
  /** knobs stick out of the front of the handle: local y of the middle position, and travel */
  power: { y: -1.2, travel: 0.28, size: [0.34, 0.34, 0.34] as [number, number, number] },
  heat: { y: -2.1, travel: 0.28, size: [0.34, 0.34, 0.34] as [number, number, number] },
  block: { x: 0.4, size: [0.6, 0.9, 0.5] as [number, number, number], z: -0.1 },
  /** the knob front is a little proud of the handle surface */
  /** knob centre x: a little proud of the handle surface */
  frontX: 0.86,
  stem: 0.2,
  /** the spring behind the cool-shot button */
  spring: { r: 0.1, x: [0.5, 0.84] as [number, number], turns: 5, wire: 0.012 },
  cool: { y: -0.55, size: [0.34, 0.5, 0.42] as [number, number, number], press: 0.12 },
  /** dial positions of off, 1, 2 */
  knob: [-1, 0, 1] as readonly number[],
}

export const RECTIFIER = {
  y: -3.3,
  z: -0.3,
  board: [0.85, 1.4, 0.06] as [number, number, number],
  diodes: { count: 4, r: 0.07, len: 0.32, band: 0.05, dx: 0.22, dy: 0.28 },
}

/** Internal wires in dryer coordinates (the handle top is at HANDLE.x, HANDLE.y). */
export const WIRES: { radius: number; points: [number, number, number][]; bend: number }[] = [
  // handle → brushes
  {
    radius: 0.045,
    bend: 0.25,
    points: [
      [3.35, -1.3, -0.5],
      [3.1, -1.5, -0.5],
      [1.77, -1.5, -0.5],
      [1.77, -0.55, -0.2],
    ],
  },
  // handle → fuse → thermostat
  {
    radius: 0.045,
    bend: 0.25,
    points: [
      [3.85, -1.3, -0.5],
      [4.1, -1.5, -0.5],
      [5.9, -1.5, -0.5],
      [6.0, -1.18, -0.3],
    ],
  },
  {
    radius: 0.045,
    bend: 0.25,
    points: [
      [6.35, -1.18, -0.3],
      [6.5, -0.4, -0.9],
      [6.45, 0.7, -0.9],
      [6.25, 1.25, -0.3],
    ],
  },
  // thermostat → coil
  {
    radius: 0.045,
    bend: 0.2,
    points: [
      [6.0, 1.25, -0.3],
      [5.85, 1.1, -0.2],
      [5.95, 0.99, -0.1],
    ],
  },
  // coil → back to the handle
  {
    radius: 0.045,
    bend: 0.3,
    points: [
      [4.5, -0.98, -0.1],
      [4.3, -1.4, -0.4],
      [4.0, -1.45, -0.5],
      [3.7, -1.3, -0.5],
    ],
  },
]

export const CORD = {
  radius: 0.14,
  /** points relative to the end of the strain relief: dx, dy (down is negative), dz. The last point lies on the floor. */
  path: [
    [0, 0, 0],
    [-0.1, -0.35, 0],
    [-0.45, -0.7, 0.25],
    [-1.6, -0.7, 0.8],
    [-3.0, -0.7, 1.1],
    [-4.4, -0.7, 0.8],
  ] as [number, number, number][],
  plug: {
    size: [0.7, 0.5, 0.6] as [number, number, number],
    pin: { r: 0.05, len: 0.3, gap: 0.14 },
  },
}

export const SLEEVE = {
  /** the lint that blocks the intake: a disc behind the cap */
  x: -0.25,
  r: 1.62,
  thick: 0.18,
}

export const STREAKS = {
  count: 48,
  size: [0.5, 0.03, 0.03] as [number, number, number],
  x0: -1.6,
  x1: 11.5,
  /** the air column [x, rLow, rHigh]: it squeezes round the motor, then fills the barrel again */
  envelope: [
    [-1.6, 0.1, 1.3],
    [0.6, 0.1, 1.35],
    [1.2, 0.8, 1.35],
    [1.5, 0.85, 1.4],
    [3.1, 0.85, 1.55],
    [3.4, 0.7, 1.45],
    [4.3, 0.15, 1.35],
    [6.0, 0.15, 1.3],
    [8.0, 0.1, 1.1],
    [9.5, 0.05, 1.0],
    [11.5, 0.0, 1.3],
  ] as [number, number, number][],
  /** blocked intake: the air column is thin and ragged before the cap */
  swirl: 1.6,
  coolColor: 0x9fd6ff,
  warmColor: 0xff8a3d,
  /** outlet rise (K) at which the streaks past the coil are fully warm coloured */
  fullWarmK: 60,
  maxOpacity: 0.55,
  /** air speed (m/s) at which the streaks are fully visible */
  fullAirMs: 8,
}

export const GLOW = {
  /** emissive colour at the first dull red and when it is bright */
  dull: 0x7a1200,
  bright: 0xff6a1f,
  gain: 1.0,
}

export const AUDIO = {
  whine: 0.02,
  whineBaseHz: 260,
  whineSpanHz: 420,
  rush: 0.5,
  rushFullMs: 14,
} as const

/** Exploded view: world-space offset per part. Parts that are cut (clip) only move in x and y. */
export const EXPLODE: Record<string, [number, number, number]> = {
  'intake-cap': [-2.4, 0.8, 0],
  'intake-filter': [-1.6, 0, 0],
  'dryer-body': [0.2, 2.6, 0],
  nozzle: [2.6, 1.0, 0],
  handle: [-0.4, -1.2, 0],
  'motor-support': [-1.0, 0, 0],
  'motor-can': [-0.6, 1.6, 0],
  'motor-magnets': [-0.6, -1.4, 0],
  armature: [-0.2, 0, 0],
  commutator: [-0.8, 0, 0],
  brushes: [-0.8, 1.0, 0],
  'motor-shaft': [0.6, 0, 0],
  'fan-hub': [0.8, 0, 0],
  'fan-blades': [1.0, 0, 0],
  'mica-frame': [1.4, 0, 0],
  'heating-coil': [1.4, 0, 1.2],
  thermostat: [1.6, 1.2, 0],
  'thermal-fuse': [1.6, -1.0, 0],
  rectifier: [-0.8, 0, 1.6],
  'power-switch': [1.0, 0, 1.0],
  'heat-switch': [1.0, 0, 1.0],
  'cool-shot-button': [1.0, 0, 1.0],
  wiring: [0, 0, 1.2],
  'power-cord': [0, -0.5, 0],
}

export const VIEWS = [
  { id: 'overview', position: [3.6, AXIS_Y - 2.4, 24], target: [3.4, AXIS_Y - 2.9, 0] },
  { id: 'intake', position: [0.6, AXIS_Y + 0.6, 8], target: [1.3, AXIS_Y, 0] },
  { id: 'motor', position: [2.6, AXIS_Y + 0.6, 7], target: [2.4, AXIS_Y, 0] },
  { id: 'fan', position: [4.4, AXIS_Y + 0.8, 7.5], target: [3.6, AXIS_Y, 0] },
  { id: 'coil', position: [5.6, AXIS_Y + 0.5, 8], target: [5.2, AXIS_Y, 0] },
  { id: 'safety', position: [6.4, AXIS_Y + 0.4, 7.5], target: [6.0, AXIS_Y, 0] },
  { id: 'handle', position: [3.4, AXIS_Y - 2.6, 11], target: [3.2, AXIS_Y - 2.8, 0] },
] as const

// ---- derived layout (kept here so build.ts has no magic numbers) ----
/** body radius at x (linear between the control points; good enough to seat small parts on the wall) */
export function bodyRadiusAt(x: number): number {
  const pts = BODY.outer
  if (x <= pts[0][1]) return pts[0][0]
  for (let i = 1; i < pts.length; i++)
    if (x <= pts[i][1]) {
      const [r0, x0] = pts[i - 1]
      const [r1, x1] = pts[i]
      return r0 + ((r1 - r0) * (x - x0)) / (x1 - x0)
    }
  return pts[pts.length - 1][0]
}
/** cap radius at x */
export function capRadiusAt(x: number): number {
  const pts = CAP.outer
  for (let i = 1; i < pts.length; i++)
    if (x <= pts[i][1]) {
      const [r0, x0] = pts[i - 1]
      const [r1, x1] = pts[i]
      return r0 + ((r1 - r0) * (x - x0)) / (x1 - x0)
    }
  return pts[pts.length - 1][0]
}
/** the air column's radial limits at x, interpolated from the envelope */
export function airEnvelope(x: number): [number, number] {
  const e = STREAKS.envelope
  if (x <= e[0][0]) return [e[0][1], e[0][2]]
  for (let i = 1; i < e.length; i++)
    if (x <= e[i][0]) {
      const k = (x - e[i - 1][0]) / (e[i][0] - e[i - 1][0])
      return [e[i - 1][1] + (e[i][1] - e[i - 1][1]) * k, e[i - 1][2] + (e[i][2] - e[i - 1][2]) * k]
    }
  const l = e[e.length - 1]
  return [l[1], l[2]]
}
/** nozzle mouth area, m² */
export const NOZZLE_AREA = Math.PI * (PHYS.nozzleD / 2) ** 2

const TILT = (HANDLE.tiltDeg * Math.PI) / 180
export const TILT_RAD = TILT
/** handle-local (x forward, y up the handle) → dryer coordinates (x, y) */
export const handleToDryer = (lx: number, ly: number): [number, number] => [
  HANDLE.x + lx * Math.cos(TILT) + ly * Math.sin(TILT),
  HANDLE.y - lx * Math.sin(TILT) + ly * Math.cos(TILT),
]
/** where the cord leaves the strain relief, dryer coordinates */
export const CORD_START = handleToDryer(0, HANDLE.bottomY - HANDLE.strain.len)
/** the floor the cord lies on, relative to the axis: (cord end height) − (cord radius) */
export const FLOOR_Y = CORD_START[1] + CORD.path[CORD.path.length - 1][1] - CORD.radius
