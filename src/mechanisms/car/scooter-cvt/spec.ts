// Single source of truth for the scooter CVT (docs/mechanisms/scooter-cvt.md). Pure data: no three.js.
// Geometry is in millimetres; the scene scale is `S` units per mm (1 unit ≈ 28.6 mm).
// Layout: both pulley axes are vertical (Y, up = outboard / cover side). The drive pulley is at
// x = 0, the driven pulley at x = CENTRE, the reduction gears below the driven pulley.

export const S = 0.035
/** millimetres → scene units */
export const U = (mm: number) => mm * S

/** The V-belt and the cone faces that grip it. */
export const BELT = {
  /** centre distance between the two pulley axes */
  centre: 270,
  /** width of the belt at its pitch line */
  width: 20,
  thick: 8,
  /** half-angle of the pulley cones: the belt is a 34° V */
  faceHalfAngleDeg: 17,
  /** pitch radius of the drive pulley range */
  driveMin: 26,
  driveMax: 52,
  /** the belt is as long as it needs to be to ride at driveMin on the driven radius below */
  drivenAtLaunch: 65,
  cogs: 60,
  cogLen: 5,
  cogH: 3.2,
} as const

/** Centrifugal rollers and the ramp they climb (drive pulley). */
export const ROLLER = {
  count: 6,
  massKg: 0.008,
  /** radius of the roller body and its length (axis tangential) */
  r: 11,
  len: 15,
  /** radius at which the rollers sit when the variator is open (belt at driveMin) */
  rho0: 28,
  /** ramp slope: axial travel per radial travel */
  tanRamp: 0.7,
} as const

/** Driven pulley: torque-sensing spring and helix cam. */
export const DRIVEN = {
  /** spring force when the faces are closed (belt at its largest driven radius) */
  springPreloadN: 180,
  springRateNmm: 75,
  /** helix cam: radius and ramp slope (axial rise per tangential travel) */
  camR: 0.0245,
  camTan: 0.55,
  /** the cam stops adding thrust above this driven torque (N·m): keeps the balance stable */
  camTorqueMax: 10,
  /** the belt has some slack, so the cam and spring thrust on the drive side is scaled by this */
  thrustGain: 1,
} as const

/** Centrifugal clutch on the driven shaft. */
export const CLUTCH = {
  shoes: 3,
  shoeMassKg: 0.2,
  /** radius of the shoe's centre of mass, m */
  shoeCgM: 0.0535,
  drumRM: 0.0575,
  mu: 0.45,
  /** crank speed at which the shoes touch the drum while the belt is at its launch ratio */
  engageRpm: 3500,
  /** stiffness of the slipping friction, N·m per rad/s of slip */
  slipStiffness: 1.5,
} as const

export const ENGINE = {
  idleRpm: 1500,
  limitRpm: 8500,
  peakTorqueNm: 11,
  peakRpm: 6000,
  spanRpm: 7000,
  frictionBaseNm: 0.8,
  frictionPerRpmNm: 0.00015,
  /** idle governor: N·m per rpm below idle */
  idleGain: 0.02,
  /** crank + flywheel + variator inertia, kg·m² */
  inertia: 0.035,
  /** twist-grip: throttle follows the grip at this rate (1/s) */
  throttleRate: 8,
} as const

export const VEHICLE = {
  /** scooter + rider, kg */
  massKg: 200,
  wheelRadiusM: 0.27,
  crr: 0.014,
  cdA: 0.5,
  airDensity: 1.2,
  g: 9.81,
  beltEfficiency: 0.92,
  gearEfficiency: 0.95,
} as const

/** Final reduction: driven shaft → wheel axle, two stages of spur gears (module in mm). */
export const GEARS = {
  module: 2.5,
  width: 18,
  /** stage 1: pinion on the driven shaft → counter gear */
  z1: 16,
  z2: 40,
  /** stage 2: counter pinion → wheel gear */
  z3: 14,
  z4: 54,
  /** direction of the counter shaft and the wheel axle from the previous shaft, in the xz plane */
  angle1Deg: -30,
  angle2Deg: 10,
  /** heights of the two gear planes (y, mm) */
  y1: -150,
  y2: -170,
} as const

export const MODEL = {
  maxStep: 1 / 240,
  /** model time = scaled dt × timeBase, so the default 0.5× animation speed is real time */
  timeBase: 2,
  /** the sliding face follows its equilibrium with this lag, s */
  shiftLag: 0.3,
  /** on-screen spin = ω × this */
  visualFactor: 0.02,
  animDefault: 0.5,
  throttleDefault: 30,
  speedDefault: 55,
  slopeMax: 25,
  slopeKeyStep: 5,
  throttleKeyStep: 10,
  /** below this speed the scooter counts as stopped, m/s */
  stopSpeed: 0.3,
  /** within this fraction of the pulley speed the clutch counts as locked */
  lockedSlip: 0.05,
  /** shoes start to move out at this fraction of the engagement speed² */
  shoeStart: 0.8,
  /** Space bar twists the grip to full */
  fullThrottle: 100,
  /** a tour step with the grip at this throttle or lower is "off" */
  thrFloor: 0.02,
} as const

