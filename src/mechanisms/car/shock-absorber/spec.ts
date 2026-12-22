// Single source of truth for the shock absorber (docs/mechanisms/shock-absorber.md). Pure data: no three.js.
// Scene units: 1 unit = 100 mm. We look at a MacPherson corner from the front of the car: the strut stands at
// x = 0, the wheel is on the +X side, the body is on the −X side, Y is up. The cutaway plane is z = 0.

export const UNIT_MM = 100
/** metres → scene units */
export const UNITS_PER_M = 10

/** Physics of one corner of the car (quarter-car model). SI units. */
export const PHYS = {
  /** the part of the body this corner carries, kg */
  bodyKg: 400,
  /** wheel, tyre and hub, kg */
  wheelKg: 40,
  g: 9.81,
  /** coil spring rate, N/m */
  springK: 25000,
  /** tyre rate, N/m (no damping in the tyre: it keeps the “no damper” case honest) */
  tyreK: 220000,
  /** the spring is not compressed more than this before the bump stop touches, m */
  bumpStopC: 0.2,
  /** hard travel limit used for the scene (bump stop fully squashed), m */
  maxC: 0.22,
  /** the droop strap pulls back when c < 0, N/m */
  droopK: 200000,
  /** the rubber bump stop, N/m beyond bumpStopC */
  bumpK: 300000,
  /** the person pushing the body down by hand, N */
  pushN: 1500,
} as const

/** Low-pressure gas charge in the reservoir of a twin-tube damper. */
export const GAS = {
  /** absolute pressure at full droop, Pa */
  p0: 4.0e5,
  atm: 1.013e5,
  /** gas volume at full droop, m³ */
  v0: 1.5e-4,
} as const

/** The hydraulic damper. */
export const DAMPER = {
  /** compression and rebound damping at the medium setting, N·s/m */
  cComp: 1400,
  cReb: 3200,
  /** the blow-off valve opens at this piston speed, m/s */
  kneeComp: 0.3,
  kneeReb: 0.25,
  /** slope after the blow-off valve opens, as a fraction of the slope before */
  blowSlope: 0.12,
  /** setting → multiplier on both damping rates */
  scale: { soft: 0.6, medium: 1.0, firm: 1.6 },
  /** the piston bore and rod radius, m (the rod is drawn a little thicker so it reads) */
  boreR: 0.0265,
  rodR: 0.011,
  /** below this |force| the damper is idle for the flow highlight, N */
  activeN: 30,
  /** below this piston speed nothing flows, m/s */
  flowMin: 0.02,
} as const

/** The road: bump / pothole are events that repeat every `period` metres, the washboard is continuous. */
export const ROAD = {
  period: 60,
  startM: 10,
  bump: { h: 0.08, w: 2 },
  pothole: { d: 0.07, w: 1.6 },
  washboard: { amp: 0.015, wavelength: 4 },
} as const

export const MODEL = {
  /** seconds per integration sub-step at most */
  maxStep: 0.001,
  /** model time = scaled dt × timeBase (1: the model runs in real time at 1×) */
  timeBase: 1,
  animDefault: 0.5,
  speedMin: 10,
  speedMax: 80,
  speedDefault: 25,
  speedKeyStep: 10,
  preloadMin: 0,
  preloadMax: 80,
  preloadDefault: 40,
  /** an oscillation counts only when the body swung more than this, m */
  oscThreshold: 0.002,
  /** a piston speed above this counts as moving, m/s */
  moveMin: 0.02,
  /** the body is “still” below this travel, m */
  restTravel: 0.003,
  /** a bounce is “big” above this travel, m */
  bigTravel: 0.012,
  /** wheel spin on screen = speed (m/s) × this, rad/s (slowed so fast wheels do not strobe) */
  spinFactor: 0.8,
} as const

/** Scene layout. All y values are absolute at the reference pose (default preload, flat road, at rest). */
export const HUB = { x: 3.3, y: 3.0 } as const

export const TUBE = {
  /** the underside of the outer tube */
  y0: 3.6,
  /** the gap between the mount and the underside of the outer tube at full droop */
  lFull: 8.1,
  outerR: 0.42,
  outerWall: 0.04,
  bottomCap: 0.12,
  topCap: 0.15,
  /** length of the outer tube */
  len: 4.3,
  rodHoleR: 0.16,
} as const

export const INNER = {
  rOut: 0.31,
  rIn: 0.27,
  y0: 0.52,
  y1: 4.0,
} as const

