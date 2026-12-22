// Single source of truth for the rice cooker (docs/mechanisms/rice-cooker.md). Pure data: no three.js.
// Scene units: 1 unit = 100 mm. The cooker is round about the Y axis, the lever points to +X, the hinge is
// at the back (−X), and the cutaway plane is z = 0 so the camera on the +Z side looks into the section.

export const UNIT_MM = 100

/** Physics of one cooker (SI-ish: grams, joules, watts, °C). */
export const PHYS = {
  ambientC: 25,
  cookW: 650,
  warmW: 60,
  /** heat capacity of the aluminium pot, J/K */
  potHeatCap: 450,
  cpWater: 4.186,
  cpRice: 1.8,
  /** latent heat of vaporisation, J/g */
  latent: 2260,
  boilC: 100,
  /** heat leaking out through the lid and the walls, W/K */
  lossBase: 1.0,
  /** extra leak with the lid open, W/K at lid = 1 */
  lossOpen: 6,
  /** dry rice soaks up this many grams of water per gram, at most */
  absorbRatio: 1.1,
  /** soaking rate constant, 1/s, between soakStartC and boilC */
  absorbRate: 1 / 120,
  soakStartC: 50,
  /** rice starts to cook (gelatinise) above this and cooks fastest at gelFullC */
  gelStartC: 70,
  gelFullC: 100,
  /** gel time constant at full rate, s */
  gelTau: 150,
  /** the sensor under the pot follows the pot temperature with this time constant, s */
  senseTau: 8,
  /** keep-warm bimetal: closes below warmLowC, opens above warmHighC */
  warmLowC: 60,
  warmHighC: 70,
  /** dry rice weighs this many g per ml */
  riceDensity: 0.85,
  /** cooked rice takes this much volume per gram of absorbed water, ml/g */
  swellPerG: 0.9,
  /** lever and lid follow their targets at this rate, 1/s (model seconds) */
  leverRate: 0.6,
  lidRate: 0.5,
  /** the heater element glow follows the power at this rate, 1/s */
  glowRate: 0.25,
} as const

/** The magnet and the Curie point of the ferrite disc. */
export const MAGNET = {
  curieC: 103,
  /** pull on the ferrite when cold, N */
  pullCold: 5,
  /** the release spring pushes the magnet away with this force, N */
  spring: 0.5,
} as const

/** the temperature at which the lever lets go: Tc (1 − (spring/pull)²) */
export const TRIP_C = MAGNET.curieC * (1 - (MAGNET.spring / MAGNET.pullCold) ** 2)

export const MODEL = {
  /** model seconds per sub-step at most */
  maxStep: 0.25,
  /** model time = scaled dt × timeBase, so the default 0.5× animation speed runs 20× faster than real */
  timeBase: 40,
  animDefault: 0.5,
  waterMin: 100,
  waterMax: 1500,
  waterDefault: 450,
  riceMin: 100,
  riceMax: 800,
  riceDefault: 300,
  sliderStep: 50,
  /** "boiling" is shown from here while there is still free water */
  boilingFromC: 99.5,
  /** the lamp and the bimetal read as "warm" below this pot temperature too */
  coolC: 40,
  /** rice counts as cooked from here */
  doneAt: 0.9,
  /** the ferrite starts to glow orange this close to the Curie point, °C */
  ferriteGlowBand: 25,
} as const

/** Values the tour steps start from. */
export const TOUR = {
  warmupC: 40,
  midC: 62,
  nearBoilC: 99,
  hotC: 100.5,
  boilC: 100,
  dryC: 100.5,
  warmC: 62,
  /** animation speed of the last step, so the click is slow enough to watch */
  clickSpeed: 0.1,
} as const

// ---- the 3D scene ----

export const SEG = { round: 56, small: 14, tube: 10, arc: 24, ring: 64 }

export const BODY = {
  outerR: 1.2,
  innerR: 1.1,
  height: 2.3,
  floor: 0.1,
  /** the thin shelf that carries the heating plate: its top y, its thickness, how far it reaches in */
  shelf: { y: 0.92, thick: 0.05, r: 1.0 },
  /** rounding of the bottom edge, the rim and the other corners */
  edgeR: 0.2,
  rimR: 0.05,
  cornerR: 0.04,
  /** the slot for the lever: x range, y range, half width in z */
  slot: { x: [1.0, 1.4] as [number, number], y: [0.12, 0.52] as [number, number], halfZ: 0.13 },
  /** two plates that carry the lever pin: x range, y top, z centre, thickness */
  bracket: { x: [0.5, 0.6] as [number, number], z: -0.17, thick: 0.04 },
} as const

