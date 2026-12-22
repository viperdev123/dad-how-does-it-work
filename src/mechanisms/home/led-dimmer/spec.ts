// Single source of truth for the LED bulb and dimmer (docs/mechanisms/led-dimmer.md). Pure data: no three.js.
// Scene units: 1 unit = 20 mm. The bulb stands on the Y axis (base at the bottom), the cutaway plane is
// z = 0 and the camera on the +Z side looks into the section. The dimmer sits at +X and faces −X.

export const UNIT_MM = 20

export type BulbType = 'led' | 'incandescent' | 'cfl'
export type DimMode = 'phase' | 'pwm'

export const PHYS = {
  mainsV: 230,
  mainsHz: 50,
  /** the dimmer can fire as late as this angle (140°), rad */
  alphaMax: (140 * Math.PI) / 180,
  ambientC: 25,
  /** hot-spot temperature follows its target with this time constant, model s */
  thermalTau: 45,
  /** driver ripple: base + span × (1 − frac)³ */
  rippleBase: 0.04,
  rippleSpan: 0.41,
  /** PWM below pwmVisibleHz flickers fully, above pwmSmoothHz not at all */
  pwmVisibleHz: 200,
  pwmSmoothHz: 2000,
} as const

export interface BulbSpec {
  ratedW: number
  /** lm per W at full power */
  efficacy: number
  /** lm = ratedLm × frac^lmExp */
  lmExp: number
  /** share of the electric power that ends up as heat */
  heatFrac: number
  /** thermal resistance of the hot spot to the air, K/W */
  rthKW: number
  /** how much of the driver/PWM flicker shows (a hot filament smooths it) */
  flickScale: number
}

export const BULBS: Record<BulbType, BulbSpec> = {
  led: { ratedW: 8.5, efficacy: 100, lmExp: 1, heatFrac: 0.72, rthKW: 9, flickScale: 1 },
  incandescent: {
    ratedW: 60,
    efficacy: 14,
    lmExp: 2.1,
    heatFrac: 0.95,
    rthKW: 2.2,
    flickScale: 0.15,
  },
  cfl: { ratedW: 14, efficacy: 60, lmExp: 1.25, heatFrac: 0.75, rthKW: 5, flickScale: 0.5 },
}
export const BULB_TYPES = Object.keys(BULBS) as BulbType[]

export const MODEL = {
  levelDefault: 0.8,
  pwmDefault: 400,
  pwmMin: 100,
  pwmMax: 2000,
  pwmStep: 50,
  /** model time = scaled dt × timeBase (heating of the bulb) */
  timeBase: 15,
  animDefault: 0.5,
  /** the waveform scrolls this many rad/s of mains phase at speed 1 */
  scrollRate: 3,
  /** visual (slow-motion) flicker rate, Hz */
  flickHz: 3,
  /** flow dc is on above this fraction */
  dcMinFrac: 0.01,
  /** dad's remarks */
  lowFrac: 0.25,
  /** the waveform window shows this many mains cycles */
  mainsCycles: 2,
  /** PWM cycles in the window: 3 at pwmMin up to 12 at pwmMax */
  pwmCyclesMin: 3,
  pwmCyclesMax: 12,
  /** glow shaping */
  glowGamma: 0.6,
  keyStep: 0.1,
} as const

// ---------- scene ----------
export const SEG = { round: 40, small: 16, tube: 8, curve: 36 } as const

export const BASE = {
  contact: { r: 0.3, y: [0, 0.22] as const, round: 0.08 },
  y: [0.22, 1.3] as const,
  r: 0.675,
  wall: 0.05,
  ridges: { ys: [0.45, 0.75, 1.05], h: 0.06, w: 0.08 },
} as const

export const NECK = {
  y: [1.3, 2.1] as const,
  r0: 0.675,
  r1: 1.02,
  wall: 0.06,
  round: 0.05,
} as const