export const ROD = {
  r: 0.13,
  threadR: 0.09,
  /** the nut under the piston */
  nutR: 0.17,
  nutH: 0.12,
  /** piston centre above the tube bottom at full droop (c = 0) */
  pistonY0: 3.6,
} as const

export const PISTON = {
  r: 0.265,
  h: 0.26,
  portRingR: 0.2,
  portR: 0.045,
  /** the seal band */
  bandH: 0.08,
  bandR: 0.269,
} as const

/** Shim stacks on the piston (top = compression valve, bottom = rebound valve) and the base valve. */
export const SHIMS = {
  count: 3,
  t: 0.025,
  /** outer radius of each disc in the stack, the one against the piston first */
  radii: [0.255, 0.22, 0.185],
  holeR: 0.135,
  /** how far the rim of the first disc lifts when the valve is fully open */
  lift: 0.1,
  /** how much less each following disc lifts */
  liftFalloff: 0.3,
  radial: 10,
  seg: 28,
} as const

export const BASE_VALVE = {
  r: 0.27,
  y0: 0.52,
  y1: 0.84,
  portRingR: 0.15,
  portR: 0.04,
  postR: 0.06,
  postY0: 0.12,
  /** the small head that holds the check disc on the post */
  headH: 0.05,
  discT: 0.025,
  discR: 0.22,
  discHoleR: 0.065,
  /** the discs under the valve (the compression stack) */
  lowerDiscs: 2,
  /** max lift of the discs */
  lift: 0.08,
  /** the foot valve: the plug sits on a post, the oil is below and around it */
  clearance: 0.004,
} as const

export const GUIDE = {
  y0: 3.85,
  y1: 4.0,
  lip: 0.04,
} as const

export const OIL = {
  tint: 0xe3a418,
  /** radial margin so the fluid never z-fights with the walls, units */
  eps: 0.004,
  /** where the reservoir oil surface sits at full droop, above the tube bottom */
  surface0: 2.0,
  gasTint: 0xcfe0ea,
} as const

export const FLOW = {
  tint: 0xfff0a0,
  r: 0.045,
  /** particles per lane */
  perLane: 4,
  /** lane length at the piston and the base valve */
  laneLen: 0.7,
  /** how fast a lane's dots move per unit piston speed, lanes/s per m/s */
  speedGain: 2.4,
  baseLaneLen: 0.9,
} as const

export const SPRING = {
  r: 0.85,
  wire: 0.1,
  turns: 8.5,
  /** closed (dead) turns at each end */
  deadTurns: 0.75,
  radial: 10,
  segsPerTurn: 40,
  tint: 0x2f6fb5,
} as const

/** The spring seats. The lower one is a perch on the outer tube that moves up with preload. */
export const SEATS = {
  perchY: 1.9,
  perchT: 0.14,
  perchR: 1.05,
  sleeveR: 0.52,
  sleeveH: 0.45,
  /** the upper seat is a cup under the rubber mount */
  upperDrop: 0.62,
  upperT: 0.12,
  upperR: 1.05,
} as const

export const MOUNT = {
  h: 0.5,
  r: 0.7,
  coreR: 0.3,
  boltR: 0.07,
  boltH: 0.3,
  tint: 0x2a2d32,
} as const

export const BUMP_STOP = {
  r: 0.24,
  len: 1.2,
  ribs: 4,
  ribDepth: 0.06,
} as const

export const BODY = {
  tint: 0xb9c0c8,
  plate: { x: [-5.6, 2.6] as [number, number], t: 0.55, halfZ: 1.6 },
  wall: { x: [-5.6, -4.7] as [number, number], halfZ: 1.6 },
  /** the lug that holds the lower arm: a block with a round hole for the bushing */
  lug: { x: [-4.95, -3.45] as [number, number], below: 0.5, above: 0.7, halfZ: 1.3 },
  round: 0.12,
} as const

export const KNUCKLE = {
  /** the clamp that holds the outer tube: a block with the tube's round hole through it */
  clamp: { x: [-0.62, 1.15] as [number, number], below: 0.15, above: 0.75, halfZ: 0.62 },
  /** the vertical web down to the lower ball joint */
  web: { x: [0.3, 1.15] as [number, number], halfZ: 0.4 },
  ballY: 1.4,
  ballX: 0.7,
  ballR: 0.34,
  hubR: 0.55,
  hubX: [0.9, 2.3] as [number, number],
  flangeR: 1.05,
  flangeX: [2.15, 2.4] as [number, number],
  round: 0.1,
  boltR: 0.07,
  boltRing: 0.78,
  boltLen: 0.35,
  bolts: 5,
} as const