export const PLATE = {
  y: [0.92, 1.02] as [number, number],
  r: 1.09,
  holeR: 0.17,
  edgeR: 0.03,
} as const

export const HEATER = {
  /** two concentric rings under the plate */
  radii: [0.45, 0.8] as [number, number],
  tubeR: 0.05,
  /** the top of the tube touches the plate */
  y: 0.87,
  glowColor: 0xff4a00,
  glowGain: 2.4,
} as const

export const POT = {
  /** outer radius at the floor and at the rim */
  rBottom: 1.0,
  rTop: 1.05,
  wall: 0.04,
  floorY: 1.02,
  /** the flange sits on the body rim */
  rimY: 2.34,
  flangeR: 1.16,
  flangeThick: 0.04,
  /** soft bottom corner */
  fillet: 0.14,
} as const

export const LID = {
  /** the hinge pin (the lid rotates about it) */
  hinge: { x: -1.25, y: 2.36 },
  /** lid centre is this far from the hinge along x */
  centreX: 1.25,
  rimR: 1.28,
  /** the straight part of the rim, then the dome */
  lipH: 0.07,
  dome: 0.56,
  wall: 0.045,
  /** the hinge barrel along z */
  barrel: { r: 0.07, halfZ: 0.35 },
  openAngle: 1.7,
  /** the handle: x from the lid centre, size, and how far it sinks into the dome */
  handle: { x: -0.5, w: 0.5, h: 0.12, d: 0.14, sink: 0.04 },
} as const

export const VENT = {
  /** x from the lid centre */
  x: 0.45,
  boreR: 0.06,
  tubeR: 0.1,
  /** the chimney from just under the dome surface up */
  y: [0.46, 0.7] as [number, number],
  cap: { r: 0.14, h: 0.05, gap: 0.02 },
  /** the cap lifts this much at full boil */
  lift: 0.07,
} as const

export const WATER = {
  r: 0.955,
  /** minimum height so a thin film still shows */
  minH: 0.01,
  floorY: POT.floorY + POT.wall,
} as const

export const RICE = {
  count: 600,
  seed: 11,
  len: 0.2,
  thick: 0.085,
  spread: 0.9,
  tilt: 0.5,
  rawColor: 0xe8dcb8,
  cookedColor: 0xfffcf0,
  /** the settled bed is this share of the layer height; grains fill the volume */
  bedShare: 0.9,
  /** grain size when fully soaked */
  swell: 1.4,
} as const

export const STEAM = {
  count: 48,
  seed: 5,
  r: 0.07,
  /** the smallest size of a puff, as a share of r */
  minSize: 0.4,
  /** model seconds one puff takes from the surface to the end of its path */
  cycleS: 20,
  /** the puff rises this far above the vent / open pot top */
  rise: 0.9,
  /** the puffs spread sideways by this much (of their start offset) as they rise out of the vent */
  drift: 0.3,
  /** share of the path spent under the lid, before the vent */
  inside: 0.5,
  /** the pot is at full steam above this evaporation, W */
  fullW: 600,
  /** a little steam shows from this temperature */
  startC: 88,
  faintShare: 0.25,
  /** puff spread over the water surface */
  spread: 0.8,
  /** how high the puffs go with the lid open, above the pot rim */
  openRise: 1.0,
  /** jiggle of the vent cap, per model second */
  jiggleHz: 3,
} as const

export const SENSOR = {
  capR: 0.15,
  /** the cap top is just under the pot floor */
  capY: [0.8, 1.02] as [number, number],
  collar: { r: 0.22, y: [0.8, 0.84] as [number, number] },
  spring: { r: 0.19, y: [0.84, 0.92] as [number, number], wire: 0.014, turns: 3 },
  ferrite: { r: 0.12, y: [0.7, 0.8] as [number, number] },
} as const

export const MAGNET_BODY = {
  r: 0.12,
  h: 0.12,
  /** the top of the magnet when latched touches the ferrite */
  topLatched: SENSOR.ferrite.y[0],
  carrier: { x: [-0.55, 0.5] as [number, number], thick: 0.04, halfZ: 0.1 },
} as const

