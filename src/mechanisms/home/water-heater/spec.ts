// Single source of truth for the instant water heater (docs/mechanisms/water-heater.md). Pure data: no three.js.
// Scene units: 1 unit = 100 mm. The wall is the XY plane at the back (z < 0); the heater hangs on it and
// the camera on +Z looks at the front. The cutaway plane at z = 0 removes the front half of the housing,
// so the chamber, the flow sensor and the thermal cut-out are all centred on z = 0.

export const UNIT_MM = 100

export const KNOB_IDS = ['off', 'low', 'mid', 'high'] as const
export type KnobId = (typeof KNOB_IDS)[number]

/** Physics (SI units). */
export const PHYS = {
  /** mains voltage, V */
  volts: 230,
  /** water: specific heat J/(kg·K); 1 litre weighs 1 kg */
  cWater: 4186,
  /** element power for each knob position, W (low = element A, mid = element B, high = both) */
  knobPower: { off: 0, low: 1800, mid: 2700, high: 4500 } as Record<KnobId, number>,
  /** the supply gives this much with the tap fully open, L/min */
  qMax: 8,
  /** the flow switch closes at this flow and opens again a little lower (hysteresis), L/min */
  switchOn: 1.5,
  switchOff: 1.2,
  /** heat capacity of the water in the chamber, the element and the steel, J/K */
  chamberC: 1800,
  /** heat leaking from the chamber to the housing, W/K, and the temperature there, °C */
  loss: 20,
  ambient: 28,
  /** water cannot get hotter than this at the chamber pressure, °C */
  boil: 100,
  /** the bimetal thermal cut-out opens here and closes again once cooled to `cutoutClose`, °C */
  cutoutOpen: 85,
  cutoutClose: 60,
  /** pressure relief valve lifts at this chamber temperature, °C */
  reliefTemp: 95,
  /** earth leakage breaker */
  elcbTripMa: 30,
  testMa: 35,
  /** insulation fault: resistance of the leak path, Ω; of the earth wire, Ω; of a human body, Ω */
  faultOhm: 50,
  earthOhm: 0.5,
  bodyOhm: 1500,
  /** a touched surface above this voltage is dangerous, V */
  safeTouchV: 50,
  /** water is scalding above this at the shower head, °C */
  scaldTemp: 45,
} as const

export const MODEL = {
  /** sub-step of the thermal model, s of model time */
  maxStep: 1,
  /** model time = scaled dt × timeBase: at the default 0.5× animation speed one real second is 4 s of model time */
  timeBase: 8,
  animDefault: 0.5,
  tapDefault: 50,
  inletMin: 5,
  inletMax: 35,
  inletDefault: 25,
  /** animation rates, 1/s of display time */
  rateTap: 6,
  ratePiston: 7,
  rateReed: 14,
  rateDisc: 9,
  rateGlow: 3,
  rateKnob: 9,
  rateLever: 12,
  rateRelief: 10,
  /** how long the earth wire stays lit after a leak trips the breaker, s of display time */
  leakFlash: 1.4,
  /** falling speed of the drops, units per display second */
  dropSpeed: 2.2,
} as const

/** Display range of the temperature tints (K away from the part's own surroundings). */
export const TINT = {
  coldSpan: 20,
  hotSpan: 40,
  coldGain: 0.9,
  hotGain: 1.1,
  /** water in the chamber looks neutral at this temperature, °C */
  waterNeutral: 32,
  elementGain: 1.6,
} as const

