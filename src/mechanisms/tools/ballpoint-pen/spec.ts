// Single source of truth for the click ballpoint pen (docs/mechanisms/ballpoint-pen.md). Pure data: no three.js.
// Lengths are in millimetres. Scene units: 1 unit = UNIT_MM mm. The pen axis is X, measured by `a`
// (mm from the top of the button, toward the tip). The pen is tilted by PEN.tiltDeg so the nib rests on
// the paper. The cutaway plane is z = 0 and the camera looks from +Z.

export const UNIT_MM = 5
export const U = (mm: number) => mm / UNIT_MM

/** Physics of the ratchet, the spring and the ball (SI-ish: N, mm, s). */
export const PHYS = {
  /** the lug (and the plunger) sit at this travel when the pen is retracted, mm */
  restTravel: 0,
  /** travel of the locked (extended) position: the refill moves this far forward, mm */
  lockTravel: 4,
  /** the tip first shows outside the nose cone at this travel, mm (it is hidden by this much at rest) */
  hide: 1,
  /** the button bottoms out here, mm */
  pressTravel: 6.5,
  /** the lug top is free of the slot walls beyond this travel, mm: past it the cam can turn */
  wallTravel: 5,
  /** teeth around the fixed ring: slots, alternately deep (retract) and shallow (lock) */
  slots: 8,
  /** lugs on the cam */
  lugs: 4,
  /** return spring: music wire, mm and MPa */
  spring: {
    shearModulus: 79000,
    wireD: 0.4,
    meanD: 5.3,
    activeCoils: 14,
    /** compression of the spring when the pen is retracted, mm */
    preload: 3,
  },
  /** ball and ink */
  ball: { d: 0.7, lineW: 0.5, film: 0.003 },
  /** the finger pushes the button down at this speed, mm/s */
  fingerSpeed: 45,
  /** viscous drag on the way back up, N·s/mm: the spring returns the button at F / drag */
  returnDrag: 0.012,
  /** write slider range and the speed the paper follows it, mm and mm/s */
  writeMax: 80,
  writeSpeed: 40,
  /** the tip must be at least this far out to touch the paper, mm below lockTravel */
  contactTol: 0.05,
  /** longest list of separate ink runs kept */
  maxRuns: 16,
} as const

export const MODEL = {
  /** the central animation slider starts here */
  animDefault: 0.5,
  /** extra factor for the slow-motion toggle */
  slowFactor: 0.2,
  /** model seconds per sub-step at most */
  maxStep: 0.02,
  /** a travel closer than this to its stop counts as arrived, mm */
  eps: 1e-6,
} as const

/** The pen leans on the paper. Pose origin: the ball front at the locked position touches the paper. */
export const PEN = {
  tiltDeg: 38,
  /** a of the ball front when the pen is locked (= ball centre at rest + ball radius + lock travel) */
  frontLockedA: 129,
} as const

// ---------- shapes (mm, along `a`) ----------
export const BARREL = {
  outerR: 5,
  innerR: 4.2,
  upper: { a0: 8, a1: 88, capThick: 1.2, capHoleR: 3.5, round: 1.1 },
  lower: { a0: 88, a1: 106, spigotA0: 80, spigotR: 4, spigotInnerR: 3.3, boreA1: 92 },
  thread: { pitch: 1.2, r: 0.17, a0: 80.6, a1: 87.4 },
  tint: { upper: 0x2c6fb0, lower: 0x1f4f82 },
} as const

/** Nose cone: outer profile [r, a] from the barrel end to the tip, and the inner bore. */
export const NOSE = {
  a0: 106,
  a1: 126,
  outer: [
    [5, 106],
    [5, 107.5],
    [4.75, 110],
    [4.1, 113],
    [3.2, 116],
    [2.4, 119],
    [1.75, 122],
    [1.35, 125],
    [1.15, 126],
  ],
  holeR: 0.78,
  /** inner bore, from the tip back */
  inner: [
    [0.78, 126],
    [0.78, 124.8],
    [0.95, 123.5],
    [1.2, 122],
    [1.65, 119.5],
    [1.7, 114],
    [3.1, 114],
    [3.1, 113],
    [4.3, 109],
    [4.3, 106],
  ],
  /** the shoulder the spring sits on */
  seatA: 114,
} as const

export const CLIP = {
  collar: { a0: 10, a1: 16, r0: 4.97, r1: 5.3 },
  strip: {
    /** centre line [a, y] with y measured from the pen axis */
    path: [
      [12, 5.5],
      [20, 5.7],
      [34, 5.95],
      [46, 6.3],
      [53, 6.8],
      [55, 7.6],
    ],
    thick: 0.8,
    width: 4.2,
    bend: 3,
  },
  bead: { a: 55.6, y: 7.7, r: 0.8 },
} as const