export const SINK = {
  y: [2.0, 3.5] as const,
  r0: 1.02,
  r1: 1.18,
  wall: 0.09,
  topPlate: 0.1,
  fins: {
    count: 18,
    y: [2.2, 3.45] as const,
    rOuter: [1.42, 1.25] as const,
    sink: 0.04,
    thick: 0.05,
  },
} as const

export const LEDBOARD = { r: 1.0, y: [3.5, 3.58] as const, round: 0.03 } as const

export const CHIPS = {
  size: [0.2, 0.06, 0.2] as const,
  y: 3.61,
  /** [count, radius] per ring; the first ring is the single centre chip */
  rings: [
    [1, 0],
    [6, 0.38],
    [8, 0.75],
  ] as const,
  round: 0.02,
} as const

export const DIFFUSER = {
  thick: 0.05,
  y0: 3.5,
  r0: 1.18,
  /** widest point */
  rMax: 1.5,
  yMax: 4.75,
  /** the dome's top */
  yTop: 6.15,
  /** cubic control offsets of the shoulder */
  ctrl: [
    [1.35, 3.85],
    [1.5, 4.2],
  ] as const,
} as const

export const PCB = {
  x: [-0.38, 0.38] as const,
  y: [1.55, 3.35] as const,
  z: [-0.56, -0.48] as const,
  round: 0.02,
} as const
const FACE = PCB.z[1]

export const RECT = { w: 0.34, h: 0.34, d: 0.12, x: -0.14, y: 1.95, round: 0.03 } as const
export const CAP = { r: 0.17, len: 0.36, x: 0.18, y: 2.0 } as const
export const IC = { w: 0.46, h: 0.3, d: 0.07, x: 0, y: 2.7, round: 0.02 } as const
export const RES = { r: 0.045, len: 0.3, x: -0.1, y: 3.1 } as const
export const FACE_Z = FACE

export const WIRE = { r: 0.03, bigR: 0.05, tubeSeg: 40 } as const
/** supply wires: from the contact and the screw shell up to the rectifier */
export const SUPPLY_WIRES: readonly (readonly [number, number, number][])[] = [
  [
    [0, 0.2, -0.02],
    [0, 0.9, -0.1],
    [-0.2, 1.55, -0.4],
    [-0.2, 1.85, -0.42],
  ],
  [
    [0.6, 1.1, -0.02],
    [0.35, 1.45, -0.3],
    [-0.08, 1.8, -0.42],
  ],
]
/** from the board's output to the LED board */
export const LED_LEADS: readonly (readonly [number, number, number][])[] = [
  [
    [-0.1, 3.3, -0.5],
    [-0.25, 3.45, -0.4],
    [-0.35, 3.58, -0.25],
  ],
  [
    [0.1, 3.3, -0.5],
    [0.25, 3.45, -0.4],
    [0.35, 3.58, -0.25],
  ],
]

// ---------- the dimmer ----------
export const DIMMER = {
  /** axis height; the dimmer's axis runs along X and the face looks toward −X */
  y: 3.2,
  plate: { x: [8.7, 9.0] as const, r: 2.55, hole: 0.32, round: 0.1 },
  body: { x: [9.0, 11.2] as const, r: 2.3, wall: 0.1 },
  knob: { x: [7.85, 8.7] as const, r: 1.15, round: 0.18, shaftR: 0.22, shaftX: 10.0 },
  pointer: { w: 0.12, len: 0.6, h: 0.05, at: 0.62 },
  /** the knob turns ±sweep as level goes 0..1 */
  sweep: (135 * Math.PI) / 180,
  board: { x: [9.3, 11.0] as const, halfY: 1.7, z: [-1.05, -0.97] as const, round: 0.02 },
  triac: {
    x: 10.35,
    dy: 0.55,
    body: [0.45, 0.6, 0.22] as const,
    tab: [0.45, 0.28, 0.05] as const,
    leg: { r: 0.03, len: 0.35, dx: 0.14 },
    round: 0.03,
  },
} as const

