// Single source of truth for the split air conditioner (docs/mechanisms/air-conditioner.md). Pure data: no three.js.
// Scene units: 1 unit = 100 mm. The wall is the YZ plane at x = 0: the indoor unit hangs on its −X side
// (its long axis runs along Z, so the camera on +Z sees a cross-section), the outdoor unit stands on the
// +X side. The cutaway plane at z = 0 removes the half of each housing that faces the camera.

export const UNIT_MM = 100

/** Physics (SI units). A fixed-speed split system with an R32-like refrigerant. */
export const PHYS = {
  /** compressor cooling capacity at the reference temperatures, W (≈ 12 000 BTU/h) */
  qNom: 3200,
  /** indoor coil: heat transfer per kelvin at full fan speed, W/K */
  uaEvap: 220,
  /** outdoor coil, W/K */
  uaCond: 360,
  /** fraction of the Carnot COP a real cycle reaches */
  eta: 0.45,
  /** capacity of the compressor rises with evaporating temperature and falls with condensing temperature */
  teRef: 7,
  tcRef: 45,
  kTe: 0.03,
  kTc: 0.012,
  teMin: -5,
  tcMax: 70,
  /** smallest temperature lift used in the COP formula, K (keeps COP finite) */
  minLift: 6,
  superheat: 5,
  subcool: 5,
  /** refrigerant: isentropic exponent and compressor isentropic efficiency */
  gamma: 1.18,
  etaIs: 0.7,
  /** saturation pressure, bar absolute: ln P = A − B / T(K). Fitted to R32, within 2% from 0 to 50 °C. */
  psatA: 10.918,
  psatB: 2411,
  /** the room: heat capacity of air + furniture + walls, J/K */
  roomC: 200_000,
  /** heat leaking in from outside, W/K, and heat from people and appliances, W */
  uaEnv: 130,
  qInt: 300,
  /** thermostat: switches on at set + hyst, off at set − hyst, K */
  hyst: 1,
  /** the compressor will not restart sooner than this after stopping, s */
  minOff: 120,
  /** indoor fan: share of full airflow (and so of the evaporator coil's heat transfer) */
  fanFactor: { '1': 0.6, '2': 0.8, '3': 1 } as Record<string, number>,
} as const

export const MODEL = {
  /** sub-step of the thermal model, s */
  maxStep: 2,
  /** model time = scaled dt × timeBase: at the default 0.5× animation speed one real second is a model minute */
  timeBase: 120,
  animDefault: 0.5,
  /** the compressor ramps up and down with this time constant, s of model time */
  runTau: 20,
  /** fans ramp with this rate, 1/s of display time */
  fanRate: 2.5,
  /** display spin, rad per display second at full speed */
  wBlower: 14,
  wFanOut: 11,
  wComp: 16,
  /** flap swing, rad/s of display time */
  wSwing: 1.1,
  setMin: 16,
  setMax: 30,
  setDefault: 24,
  outMin: 20,
  outMax: 46,
  outDefault: 35,
  roomDefault: 30,
} as const

export const FAN_IDS = ['1', '2', '3'] as const

/** Display range of the temperature tints (K away from the part's own surroundings). */
export const TINT = { coldSpan: 15, hotSpan: 25, coldGain: 1.1, hotGain: 1.3 } as const