export const ARM = {
  pivotX: -4.2,
  halfH: 0.22,
  halfZ: 0.4,
  /** the bar is built this long and stretched to fit */
  barLen: 1,
  bushR: 0.36,
  bushHalfZ: 0.95,
  sleeveR: 0.17,
  sleeveHalfZ: 1.1,
  housingR: 0.4,
  housingHalfZ: 0.5,
  round: 0.1,
} as const

export const WHEEL = {
  /** free tyre radius (the loaded tyre is squashed to the road) */
  tyreR: 3.2,
  /** tyre section as [radius, x from the wheel centre] points, counter-clockwise, the tread first */
  tyre: [
    [3.2, -0.6],
    [3.2, 0.6],
    [3.0, 0.98],
    [2.55, 1.12],
    [2.05, 1.02],
    [1.9, 0.95],
    [1.9, -0.95],
    [2.05, -1.02],
    [2.55, -1.12],
    [3.0, -0.98],
    [3.2, -0.6],
  ] as [number, number][],
  tyreFillet: 0.3,
  /** rim: barrel and dished face, same convention */
  rim: [
    [1.58, 0],
    [1.58, 0.95],
    [1.4, 0.95],
    [1.4, 0.72],
    [0.0, 0.72],
    [0.0, -0.72],
    [1.4, -0.72],
    [1.4, -0.95],
    [1.58, -0.95],
    [1.58, 0],
  ] as [number, number][],
  rimFillet: 0.05,
  spokes: 5,
  spokeLen: 1.2,
  spokeW: 0.3,
  spokeH: 0.2,
  spokeR0: 0.35,
  capR: 0.42,
  capH: 0.22,
  /** the tyre never looks squashed more than this */
  minSquash: 0.82,
  seg: 56,
} as const

export const ROAD_SCENE = {
  x: [1.0, 5.6] as [number, number],
  halfZ: 2.6,
  /** the moving block and the pavement beside it reach down to this y */
  floorY: -1.5,
  /** the fixed pavement beside the moving block */
  side: [[-3.0, 1.0] as [number, number], [5.6, 9.5] as [number, number]],
  tint: 0x3a3d44,
  sideTint: 0x4a4e57,
  round: 0.1,
} as const

export const SEG = { round: 40, small: 20, tube: 12, ball: 24 } as const

/** Exploded view: world-space offset per part. */
export const EXPLODE: Record<string, [number, number, number]> = {
  body: [0, 3.4, 0],
  'top-mount': [0, 2.4, 0],
  'piston-rod': [2.6, 1.0, 0],
  piston: [2.6, -0.4, 0],
  'compression-valve': [3.8, 0.7, 0],
  'rebound-valve': [3.8, -1.4, 0],
  'rod-guide': [-1.8, 1.8, 0],
  'inner-tube': [-2.2, 0.2, 0],
  'outer-tube': [-4.4, -0.6, 0],
  'base-valve': [-2.2, -1.6, 0],
  oil: [0, -0.2, 0],
  gas: [0, 0.4, 0],
  'oil-flow': [0, 0, 0],
  'coil-spring': [-3.8, 1.2, 0],
  'spring-seat': [-3.8, -0.8, 0],
  'bump-stop': [1.8, 1.5, 0],
  knuckle: [0, -0.8, 0],
  'lower-arm': [0, -1.4, 0],
  wheel: [3.4, 0, 0],
}

export const AUDIO = {
  oil: 0.45,
  /** piston speed (m/s) that gives full noise */
  fullSpeed: 1.0,
}

export const TOUR = {
  speedKmh: 25,
  /** seconds before the bump arrives when a step starts */
  lead: 2,
  kickMm: 30,
} as const

export const VIEWS = [
  { id: 'overview', position: [13, 9.0, 16], target: [-0.4, 5.6, 0] },
  { id: 'damper', position: [0.4, 6.6, 7.8], target: [0, 6.4, 0] },
  { id: 'piston', position: [1.6, 6.0, 3.6], target: [0, 5.9, 0] },
  { id: 'base', position: [1.5, 4.5, 3.6], target: [0, 4.2, 0] },
  { id: 'wheel', position: [10.5, 4.4, 9.0], target: [1.4, 2.6, 0] },
] as const
