// Single source of truth for the blood-pressure monitor (docs/mechanisms/blood-pressure-monitor.md).
// Pure data: no three.js. Pressures in mmHg, time in seconds.
// Scene units: 1 unit = 40 mm. The arm lies along X (shoulder on the left, elbow on the right), Y is up,
// the cutaway plane is z = 0 and the camera on the +Z side looks into the section.

export const UNIT_MM = 40

/** Physics and the oscillometric method. */
export const PHYS = {
  /** peak-to-peak size of the pulses on the cuff pressure at the maximum of the envelope, snug cuff */
  amp0: 3.0,
  /**
   * Fixed-ratio constants of the oscillometric method. They come from calibrating devices against a
   * reference measurement, they are not a law of physics: the pulse height at the systolic pressure
   * is about 55% of its maximum and at the diastolic pressure about 75%.
   */
  ratioSys: 0.55,
  ratioDia: 0.75,
  /** the beat shape s(φ) = sin²(π φ^beatK): fast rise, slow fall */
  beatK: 0.75,
  /** the artery opens over this pressure band around "arterial pressure = cuff pressure", mmHg */
  openBand: 3,
  /** a loose cuff passes less pressure into the arm: Peff = P (1 − looseLoss (1 − tight)) */
  looseLoss: 0.15,
  /** the pulse height reaching the sensor: c = couplingBase + couplingGain · tight */
  couplingBase: 0.4,
  couplingGain: 0.6,
  /** pulses fade in from zero cuff pressure over this range, so an empty cuff is quiet */
  emptyBand: 15,
  /** the heart cannot make a pulse pressure smaller than this */
  minPulsePressure: 20,
} as const

/** What the monitor itself does. */
export const DEVICE = {
  /** the pump raises the cuff pressure this fast, mmHg/s */
  inflateRate: 22,
  /** it stops this far above the expected systolic pressure */
  targetMargin: 30,
  /** hold time at the top before the valve starts to bleed, s */
  holdTime: 0.8,
  /** the release valve lets the cuff down this fast during the measurement, mmHg/s */
  bleedRate: 3,
  /** stop when the pulses after the maximum fall below this share of the maximum */
  endRatio: 0.5,
  /** or when the cuff gets down to this */
  floorP: 30,
  /** the pulses must be at least this big (mmHg) for the device to trust a maximum */
  minAmp: 0.4,
  /** dumping the cuff: time constant of the exponential fall, s, and the pressure at which it is flat */
  releaseTau: 0.7,
  releaseDone: 2,
  /** the bell fades over this many seconds */
  dingDecay: 1.2,
  /** the pump motor spins up and down at this rate, 1/s */
  pumpRate: 6,
  /** the valve plunger moves at this rate, 1/s */
  valveRate: 10,
  /** the most beats kept for the graph */
  maxBeats: 220,
} as const

export const MODEL = {
  /** model seconds per sub-step at most */
  maxStep: 0.02,
  animDefault: 1,
  sbpMin: 90,
  sbpMax: 200,
  sbpDefault: 120,
  dbpMin: 50,
  dbpMax: 120,
  dbpDefault: 80,
  hrMin: 40,
  hrMax: 140,
  hrDefault: 72,
  tightMin: 40,
  tightMax: 100,
  tightDefault: 100,
  /** blood moves this far along the artery per second at full flow, scene units */
  bloodSpeed: 5,
  /** on-screen pump crank speed at full power, rad/s */
  crankSpin: 38,
  /** each beat's flash fades with this rate, 1/s */
  flashRate: 5,
} as const

/** Per-step shortcuts and key steps of the tour. */
export const TOUR = {
  sbp: 128,
  dbp: 82,
  hr: 72,
} as const

export const AUDIO = {
  pumpBaseHz: 110,
  pumpSpanHz: 70,
  pump: 0.07,
  hiss: 0.25,
  beepHz: 1760,
  beep: 0.08,
} as const

// ---------------------------------------------------------------- scene geometry

/** the plane of the air path inside the monitor */
export const AIR_Z = -1.25

export const SEG = { round: 40, small: 16, ring: 36 } as const

/** The arm: a tapered, rounded cylinder along X. */
export const ARM = {
  x: [-5.6, 3.0] as [number, number],
  /** radius at the shoulder end and at the elbow end */
  rShoulder: 1.28,
  rElbow: 1.02,
  /** length of the rounded end caps */
  cap: 0.8,
  rows: 76,
  skin: 0xe3b08a,
  /** the skin sinks this share of its radius under the full cuff pressure */
  squeeze: 0.1,
  /** pressure that counts as "full" for the drawing */
  squeezeP: 200,
} as const