export const PLUNGER = {
  /** a at rest */
  a0: 0,
  a1: 44,
  outerR: 3.3,
  innerR: 2.2,
  topRound: 1.6,
  flange: { a0: 22, a1: 26, r: 4.1 },
  tint: 0xd8dde3,
} as const

export const CAM = {
  a0: 44,
  a1: 62,
  innerR: 1.7,
  outerR: 3.3,
  /** the lugs ride in the slots; their tops are bevelled to match the ramps */
  lug: { a0: 44, a1: 52, r0: 3.2, r1: 4.05, halfDeg: 7, bevel: 1.2 },
} as const

/** The fixed ring: a top plate, ridges between the slots (bottoms cut as ramps) and stoppers in the shallow slots. */
export const RING = {
  innerR: 3.4,
  outerR: 4.26,
  /** the ceiling of the deep slots: the lug top touches it at rest */
  a0: 44,
  plate: 1,
  /** the tooth tip: the lug top is clear of the walls here (= a0 + wallTravel) */
  tipA: 49,
  /** the other end of each ramp, higher up */
  valleyA: 47.5,
  /** the ceiling of the shallow slots (= a0 + lockTravel) */
  stopA: 48,
  slotHalfDeg: 10,
  tint: 0xd9482b,
} as const

export const REFILL = {
  a0: 16,
  a1: 113,
  outerR: 1.5,
  innerR: 1.2,
  inkA0: 34,
  inkA1: 110,
  collar: { a0: 62, a1: 65, r: 2.4 },
  topRound: 0.5,
} as const

/** Tip: cone, neck, crimped lip and the ball. All `a` at rest (travel 0). */
export const TIP = {
  cone: { a0: 113, a1: 116, r0: 1.5, r1: 0.55 },
  neckR: 0.55,
  /** ball centre at rest, mm */
  ballA: 124.65,
  lip: { a: 0.1, r0: 0.42, r1: 0.3 },
  /** the ring of ink around the ball where the lip meets it */
  film: { a: 124.75, ringR: 0.33, tube: 0.06 },
  /** dots on the ball so the roll can be seen */
  dots: { count: 3, r: 0.085, tiltDeg: 30 },
} as const

export const SPRING = {
  /** the coil sits on the collar and on the nose shoulder */
  a0: 65,
  a1: 114,
  /** drawn a little thicker than the real wire (PHYS.spring.wireD / 2) so it reads on screen */
  wireR: 0.3,
} as const

export const PAPER = {
  x0: -80,
  x1: 100,
  halfZ: 24,
  thick: 0.8,
  round: 0.15,
  tint: 0xf3efe4,
  inkTint: 0x1f3fb8,
  /** the ink line stands this tall on the paper, mm */
  inkThick: 0.06,
} as const

export const SEG = { round: 48, small: 16, tube: 6, helixPerTurn: 20, ball: 24, dot: 8 } as const

/** corner radii (mm) so nothing is a razor-sharp edge */
export const SOFT = {
  barrel: 0.6,
  nose: 0.25,
  plunger: 1.6,
  collar: 0.3,
  cam: 0.3,
  refill: 0.5,
  socket: 0.1,
  bevel: 0.15,
  stopper: 0.1,
} as const

/** exploded view: [along the pen axis, across it (up)] in scene units; turned into world offsets in extras.ts */
export const EXPLODE: Record<string, [number, number]> = {
  plunger: [-9, 5],
  'pocket-clip': [-3, 6],
  'upper-barrel': [-1, 2.5],
  'fixed-teeth': [-2, 8],
  'ratchet-cam': [-4, -6],
  'return-spring': [3, -6],
  'lower-barrel': [4, 2.5],
  'nose-cone': [9, 2.5],
  refill: [3, -11],
  ink: [3, -11],
  'tip-socket': [10, -11],
  ball: [10, -11],
  'ink-film': [10, -11],
}

// World positions: the pen leans 38° with its tip at the origin, the button up and to the left.
export const VIEWS = [
  { id: 'overview', position: [-7, 14, 35], target: [-9, 6.5, 0] },
  { id: 'button', position: [-16, 16.5, 15], target: [-15, 12, 0] },
  { id: 'ratchet', position: [-11.5, 10.5, 7], target: [-12, 9.4, 0] },
  { id: 'spring', position: [-5, 8, 15], target: [-6, 4.8, 0] },
  { id: 'nib', position: [1.5, 3.2, 6.5], target: [-1, 1, 0] },
  { id: 'ball', position: [0.7, 0.9, 2.4], target: [0, 0.2, 0] },
] as const

export const TOUR = { writeEnd: 30 } as const