export const DIMS = {
  segments: { round: 48, small: 14, tube: 10, spring: 10 },
  wall: {
    x: [-4, 4] as [number, number],
    y: [-4.2, 4.4] as [number, number],
    z: [-0.8, -0.64] as [number, number],
    round: 0.12,
  },
  housing: {
    x: [-1.2, 1.2] as [number, number],
    y: [0, 3.4] as [number, number],
    z: [-0.6, 0.6] as [number, number],
    corner: 0.5,
    shell: 0.1,
    backT: 0.1,
    coverT: 0.12,
    bevel: 0.04,
    ringBevel: 0.03,
    /** ELCB openings in the front cover */
    testHole: { x: -0.85, y: 2.85, r: 0.12 },
    leverHole: { x: -0.52, y: 2.85, w: 0.2, h: 0.46 },
  },
  knob: { x: 0.3, z: -0.27, r: 0.26, h: 0.2, pointerW: 0.05, pointerL: 0.18, skirt: 0.06 },
  /** knob angle (rad, about Y) for each position */
  knobAngle: { off: -1.05, low: -0.35, mid: 0.35, high: 1.05 } as Record<KnobId, number>,

  // ---- water path ----
  tap: {
    /** valve body sits in the horizontal supply pipe */
    x: -2.0,
    y: -1.0,
    z: -0.35,
    bodyR: 0.16,
    bodyLen: 0.55,
    stemR: 0.05,
    stemH: 0.22,
    leverLen: 0.62,
    leverGrip: 0.075,
  },
  pipe: { r: 0.09, bend: 0.25, small: 0.07 },
  /** the supply pipe from the wall, through the valve, to the bottom of the flow sensor */
  inletPath: [
    [-3.2, -1.0, -0.62],
    [-3.2, -1.0, -0.35],
    [-0.7, -1.0, -0.35],
    [-0.7, -1.0, 0],
    [-0.7, 0.18, 0],
  ] as [number, number, number][],
  sensor: {
    x: -0.7,
    y: [0.25, 1.25] as [number, number],
    r: 0.2,
    wall: 0.035,
    nipple: { r: 0.1, h: 0.14 },
    /** piston at rest: bottom edge y, radius, disc thickness; the magnet hangs below it */
    piston: { y: 0.5, r: 0.15, h: 0.12, rodR: 0.03, rodH: 0.18 },
    magnet: { r: 0.09, h: 0.1 },
    /** piston travel at full flow, and the flow at which it reaches the end stop, L/min */
    stroke: 0.35,
    qSat: 4,
    spring: { top: 1.2, r: 0.1, wire: 0.018, turns: 6 },
  },
  reed: { dx: 0.26, len: 0.13, wire: 0.02, gap: 0.05, tip: 0.04 },
  /** pipe from the top of the sensor into the side of the chamber */
  connectPath: [
    [-0.7, 1.3, 0],
    [-0.7, 1.5, 0],
    [-0.1, 1.5, 0],
  ] as [number, number, number][],
  chamber: {
    x: 0.35,
    y: [0.8, 2.5] as [number, number],
    r: 0.4,
    wall: 0.04,
    flangeR: 0.44,
    flangeY: [2.42, 2.5] as [number, number],
    /** inlet boss on the left side */
    boss: { y: 1.5, r: 0.1, len: 0.12 },
  },
  water: { r: 0.355, y: [0.9, 2.4] as [number, number] },
  element: {
    coilR: 0.19,
    tubeR: 0.034,
    turns: 5,
    y: [1.0, 2.25] as [number, number],
    /** terminals stick out of the top cap: centre post and a rear post */
    postTop: 2.65,
    postR: 0.035,
    rearZ: -0.19,
    pointsPerTurn: 14,
  },
  cutout: {
    /** body along X, touching the left wall of the chamber */
    y: 1.9,
    x: [-0.33, -0.04] as [number, number],
    r: 0.13,
    wall: 0.03,
    disc: { x: -0.2, r: 0.1, dome: 0.06 },
  },
  relief: {
    dx: -0.25,
    dz: -0.15,
    nutR: 0.1,
    nutH: 0.07,
    bodyR: 0.065,
    bodyH: 0.2,
    capR: 0.085,
    capH: 0.07,
    lift: 0.07,
  },
  outlet: { dx: 0.25 },
  outletPath: [
    [0.6, 2.45, 0],
    [0.6, 2.78, 0],
    [0.95, 2.78, 0],
    [0.95, -0.15, 0],
  ] as [number, number, number][],

  // ---- electrical ----
  elcb: {
    x: [-1.02, -0.3] as [number, number],
    y: [2.5, 3.2] as [number, number],
    z: [-0.25, 0.25] as [number, number],
    round: 0.07,
    button: { r: 0.09, len: 0.44, press: 0.07 },
    lever: { len: 0.4, w: 0.1, d: 0.08, tilt: 0.38 },
  },
  wiring: { r: 0.026 },
  earthWire: {
    r: 0.03,
    path: [
      [0.2, 1.0, -0.36],
      [-0.3, 0.9, -0.38],
      [-0.95, 0.9, -0.38],
      [-1.0, 2.0, -0.38],
      [-1.0, 2.7, -0.28],
    ] as [number, number, number][],
  },
  cord: {
    r: 0.07,
    path: [
      [-0.98, 2.88, -0.05],
      [-1.6, 2.88, -0.15],
      [-2.2, 2.45, -0.25],
      [-2.8, 2.7, -0.33],
      [-3.1, 3.0, -0.37],
      [-3.1, 3.2, -0.37],
    ] as [number, number, number][],
  },
  plug: { x: -3.1, y: 3.5, z: -0.37, w: 0.5, h: 0.7, d: 0.34, round: 0.08 },
  socket: { x: -3.1, y: 3.5, w: 0.9, h: 0.9, round: 0.12 },

  // ---- shower ----
  hosePath: [
    [0.95, -0.05, 0],
    [0.95, -0.6, 0.05],
    [1.05, -1.1, 0.2],
    [1.35, -1.5, 0.35],
    [1.8, -1.7, 0.45],
    [2.1, -1.9, 0.45],
    [2.15, -2.2, 0.45],
  ] as [number, number, number][],
  hoseR: 0.075,
  hoseNut: { r: 0.11, h: 0.1 },
  head: {
    x: 2.15,
    y: -2.4,
    z: 0.45,
    /** profile (radius, height above the face) from the neck down to the face */
    profile: [
      [0.06, 0.25],
      [0.085, 0.17],
      [0.2, 0.12],
      [0.38, 0.05],
      [0.46, -0.02],
      [0.46, -0.12],
      [0.3, -0.16],
      [0, -0.16],
    ] as [number, number][],
    faceY: -0.16,
    nozzle: {
      r: 0.024,
      h: 0.04,
      /** [ring radius, nozzle count] */
      rings: [
        [0, 1],
        [0.09, 6],
        [0.18, 11],
        [0.26, 16],
      ] as [number, number][],
    },
  },
  drops: { count: 42, r: 0.028, stretch: 2.2, fall: 1.4, spread: 0.55, startR: 0.4 },
} as const