export const HUMERUS = {
  y: -0.34,
  r: 0.3,
  x: [-5.0, 2.55] as [number, number],
  knobR: 0.46,
  knobLen: 0.45,
  bone: 0xe9dfc8,
} as const

export const ARTERY = {
  y: 0.42,
  r: 0.2,
  x: [-5.2, 2.75] as [number, number],
  rows: 84,
  radial: 22,
  /** it swells by this much with each pulse outside the cuff, share of its radius */
  pulseSwell: 0.16,
  /** a squeezed artery turns into a flat ellipse: z grows by this share of the lost height */
  flatten: 0.9,
  /** lumen never quite reaches zero in the drawing */
  minOpen: 0.04,
  tint: 0xd9777f,
} as const

export const CUFF = {
  /** the bladder runs between these x values */
  x: [-2.8, 0.8] as [number, number],
  /** the cloth runs this much beyond the bladder at each end */
  clothMargin: 0.14,
  clothThick: 0.1,
  /** bladder thickness when empty and when full (P = squeezeP) */
  bladderMin: 0.05,
  bladderMax: 0.42,
  /** super-ellipse exponent of the rounded ends of the bladder and the cloth */
  endPow: 5,
  bladderTint: 0x86cdee,
  clothTint: 0x2b5aa0,
  rows: 64,
  radial: 40,
  /** gap from the arm skin to the inside of the bladder, avoids z-fighting */
  gap: 0.012,
  /** the connector sits at this x and its top is fixed at this y */
  port: { x: 0.35, topY: 2.05, r: 0.15, collarR: 0.21, collarLen: 0.12 },
} as const

/** The hose from the cuff to the monitor, as spline points. */
export const HOSE = {
  r: 0.1,
  points: [
    [0.35, 2.05, 0],
    [0.35, 2.6, -0.2],
    [1.4, 3.0, -0.55],
    [3.2, 2.55, -0.95],
    [4.3, 1.3, -1.25],
    [5.0, 0.35, -1.25],
  ] as [number, number, number][],
} as const

/** Case of the monitor: a rounded body with a sloped lid. Profile in (u = −z, v = y). */
export const CASE = {
  x: [4.6, 9.6] as [number, number],
  /** back, front and the heights of the bottom, back top and front top */
  uBack: 3.0,
  uFront: -0.25,
  yBottom: -1.4,
  yBackTop: 3.0,
  yFrontTop: 1.7,
  wall: 0.14,
  round: 0.3,
  bevel: 0.1,
  tint: 0xe9e7e1,
} as const

/** The sloped lid: angle of the surface and where the display and button sit. */
export const LID = {
  /** surface is y = yFrontTop + slope · (u − uFront) */
  slope: (CASE.yBackTop - CASE.yFrontTop) / (CASE.uBack - CASE.uFront),
  /** distance of the display centre from the front edge along the slope, in u */
  displayU: 1.9,
  buttonU: 0.55,
  buttonX: 8.7,
} as const

export const DISPLAY = {
  w: 3.0,
  h: 2.5,
  thick: 0.06,
  /** x of the plate centre */
  cx: 7.1,
  /** row centres in the display's own up direction, and the digit size */
  rows: [0.85, 0, -0.85] as [number, number, number],
  digit: { w: 0.38, h: 0.62, seg: 0.08, gapSeg: 0.015, pitch: 0.56 },
  /** x of the first digit of a row (display centre = 0) */
  firstX: -0.2,
  iconX: -1.15,
  iconR: 0.17,
  color: 0x9dff8a,
  iconColor: 0xd9d9d4,
} as const

export const BUTTON = {
  r: 0.26,
  h: 0.14,
  press: 0.07,
  tint: 0xc4161c,
} as const

export const PUMP = {
  /** pump axis along Z: motor behind, head in front */
  x: 5.7,
  y: -0.55,
  motorR: 0.55,
  motorZ: [-2.35, -1.45] as [number, number],
  headR: 0.6,
  headZ: [-1.45, -1.05] as [number, number],
  crankR: 0.24,
  pinR: 0.09,
  pinH: 0.1,
  nozzleR: 0.09,
  nozzleTopY: 0.35,
  /** diaphragm dome on the head front that breathes with the stroke */
  domeR: 0.34,
  domeBreath: 0.12,
} as const