/** Shoe clearance to the drum on screen (mm). */
export const SHOE_TRAVEL = 4.5

/** Where each pulley's cone faces sit relative to the belt (mm). */
export const FACES = {
  /** the planar-belt condition holds exactly when the pulleys sit at these radii */
  driveRef: 39,
  drivenRef: 53,
  driveOut: 60,
  driveIn: 21,
  drivenOut: 72,
  drivenIn: 35,
  backThick: 16,
} as const

/** Axial layout, mm (y up). The belt plane is y ≈ 0 and moves a few mm as the ratio changes. */
export const LAYOUT = {
  floorTop: -126,
  floorThick: 7,
  coverTop: 100,
  coverWall: 5,
  coverRadiusDrive: 82,
  coverRadiusDriven: 90,
  crankcaseTop: -62,
  crank: { r: 14, bottom: -62, top: 66 },
  driveHubBottom: -48,
  driveHubR: 24,
  collarR: 19,
  /** drive fixed face: cooling fins on its back */
  fins: { count: 12, h: 11, w: 2.4, rIn: 27, rOut: 58 },
  ramp: { r: 63, topGap: 12, bore: 19.4 },
  nut: { r: 20, h: 8 },
  /** driven side */
  shaft: { r: 11, bottom: -186, top: 86 },
  drivenHubTop: 48,
  retainerY: -104,
  retainerR: 40,
  retainerThick: 8,
  springR: 30,
  springWire: 2.4,
  springTurns: 9,
  /** the sliding face's back seat, mm below the face's rim surface */
  seatDrop: 36,
  boss: { r: 26, len: 8 },
  /** torque cam: a sleeve on the sliding face with helical ribs, and pins on the pulley hub that ride them */
  cam: { sleeveR: 23.5, sleeveLen: 54, ribR: 24.5, ribWire: 2, pins: 2, pinR: 3, pinY: -62 },
  collarDrivenR: 20,
  boreClear: 0.4,
  carrier: { y: 50, thick: 7, r: 44 },
  shoeY: 62,
  shoeH: 16,
  liningH: 12,
  liningIn: 44.5,
  shoeIn: 37,
  /** radius of the shoe's lining at rest */
  shoeOut: 50.5,
  shoeSpanDeg: 96,
  drum: { rIn: 55, wall: 5, y0: 48, y1: 78, capThick: 6 },
  springRing: { r: 46, wire: 1.6 },
  wheelHub: { y: -214, r: 62, thick: 14, studs: 5, studR: 38 },
  gearCaseTop: -133,
  gearCaseBottom: -190,
  gearCasePad: 14,
} as const

/** Exploded view: world-space offset per part (units). */
export const EXPLODE: Record<string, [number, number, number]> = {
  'cvt-cover': [0, 5, 2],
  crankshaft: [0, -2, 0],
  'drive-fixed-face': [0, -2.5, 0],
  'drive-sliding-face': [0, 1.5, 0],
  'weight-rollers': [0, 4, 0],
  'ramp-plate': [0, 7, 0],
  'drive-belt': [0, 1, 4],
  'driven-fixed-face': [0, 3.5, 0],
  'driven-sliding-face': [0, -2, 0],
  'torque-spring': [0, -4.5, 0],
  'helix-cam': [0, -6.5, 0],
  'clutch-carrier': [0, 6, 0],
  'clutch-shoes': [0, 8, 0],
  'clutch-spring': [0, 9.5, 0],
  'clutch-drum': [0, 12, 0],
  'driven-shaft': [0, 0, 2],
  'reduction-pinion': [0, -2, 0],
  'counter-gear': [0, -2, 0],
  'counter-pinion': [0, -3.5, 0],
  'wheel-gear': [0, -5, 0],
  'gear-case': [0, -7, 0],
  'wheel-hub': [0, -8, 0],
}

export const AUDIO = { engineLoad: 0 } as const

/** Camera positions in scene units. */
export const VIEWS = [
  { id: 'overview', position: [7.7, 1.8, 31], target: [7.7, -2.1, 0] },
  { id: 'section', position: [5.2, 0.6, 22], target: [5.2, -0.5, 0] },
  { id: 'variator', position: [-0.4, 2.5, 10.5], target: [0, 0.7, 0] },
  { id: 'rollers', position: [1, 4.5, 6], target: [0, 1.5, 0] },
  { id: 'driven', position: [10.5, 0.7, 12], target: [9.5, -1.3, 0] },
  { id: 'clutch', position: [10.2, 4.5, 8.5], target: [9.5, 2.1, 0] },
  { id: 'gears', position: [15.4, -1.8, 10.5], target: [13, -6, -0.8] },
  { id: 'top', position: [7.7, 17, 15], target: [7.7, -1, 0] },
] as const