export const DIMS = {
  segments: { round: 48, small: 12, tube: 10 },
  wall: {
    x: [-0.2, 0.2] as [number, number],
    y: [-0.6, 11] as [number, number],
    z: [-6.5, 6.5] as [number, number],
  },

  indoor: {
    x: [-3.8, -0.2] as [number, number],
    y: [5.4, 9.6] as [number, number],
    z: [-5, 5] as [number, number],
    shell: 0.18,
    /** side silhouette of the white body (x, y): flat against the wall, a softly bulging front, a slot for the outlet */
    profile: [
      [-0.2, 7.5],
      [-0.2, 9.6],
      [-3.8, 9.6],
      [-3.95, 7.6],
      [-3.6, 5.4],
      [-3.1, 5.4],
      [-3.1, 5.65],
      [-0.9, 5.65],
      [-0.9, 5.4],
      [-0.2, 5.4],
      [-0.2, 7.5],
    ] as [number, number][],
    round: 0.55,
    bevel: 0.45,
    /** air leaves through the bottom opening, enters through the top one */
    outlet: [-3.1, -0.9] as [number, number],
    intake: [-3.2, -0.8] as [number, number],
  },
  filter: {
    x: [-3.35, -0.65] as [number, number],
    y: 9.1,
    z: [-4.5, 4.5] as [number, number],
    bar: 0.05,
    zPitch: 0.3,
    xBars: 11,
  },
  /** inverted-V coil: two slanted slabs meeting at the apex (x, y of the slab centre line) */
  evap: {
    apex: [-2.0, 8.5] as [number, number],
    footL: [-3.4, 7.2] as [number, number],
    footR: [-0.6, 7.2] as [number, number],
    thick: 0.5,
    finT: 0.03,
    finPitch: 0.15,
    finCount: 52,
    tubesPerLeg: 5,
    rowOffset: 0.12,
    tubeR: 0.07,
    tubeZ: [-4.2, 4.2] as [number, number],
  },
  blower: {
    c: [-2.0, 6.7] as [number, number],
    r: 0.8,
    z: [-4.6, 4.6] as [number, number],
    blades: 20,
    bladeR: 0.66,
    bladeW: 0.24,
    bladeT: 0.04,
    tilt: 0.45,
    ringRi: 0.55,
    ringW: 0.05,
    hubR: 0.14,
  },
  louvres: {
    pivot: [-3.1, 5.45] as [number, number],
    flapLen: 2.2,
    flapT: 0.06,
    flapZ: [-4.8, 4.8] as [number, number],
    slats: {
      count: 29,
      z0: -4.2,
      pitch: 0.3,
      size: [1.6, 0.25, 0.03] as [number, number, number],
      at: [-2.0, 5.62] as [number, number],
      tilt: 0.15,
    },
    /** flap angle below horizontal, rad: shut, wide open, and how far it swings when running */
    open: 0.55,
    swing: 0.25,
  },
  sensor: {
    pos: [-3.5, 8.85, -0.6] as [number, number, number],
    bulbR: 0.09,
    stemR: 0.04,
    top: 9.42,
  },
  valve: {
    pos: [-3.4, 8.0, 0.5] as [number, number, number],
    bodyR: 0.16,
    bodyLen: 0.6,
    actuator: {
      x: [-3.38, -2.98] as [number, number],
      size: [0.4, 0.35, 0.35] as [number, number, number],
      dy: 0.1,
    },
    outR: 0.07,
  },

  outdoor: {
    x: [5.0, 12.2] as [number, number],
    y: [0.4, 6.0] as [number, number],
    z: [-2, 2] as [number, number],
    shell: 0.18,
    /** corner radius of the case seen from the front, and the rounding of its edges */
    corner: 0.55,
    bevel: 0.14,
    /** thickness of the front panel with the round opening */
    panel: 0.3,
    /** round opening in the front panel, in front of the fan */
    opening: { c: [9.675, 3.25] as [number, number], r: 1.9 },
  },
  condenser: {
    x: [7.45, 11.9] as [number, number],
    y: [0.85, 5.65] as [number, number],
    z: [-1.55, -1.05] as [number, number],
    finT: 0.03,
    finPitch: 0.1,
    finCount: 44,
    rows: 12,
    tubeR: 0.09,
  },
  fan: {
    c: [9.675, 3.25] as [number, number],
    z: -0.5,
    r: 1.7,
    blades: 5,
    hubR: 0.35,
    pitch: 0.5,
    bladeT: 0.04,
    /** outline of one blade as [radius, sideways] points */
    outline: [
      [0.3, -0.1],
      [0.9, -0.3],
      [1.5, -0.42],
      [1.7, -0.2],
      [1.7, 0.12],
      [1.2, 0.22],
      [0.6, 0.2],
      [0.3, 0.1],
    ] as [number, number][],
    motor: { r: 0.3, len: 0.5, z: -0.8 },
    struts: { count: 3, len: 1.95, w: 0.06, z: -0.9 },
  },
  guard: { z: 1.7, rings: [0.55, 1.0, 1.45, 1.85] as number[], spokes: 12, wire: 0.03, hubR: 0.3 },
  compressor: {
    cx: 6.3,
    y0: 1.1,
    /** shell profile as [radius, height above y0], revolved about the vertical axis */
    profile: [
      [0.001, 0],
      [0.55, 0],
      [0.78, 0.25],
      [0.8, 0.5],
      [0.8, 1.9],
      [0.7, 2.3],
      [0.45, 2.55],
      [0.001, 2.6],
    ] as [number, number][],
  },
  motor: {
    /** height above y0 of the motor centre */
    cy: 1.4,
    h: 0.95,
    statorRi: 0.45,
    statorRo: 0.66,
    rotorR: 0.4,
    magnets: 4,
    shaftR: 0.09,
    shaftLen: 1.9,
  },
  pipe: { suction: 0.1, discharge: 0.08, liquid: 0.07 },
} as const