/** mains wires from the dimmer's board out to the lamp: [live, neutral] */
export const MAINS_WIRES: readonly (readonly [number, number, number][])[] = [
  [
    [10.6, 1.9, -0.95],
    [10.6, 0.7, -0.6],
    [10.0, -0.8, -0.3],
    [0.5, -0.8, -0.3],
    [0.12, -0.2, -0.1],
    [0.02, 0.0, -0.02],
  ],
  [
    [10.9, 1.9, -0.95],
    [10.9, 0.5, -0.6],
    [10.3, -1.2, -0.45],
    [1.6, -1.2, -0.45],
    [0.85, -0.5, -0.2],
    [0.62, 0.95, -0.05],
  ],
]
export const WIRE_TINT = [0x6b3b1e, 0x2d5fa8] as const

// ---------- the graphs ----------
export const WAVES = {
  x: [-3, 12] as const,
  z: -0.3,
  samples: 480,
  mains: { y: 11.6, amp: 1.3, hw: 0.07 },
  ghost: { hw: 0.03 },
  current: { y: 7.6, amp: 1.7, hw: 0.07 },
  axisW: 0.04,
  axisThick: 0.03,
  tickH: 0.14,
  glowMains: 0xffb020,
  glowCurrent: 0x35d0a0,
  glowGain: 1.1,
} as const

export const LOOK = {
  glow: { led: 0xfff0d2, cfl: 0xfff4e0, incOn: 0xffd9a0, incDim: 0xff7a1a },
  chipsGain: 1.6,
  domeGain: 0.12,
} as const

export const TINT = {
  pcb: 0x2f7a43,
  cap: 0x1d4f9c,
  resistor: 0xd8b98a,
  neck: 0xf1efe8,
  ledBoard: 0xf4f4f0,
  chip: 0xffe9a8,
  diffuser: 0xffffff,
  plate: 0xeeeeea,
  body: 0xd9d7d0,
  knob: 0x2b2e33,
  ghost: 0x5a6472,
  axes: 0x59616d,
  ic: 0x24262a,
} as const

export const EXPLODE: Record<string, [number, number, number]> = {
  'base-contact': [0, -2.4, 0],
  'screw-base': [0, -1.6, 0],
  neck: [0, -0.8, 0],
  'driver-pcb': [0, -0.2, 0],
  'bridge-rectifier': [0, -0.2, 0.9],
  'smoothing-cap': [0, -0.2, 0.9],
  'driver-ic': [0, -0.2, 0.9],
  resistor: [0, -0.2, 0.9],
  'heat-sink': [0, 0.6, 0],
  'led-board': [0, 1.6, 0],
  'led-chips': [0, 2.3, 0],
  diffuser: [0, 4, 0],
  'wall-plate': [-1.4, 0, 0],
  'dimmer-knob': [-2.6, 0, 0],
  'dimmer-body': [1.4, 0, 0],
  'dimmer-board': [2.4, 0, 0],
  triac: [2.4, 0, 1],
}

export const AUDIO = { hum: 100, humGain: 0.05 } as const

export const VIEWS = [
  { id: 'overview', position: [4.8, 7.0, 27], target: [4.8, 6.3, 0] },
  { id: 'bulb', position: [0, 3.3, 11], target: [0, 3.2, 0] },
  { id: 'driver', position: [0, 2.5, 5.2], target: [0, 2.5, -0.3] },
  { id: 'sink', position: [3.6, 2.8, 6.2], target: [0, 2.8, 0] },
  { id: 'chips', position: [1.6, 8.2, 5.8], target: [0, 3.8, 0] },
  { id: 'dimmer', position: [4.5, 3.8, 7.2], target: [8.8, 3.2, 0] },
  { id: 'dimmer-inside', position: [10.4, 4.2, 6.6], target: [10.2, 3.2, -0.5] },
  { id: 'waves', position: [4.8, 9.6, 21], target: [4.8, 9.6, 0] },
] as const

export const TOUR = { level: 0.8, lowLevel: 0.2, pwmHz: 300 } as const
