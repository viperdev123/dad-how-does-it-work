// Single source of truth for the disc brake (docs/mechanisms/disc-brake.md). Pure data: no three.js.
// Scene units: 1 unit ≈ 63.6 mm (the disc is 280 mm across). The wheel axis is X: the vehicle is on
// the −X side, the wheel on the +X side.

export const UNIT_MM = 63.6

/** Physics of one wheel (quarter car). SI units. */
export const PHYS = {
  massKg: 350,
  wheelR: 0.31,
  /** mean radius at which the pads grip the disc */
  padR: 0.11,
  mu: 0.4,
  muTyre: 1.0,
  g: 9.81,
  pedalMaxN: 400,
  /** return spring: below this pedal force nothing happens in the hydraulics */
  preloadN: 8,
  /** the pads touch the disc once the pedal force reaches this */
  contactN: 15,
  pedalLever: 4,
  masterBoreM: 0.022,
  pistonBoreM: 0.054,
  /** thermal mass of the disc skin, J/K (far lighter than a real disc so one stop visibly heats it) */
  heatCapacity: 500,
  ambientC: 25,
  /** cooling W/K: coolBase + coolAir · v^0.8 */
  coolBase: 10,
  coolAir: 2.2,
  fadeStartC: 300,
  fadeEndC: 600,
  fadeLoss: 0.45,
  /** engine/driver: speed approaches the cruise speed at this rate (1/s), limited to ±accelMax (m/s²) */
  cruiseRate: 0.5,
  accelMax: 3,
} as const

export const MODEL = {
  maxStep: 1 / 120,
  /** model time = scaled dt × timeBase, so the default 0.5× animation speed is real time */
  timeBase: 2,
  pedalPressRate: 14,
  pedalReleaseRate: 9,
  /** on-screen spin = ω × this, so fast wheels do not strobe */
  visualFactor: 0.05,
  animDefault: 0.5,
  forceMin: 50,
  forceDefault: 200,
  cruiseMax: 120,
  cruiseDefault: 80,
  cruiseKeyStep: 10,
  /** the disc starts to glow here, full glow at glowFullC */
  glowStartC: 200,
  glowFullC: 600,
  /** stopped below this speed (m/s) */
  stopSpeed: 0.3,
  /** below this speed it counts as rolling for sound and distance */
  hotC: 200,
} as const

export const TOUR_TEMP_FADE = 480

/** Exaggerated on screen: the real gap is about 0.1 mm. */
export const GAP = 0.12
/** half the thickness of the rubbing disc: the pads rest this far from the centre plane */
export const DISC_HALF = 0.15
export const PAD_THICK = 0.18