export const VALVE = {
  /** solenoid along X */
  x: [7.75, 8.95] as [number, number],
  y: 0.35,
  z: AIR_Z,
  coilR: 0.46,
  flangeR: 0.54,
  flangeLen: 0.1,
  plungerR: 0.14,
  plungerLen: 0.9,
  /** plunger pulls this far into the coil when the valve is open */
  stroke: 0.3,
  ventLen: 0.55,
  ventR: 0.09,
} as const

export const SENSOR = {
  x: 7.0,
  y: -0.7,
  z: AIR_Z,
  w: 0.62,
  h: 0.26,
  d: 0.62,
  domeR: 0.17,
  /** the dome swells this much at full pressure */
  swell: 0.5,
  tint: 0x3b4350,
} as const

export const MANIFOLD = {
  /** main air line (y, z) and the tee positions */
  y: 0.35,
  z: AIR_Z,
  xIn: 5.0,
  xPump: 5.7,
  xTee: 7.0,
  tubeR: 0.075,
  /** the sensor riser goes down to the top of the sensor */
  /** socket in the left wall */
  socketR: 0.15,
} as const

export const BOARD = {
  /** printed board on the back wall */
  x: [5.0, 9.25] as [number, number],
  y: [-1.2, 1.25] as [number, number],
  z: [-2.87, -2.8] as [number, number],
  tint: 0x2f7d4f,
  mcu: { x: 7.1, y: 0.55, w: 0.95, h: 0.95, d: 0.12 },
  /** small parts: a grid of capacitors */
  caps: { count: 14, r: 0.07, h: 0.14, seed: 11, y: [-1.0, -0.2] as [number, number] },
} as const

// ---------------------------------------------------------------- the live graph

export const GRAPH = {
  /** plot area in x and y, and the z of the bars */
  x: [-4.9, 2.9] as [number, number],
  y: [3.95, 6.15] as [number, number],
  z: -1.55,
  /** cuff pressure shown at the left and right edge (the left is higher: time runs to the right) */
  pLeft: 210,
  pRight: 30,
  /** pulse height at the top edge, mmHg */
  ampTop: 4,
  panel: {
    x: [-5.6, 3.7] as [number, number],
    y: [3.45, 6.7] as [number, number],
    z: -1.7,
    thick: 0.14,
  },
  barW: 0.07,
  barD: 0.22,
  ribbon: { h: 0.06, d: 0.12 },
  axis: 0.035,
  tickX: 20,
  tickY: 1,
  tickLen: 0.14,
  /** rolls of the graph colours */
  colors: {
    panel: 0x161d27,
    axes: 0xcfd6de,
    bars: 0x55c2ff,
    ribbon: 0xffb347,
    sys: 0x42d392,
    map: 0xff5e5e,
    dia: 0x7aa7ff,
    cursor: 0xf2f2f2,
    threshold: 0xf2d24b,
  },
  marker: { w: 0.07, coneR: 0.15, coneH: 0.3 },
  threshold: { h: 0.03, d: 0.14 },
} as const

// ---------------------------------------------------------------- blood

export const BLOOD = {
  count: 90,
  seed: 5,
  /** a red cell, drawn as a flat disc */
  r: 0.055,
  flat: 0.5,
  /** the cells stay inside this share of the lumen radius */
  inside: 0.78,
  tint: 0xb3121b,
  /** random sway of the cells in turbulent flow */
  sway: 0.5,
} as const

export const EXPLODE: Record<string, [number, number, number]> = {
  'cuff-sleeve': [0, 2.0, 0.8],
  'cuff-bladder': [0, 1.0, 0.4],
  'cuff-port': [0, 2.0, 0.8],
  humerus: [0, -1.6, 0],
  'monitor-case': [0, 5.0, 0.8],
  display: [0, 5.0, 0.8],
  'display-digits': [0, 5.0, 0.8],
  'start-button': [0, 5.0, 0.8],
}

export const VIEWS = [
  { id: 'overview', position: [2.0, 3.4, 20], target: [2.0, 2.3, -0.8] },
  { id: 'artery', position: [-1.1, 1.2, 8.6], target: [-1.1, 0.4, 0] },
  { id: 'inside', position: [7.1, 1.6, 8.8], target: [7.1, 0.3, -1.4] },
  { id: 'graph', position: [-1.0, 5.2, 11.6], target: [-1.0, 5.0, -1.4] },
  { id: 'screen', position: [7.1, 8.2, 5.2], target: [7.1, 2.4, -1.8] },
] as const
