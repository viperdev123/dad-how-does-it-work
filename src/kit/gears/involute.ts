import * as THREE from 'three'

const TAU = Math.PI * 2
export const PRESSURE_ANGLE = THREE.MathUtils.degToRad(20)
export const HELIX_ANGLE = THREE.MathUtils.degToRad(22)
/** Tooth thickness at the pitch circle is reduced by 6% (backlash). */
export const BACKLASH_FACTOR = 0.94

const inv = (a: number) => Math.tan(a) - a

export interface GearDims {
  /** pitch radius */ r: number
  /** base radius */ rb: number
  /** addendum (tip) radius */ ra: number
  /** dedendum (root) radius */ rf: number
}

export function gearDims(z: number, m: number): GearDims {
  const r = (m * z) / 2
  return { r, rb: r * Math.cos(PRESSURE_ANGLE), ra: r + m, rf: r - 1.25 * m }
}

/** Pure 2D outline of an involute gear (no three.js): closed polygon, CCW, tooth 0 centred on +X. */
export function gearOutline(z: number, m: number): [number, number][] {
  const { rb, ra, rf } = gearDims(z, m)
  const alpha = PRESSURE_ANGLE
  const psi = (Math.PI / (2 * z)) * BACKLASH_FACTOR // half tooth angle at pitch circle
  const phi = (rx: number) => psi + inv(alpha) - inv(Math.acos(Math.min(1, rb / rx)))
  const r0 = Math.max(rb, rf)
  const N = 6
  const pts: [number, number][] = []
  const P = (rad: number, ang: number) => pts.push([rad * Math.cos(ang), rad * Math.sin(ang)])
  for (let i = 0; i < z; i++) {
    const c = (i * TAU) / z
    P(rf, c - Math.PI / z) // middle of the gap
    if (rf < rb) P(rf, c - phi(rb))
    for (let k = 0; k <= N; k++) {
      const rx = r0 + ((ra - r0) * k) / N
      P(rx, c - phi(rx))
    }
    P(ra, c)
    for (let k = N; k >= 0; k--) {
      const rx = r0 + ((ra - r0) * k) / N
      P(rx, c + phi(rx))
    }
    if (rf < rb) P(rf, c + phi(rb))
  }
  return pts
}

/** Lightening holes are added to gears with more than this many teeth. */
export const LIGHTEN_MIN_TEETH = 30

export function gearShape(z: number, m: number, bore: number, holes = 0) {
  const dims = gearDims(z, m)
  const shape = new THREE.Shape(gearOutline(z, m).map(([x, y]) => new THREE.Vector2(x, y)))
  const hole = new THREE.Path()
  hole.absarc(0, 0, bore, 0, TAU, true)
  shape.holes.push(hole)
  if (holes) {
    const rc = (bore + dims.rf) / 2 + 0.04
    const hr = (dims.rf - bore) * 0.24
    for (let i = 0; i < holes; i++) {
      const h = new THREE.Path()
      const a = (i * TAU) / holes + Math.PI / holes
      h.absarc(rc * Math.cos(a), rc * Math.sin(a), hr, 0, TAU, true)
      shape.holes.push(h)
    }
  }
  return { shape, ...dims }
}

export interface GearGeometryOptions {
  teeth: number
  module: number
  width: number
  bore: number
  /** +1 / -1 helix hand, 0 = spur */
  hand?: 0 | 1 | -1
  helix?: number
  holes?: number
}

/**
 * Extrude a gear along +X, centred on x = 0.
 * Mating helical gears must have opposite hand.
 */
export function gearGeometry(o: GearGeometryOptions): THREE.BufferGeometry {
  const { teeth, module: m, width, bore, hand = 0, helix = HELIX_ANGLE, holes = 0 } = o
  const { shape, r } = gearShape(teeth, m, bore, holes)
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: width,
    steps: hand ? 6 : 1,
    bevelEnabled: false,
    curveSegments: 24,
  })
  g.translate(0, 0, -width / 2)
  if (hand) {
    const p = g.attributes.position
    const k = (hand * Math.tan(helix)) / r
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i)
      const y = p.getY(i)
      const t = p.getZ(i) * k
      const c = Math.cos(t)
      const s = Math.sin(t)
      p.setXY(i, x * c - y * s, x * s + y * c)
    }
    g.computeVertexNormals()
  }
  g.rotateY(Math.PI / 2)
  return g
}

/**
 * Angle of gear 2 so that its teeth sit in gear 1's gaps.
 * p1, p2 are gear centres in the (y, z) plane; angles are rotations about X.
 */
export function meshAngle(
  a1: number,
  z1: number,
  p1: [number, number],
  z2: number,
  p2: [number, number],
): number {
  const base = -Math.PI / 2
  const t = Math.atan2(p2[1] - p1[1], p2[0] - p1[0])
  return -(a1 + base - t) * (z1 / z2) + t + Math.PI - Math.PI / z2 - base
}