/** Refrigerant paths in the order the refrigerant flows (all numbers in scene units). */
export const PATHS = {
  /** the coil, along the slab centre lines, just in front of the cut face */
  evap: [
    [-3.4, 7.25, 0.18],
    [-2.0, 8.5, 0.18],
    [-0.6, 7.25, 0.18],
  ] as [number, number, number][],
  suction: [
    [-0.6, 7.25, 0.18],
    [-0.6, 7.25, 1.0],
    [4.5, 7.25, 1.0],
    [4.5, 2.9, 1.0],
    [5.5, 2.9, 1.0],
    [5.5, 2.9, 0],
  ] as [number, number, number][],
  discharge: [
    [6.3, 3.65, 0],
    [6.3, 5.3, 0],
    [7.45, 5.3, 0],
    [7.45, 5.3, -1.0],
  ] as [number, number, number][],
  /** four passes through the coil, top to bottom */
  condenser: [
    [7.45, 5.3, -1.0],
    [11.8, 5.3, -1.0],
    [11.8, 4.0, -1.0],
    [7.45, 4.0, -1.0],
    [7.45, 2.7, -1.0],
    [11.8, 2.7, -1.0],
    [11.8, 1.4, -1.0],
    [7.45, 1.4, -1.0],
  ] as [number, number, number][],
  liquid: [
    [7.45, 1.4, -1.0],
    [7.45, 0.8, -1.0],
    [7.45, 0.8, 1.6],
    [4.0, 0.8, 1.6],
    [4.0, 9.3, 1.6],
    [-3.4, 9.3, 1.6],
    [-3.4, 8.3, 1.6],
    [-3.4, 8.3, 0.5],
  ] as [number, number, number][],
  /** from the bottom of the expansion valve into the coil inlet */
  valveOut: [
    [-3.4, 7.7, 0.5],
    [-3.4, 7.25, 0.18],
  ] as [number, number, number][],
}

/** Exploded view: world-space offset per part (docs §4). */
export const EXPLODE: Record<string, [number, number, number]> = {
  wall: [0, -1.0, -1.5],
  'indoor-housing': [0, 2.8, -1.0],
  filter: [0, 1.5, 0],
  'evaporator-coil': [0, 0.7, 0],
  'blower-fan': [0, -1.2, 0],
  louvres: [0, -2.4, 0],
  'temp-sensor': [-1.6, 1.0, 0],
  'expansion-valve': [-1.8, 0.4, 0],
  'suction-line': [0, 0.8, 0.6],
  'liquid-line': [0, 1.2, 0.6],
  'discharge-line': [0, 0.8, 0.6],
  'outdoor-housing': [1.0, 2.2, -1.0],
  'fan-guard': [0, 0, 2.4],
  'condenser-fan': [0, 0, 1.2],
  'condenser-coil': [1.2, 0, -0.6],
  compressor: [0, 1.6, 0],
  'compressor-motor': [0, 3.0, 0],
}

export const AUDIO = { hum: 0.02, humFreq: 100, wind: 0.22 } as const

export const VIEWS = [
  { id: 'overview', position: [4.0, 5.8, 24], target: [4.0, 5.2, 0] },
  { id: 'indoor', position: [-1.8, 7.8, 11], target: [-1.8, 7.6, 0] },
  { id: 'outdoor', position: [8.6, 3.6, 13.5], target: [8.6, 3.3, 0] },
  { id: 'compressor', position: [5.2, 3.0, 7], target: [6.3, 2.5, 0] },
  { id: 'valve', position: [-2.4, 8.5, 7.5], target: [-3.2, 8.0, 0.5] },
  { id: 'top', position: [4.0, 17, 6], target: [4.0, 4, 0] },
] as const