export const RELEASE_SPRING = {
  x: 0.33,
  r: 0.08,
  wire: 0.015,
  turns: 5,
  /** its top is fixed under the plate; this is its free length (magnet dropped) */
  topY: PLATE.y[0],
  free: 0.5,
} as const

export const LEVER = {
  pivot: { x: 0.55, y: 0.379 },
  /** arm from the pivot to the tip under the magnet carrier */
  inner: 0.55,
  thick: 0.05,
  halfZ: 0.07,
  /** angles, rad: pressed = handle down, rest = handle up */
  pressed: -0.25,
  rest: 0.04,
  /** the bar reaches out to this local x; the handle paddle covers handle.x */
  outer: 0.75,
  handle: { x: [0.62, 1.1] as [number, number], thick: 0.1, halfZ: 0.2 },
  pin: { r: 0.045, halfZ: 0.15 },
} as const

export const CONTACTS = {
  base: { x: [-1.0, -0.8] as [number, number], y: [0.1, 0.3] as [number, number], halfZ: 0.1 },
  anchor: { x: -0.9, y: 0.3 },
  /** the leaf rests this far above the carrier top (leaf centre) */
  leafLift: 0.01,
  head: { r: 0.045, h: 0.04 },
  leaf: { thick: 0.02, halfZ: 0.06 },
  /** fixed contact hangs from a bracket under the plate: head centre y, x */
  fixed: { x: -0.5, headY: 0.66 },
  bracketHalf: 0.06,
} as const

export const BIMETAL = {
  z: -0.5,
  base: { x: [-0.8, -0.6] as [number, number], y: [0.1, 0.25] as [number, number], halfZ: 0.08 },
  strip: { len: 0.5, thick: 0.025, halfZ: 0.06 },
  post: { x: -0.2, y: [0.1, 0.25] as [number, number], r: 0.05 },
  /** bend of the strip when hot, rad (positive lifts the tip) */
  bend: 0.3,
  coldC: 25,
  hotC: 75,
} as const

export const LAMP = {
  y: 1.55,
  r: 0.09,
  /** how far the lens sticks out of the wall */
  stick: 0.1,
  squash: 0.6,
  color: 0xffa31a,
  glowGain: 2.2,
} as const

export const SHELL_TINT = 0xe9e4d6
export const LEVER_TINT = 0xc4161c
export const LAMP_TINT = 0x6b4a14

/** Heat rising from the plate through the pot floor (shown while the heater is on). */
export const HEAT_TUBES: [number, number, number][][] = [-0.55, 0.55].map((x) => [
  [x, 0.8, 0],
  [x, 1.4, 0],
])

/** Exploded view: world-space offset per part. */
export const EXPLODE: Record<string, [number, number, number]> = {
  body: [-1.6, 0, -2.4],
  lid: [0, 2.8, 0],
  'steam-vent': [0, 3.0, 0],
  'inner-pot': [0, 1.8, 0],
  water: [0, 1.8, 0],
  rice: [0, 1.8, 0],
  steam: [0, 1.8, 0],
  'heating-plate': [0, 0.9, 0],
  'heater-element': [0, 0.5, 0],
  'thermal-sensor': [0, 0.9, 0],
  'sensor-spring': [0, 0.7, 0],
  'ferrite-disc': [0, 0.5, 0],
  magnet: [0, -0.1, 0],
  'release-spring': [0.4, 0, 0],
  'cook-lever': [1.6, -0.5, 0],
  'power-contacts': [-0.7, -0.5, 0],
  'warm-thermostat': [-0.5, -0.5, 0.6],
  'warm-lamp': [1.4, 0.3, 0],
}

export const AUDIO = {
  boil: 0.45,
  /** full sizzle at this evaporation, W */
  boilFullW: 600,
}

export const VIEWS = [
  { id: 'overview', position: [5.4, 3.6, 9.4], target: [0, 1.35, 0] },
  { id: 'inside', position: [0.6, 1.5, 7.2], target: [0, 1.3, 0] },
  { id: 'pot', position: [2.4, 2.8, 5.0], target: [0, 1.5, 0] },
  { id: 'sensor', position: [0.7, 0.8, 2.9], target: [0, 0.65, 0] },
  { id: 'lever', position: [3.4, 0.9, 3.8], target: [0.9, 0.4, 0] },
  { id: 'lid', position: [3.6, 3.3, 5.0], target: [0, 2.45, 0] },
] as const