/** The reed switch sits where the magnet is when the flow switch closes. */
export const REED = (() => {
  const { piston, magnet, stroke, qSat, x } = DIMS.sensor
  const { dx, len, gap } = DIMS.reed
  const y = piston.y - magnet.h / 2 + stroke * Math.min(1, PHYS.switchOn / qSat)
  return { x: x + dx, y, topY: y + gap / 2 + len, botY: y - gap / 2 - len }
})()

/** Internal wiring: ELCB → reed switch → thermal cut-out → element terminal (all in series). */
export const WIRES: [number, number, number][][] = [
  [
    [-0.33, 2.52, 0.16],
    [-0.33, 2.3, 0.16],
    [REED.x, 2.0, 0.16],
    [REED.x, REED.topY + 0.12, 0.12],
    [REED.x, REED.topY, 0.0],
  ],
  [
    [REED.x, REED.botY, 0.0],
    [REED.x + 0.03, REED.botY - 0.1, 0.12],
    [-0.25, 0.62, 0.16],
    [-0.25, 1.85, 0.16],
    [-0.3, 1.92, 0.1],
  ],
  [
    [-0.2, 1.98, 0.1],
    [-0.2, 2.62, 0.14],
    [0.2, 2.65, 0.1],
    [0.35, 2.65, 0],
  ],
]

/** Water path in the order the water flows (for the glowing tubes). */
export const PATHS = {
  inlet: DIMS.inletPath,
  /** the water goes around the piston and past the coil, so these tubes skip the sensor and keep to the chamber wall */
  chamber: [
    [-0.7, 1.3, 0],
    [-0.7, 1.5, 0],
    [0.02, 1.5, 0],
    [0.02, 2.36, 0],
    [0.6, 2.36, 0],
    [0.6, 2.78, 0],
  ] as [number, number, number][],
  outlet: [[0.6, 2.78, 0], [0.95, 2.78, 0], ...DIMS.hosePath] as [number, number, number][],
}

/** Exploded view: world-space offset per part. */
export const EXPLODE: Record<string, [number, number, number]> = {
  wall: [0, 0, -2.2],
  housing: [0, 0.6, 2.8],
  'temp-knob': [0, 1.6, 0.4],
  'flow-sensor': [-0.9, 0, 0.6],
  'flow-piston': [-1.3, 0.2, 0.6],
  'flow-magnet': [-1.3, -0.4, 0.6],
  'flow-spring': [-1.3, 0.8, 0.6],
  'reed-switch': [-0.8, 0.0, 1.0],
  'heating-chamber': [0.5, 0.0, 0.5],
  'chamber-water': [0.5, 0, 1.4],
  'heating-element': [0.5, 1.2, 0.9],
  'thermal-cutout': [-0.8, 0.2, 0.6],
  'bimetal-disc': [-1.1, 0.2, 0.6],
  'relief-valve': [-0.4, 1.0, 0.6],
  elcb: [-0.6, 1.2, 0.8],
  'test-button': [-0.8, 1.3, 1.3],
  'reset-lever': [-0.5, 1.3, 1.4],
  wiring: [0, 0, 1.2],
  'earth-wire': [0, 0, 0.9],
  'shower-hose': [0.5, -0.5, 0.5],
  'shower-head': [0.7, -1.0, 0.5],
  'shower-nozzles': [0.7, -1.4, 0.5],
}

export const AUDIO = { hum: 0.02, humFreq: 100, water: 0.3 } as const

export const VIEWS = [
  { id: 'overview', position: [-0.2, 0.1, 16], target: [-0.2, -0.1, 0] },
  { id: 'tap', position: [-1.5, -0.6, 7], target: [-1.5, -0.9, -0.3] },
  { id: 'sensor', position: [-0.6, 0.9, 4.2], target: [-0.6, 0.85, 0] },
  { id: 'chamber', position: [0.3, 1.8, 6.4], target: [0.3, 1.7, 0] },
  { id: 'safety', position: [0.0, 2.1, 5.0], target: [0.0, 2.1, 0] },
  { id: 'elcb', position: [-0.6, 2.9, 4.8], target: [-0.6, 2.75, 0.2] },
  { id: 'shower', position: [1.6, -1.7, 8.5], target: [1.6, -2.0, 0.3] },
] as const