export const DIMS = {
  segments: { round: 64, small: 12, tube: 10 },
  disc: {
    ro: 2.2,
    ri: 1.3,
    cheek: 0.09,
    w: 0.3,
    vanes: { count: 36, w: 0.12, len: 0.9, thick: 0.08 },
    /** the hat joining the rubbing ring to the hub: [radius, x] */
    hat: [
      [1.3, 0.1],
      [1.3, 0.15],
      [1.0, 0.62],
      [0.4, 0.62],
      [0.4, 0.7],
      [1.05, 0.7],
      [1.36, 0.15],
    ] as [number, number][],
  },
  /** the hub is a turned part: [radius, x] relative to its centre */
  hub: {
    r: 0.8,
    w: 0.4,
    x: 0.88,
    profile: [
      [0.35, -0.2],
      [0.8, -0.2],
      [0.8, 0.2],
      [0.5, 0.2],
      [0.5, 0.26],
      [0.35, 0.26],
    ] as [number, number][],
  },
  studs: { count: 5, ringR: 0.55, r: 0.07, len: 0.5, x: 1.3, nutR: 0.12, nutLen: 0.16 },
  axle: { r: 0.35, len: 3.9, cx: -1.25 },
  /** pads sit on the disc's mean radius; y is the radial centre, depth is along the rotation */
  pad: { y: 1.75, h: 0.9, depth: 1.5, backing: 0.05 },
  piston: {
    r: 0.38,
    len: 0.55,
    y: 1.75,
    bore: 0.42,
    /** the piston is a cup: [radius, x] from its back to its pad face */
    profile: [
      [0, -0.275],
      [0.38, -0.275],
      [0.38, 0.275],
      [0.3, 0.275],
      [0, 0.275],
    ] as [number, number][],
  },
  caliper: {
    depth: 1.9,
    housing: { x: [-1.55, -0.5] as [number, number], y: [1.1, 2.7] as [number, number] },
    finger: { x: [0.5, 0.82] as [number, number], y: [1.4, 2.7] as [number, number] },
    bridgeY: [2.3, 2.7] as [number, number],
    ear: { y: [1.85, 2.15] as [number, number], z: [0.95, 1.2] as [number, number] },
    cap: { r: 0.5, w: 0.08 },
  },
  bracket: {
    arm: {
      x: [-1.15, 1.05] as [number, number],
      y: [1.3, 2.45] as [number, number],
      z: 1.12,
      thick: 0.1,
    },
    cross: { x: [0.9, 1.05] as [number, number], y: [1.3, 2.45] as [number, number] },
  },
  pins: { r: 0.09, len: 2.7, y: 2.0, z: 1.12, cx: -0.1 },
  pedal: {
    pivot: [-7.7, 5.4] as [number, number],
    len: 3.4,
    w: 0.34,
    d: 0.7,
    pad: { t: 0.2, h: 0.9, d: 0.7 },
    /** where the push rod meets the arm, measured down from the pivot */
    joint: 1.5,
    maxAngle: 0.4,
  },
  pushrod: { r: 0.12, len: 2.2, y: 3.9 },
  master: {
    cx: -4.6,
    y: 3.9,
    len: 2.6,
    ro: 0.78,
    ri: 0.5,
    cap: 0.12,
    rodHole: 0.14,
    pistonR: 0.46,
    pistonLen: 0.6,
    /** rest centre of the piston, measured from the cylinder centre */
    pistonRest: -0.6,
  },
  reservoir: { w: 0.9, h: 0.7, d: 0.9, y: 5.0, x: -4.9, neck: 0.2 },
  line: {
    r: 0.07,
    points: [
      [-3.2, 3.9],
      [-2.9, 3.9],
      [-2.9, 3.3],
      [-2.2, 3.3],
    ] as [number, number][],
  },
  hose: {
    r: 0.11,
    points: [
      [-2.2, 3.3],
      [-1.7, 3.3],
      [-1.2, 3.0],
      [-1.0, 2.7],
    ] as [number, number][],
  },
} as const

/** The oil path drawn as a glowing tube: master piston → line → hose → behind the caliper piston. */
export const OIL_PATH: [number, number, number][] = [
  [-5.2, 3.9, 0],
  [-2.9, 3.9, 0],
  [-2.9, 3.3, 0],
  [-2.2, 3.3, 0],
  [-1.7, 3.3, 0],
  [-1.2, 3.0, 0],
  [-1.0, 2.7, 0],
  [-1.0, 1.75, 0],
  [-1.25, 1.75, 0],
]

/** Soft edges, in scene units (a real casting has no sharp corners). */
export const FINISH = { caliperRound: 0.12, caliperBevel: 0.07, earRound: 0.05, padRound: 0.03 }

/** Exploded view: world-space offset per part (docs §4). */
export const EXPLODE: Record<string, [number, number, number]> = {
  disc: [0, -1.2, 0],
  hub: [1.6, -1.2, 0],
  'wheel-studs': [2.4, -1.2, 0],
  axle: [-1.4, -1.2, 0],
  'caliper-body': [0, 2.2, 0],
  'caliper-bracket': [0, 0, 2.4],
  'slide-pins': [0, 0.8, 2.4],
  piston: [-2.0, 0.6, 0],
  'pad-inner': [-1.1, 0.9, 0],
  'pad-outer': [1.1, 0.9, 0],
  'master-cylinder': [0, 1.2, 0],
  'master-piston': [0, 1.2, 1.6],
  pushrod: [-0.8, 1.2, 0],
  'brake-pedal': [-1.6, 0.6, 0],
  'fluid-reservoir': [0, 2.2, 0],
  'brake-line': [0, 1.2, 0],
  'brake-hose': [0, 0.9, 0],
}

export const AUDIO = { hum: 0.012, humFullSpeed: 20, squeal: 0.6 } as const

export const VIEWS = [
  { id: 'overview', position: [-3.2, 3.4, 17], target: [-3.2, 1.9, 0] },
  { id: 'caliper', position: [1.8, 3.6, 6.2], target: [-0.2, 1.8, 0] },
  { id: 'hydraulics', position: [-4.9, 4.6, 12], target: [-4.9, 3.6, 0] },
  { id: 'disc', position: [4.6, 1.2, 7.4], target: [0.2, 0, 0] },
  { id: 'top', position: [-1.0, 12, 3.5], target: [-1.0, 1.6, 0] },
] as const
