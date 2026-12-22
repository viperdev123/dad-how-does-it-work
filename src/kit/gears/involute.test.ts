import { describe, expect, it } from 'vitest'
import { gearDims, gearOutline, meshAngle } from './involute'

// Values from docs/mechanisms/manual-gearbox.md §2 (the real spec.ts arrives in phase 2).
const A = 2.6
const TOTAL = 57
const M = (2 * A) / TOTAL
const Z_IN = 25
const Z_IDLER = 18

// [teeth on main shaft, teeth on countershaft]
const FORWARD: Record<string, [number, number]> = {
  in: [25, 32],
  '3': [29, 28],
  '2': [35, 22],
  '1': [42, 15],
  '5': [22, 35],
}
const R: [number, number] = [34, 13]

const idler = (() => {
  const d1 = (M * (R[0] + Z_IDLER)) / 2
  const d2 = (M * (R[1] + Z_IDLER)) / 2
  const y = (d2 * d2 - d1 * d1 - A * A) / (2 * A)
  return { y, z: Math.sqrt(d1 * d1 - y * y) }
})()

type Pt = [number, number]

function pointInPolygon([x, y]: Pt, poly: Pt[]) {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i]
    const [xj, yj] = poly[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}

function distPointSegment(p: Pt, a: Pt, b: Pt) {
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  const l2 = dx * dx + dy * dy
  const t = l2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)) : 0
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy))
}

function minDistance(p: Pt[], q: Pt[]) {
  let d = Infinity
  for (const pt of p)
    for (let i = 0; i < q.length; i++)
      d = Math.min(d, distPointSegment(pt, q[i], q[(i + 1) % q.length]))
  return d
}

/** Gear outline placed in the world (y, z) plane. Matches rotateY(π/2) then rotation.x = a: tooth 0 at world angle a − π/2. */
function worldPolygon(z: number, a: number, [cy, cz]: Pt): Pt[] {
  const c = Math.cos(a - Math.PI / 2)
  const s = Math.sin(a - Math.PI / 2)
  return gearOutline(z, M).map(([x, y]) => [cy + x * c - y * s, cz + x * s + y * c])
}

// deterministic pseudo-random angles
const angles = Array.from(
  { length: 40 },
  (_, i) => ((i * 0.6180339887) % 1) * Math.PI * 2 + i * 0.013,
)

describe('involute gear maths', () => {
  it('every forward pair (and the drive pair) sums to 57 teeth, so one centre distance fits all', () => {
    for (const [, [zm, zc]] of Object.entries(FORWARD)) {
      expect(zm + zc).toBe(TOTAL)
      expect((M * (zm + zc)) / 2).toBeCloseTo(A, 12)
    }
  })

  it('reverse pair does NOT sum to 57: its geometry comes from the idler position', () => {
    expect(R[0] + R[1]).toBe(47)
  })

  it('outline has the right radii', () => {
    const z = 25
    const { ra, rf } = gearDims(z, M)
    const radii = gearOutline(z, M).map(([x, y]) => Math.hypot(x, y))
    expect(Math.max(...radii)).toBeCloseTo(ra, 6)
    expect(Math.min(...radii)).toBeGreaterThanOrEqual(rf - 1e-9)
  })

  describe('rotation direction (sign of d(angle)/dt from meshAngle)', () => {
    const d = (f: (a: number) => number) => f(0.5 + 1e-4) - f(0.5)
    const aCs = (a: number) => meshAngle(a, Z_IN, [0, 0], 32, [-A, 0])

    it('countershaft turns against the input', () => {
      expect(d(aCs)).toBeLessThan(0)
    })
    for (const [g, [zm, zc]] of Object.entries(FORWARD)) {
      if (g === 'in') continue
      it(`forward gear ${g} turns with the input`, () => {
        expect(d((a) => meshAngle(aCs(a), zc, [-A, 0], zm, [0, 0]))).toBeGreaterThan(0)
      })
    }
    it('reverse gear turns against the input, through the idler', () => {
      const aId = (a: number) => meshAngle(aCs(a), R[1], [-A, 0], Z_IDLER, [idler.y, idler.z])
      const aR = (a: number) => meshAngle(aId(a), Z_IDLER, [idler.y, idler.z], R[0], [0, 0])
      expect(d(aId)).toBeGreaterThan(0)
      expect(d(aR)).toBeLessThan(0)
    })
    it('speed ratio follows the tooth counts', () => {
      const dd = d((a) => meshAngle(a, 35, [-A, 0], 22, [0, 0])) / 1e-4
      expect(dd).toBeCloseTo(-35 / 22, 3)
    })
  })

  describe('teeth mesh without overlap (driver → driven)', () => {
    const cs: Pt = [-A, 0]
    const main: Pt = [0, 0]
    const idl: Pt = [idler.y, idler.z]
    const pairs: { name: string; z1: number; p1: Pt; z2: number; p2: Pt }[] = [
      { name: '25→32', z1: 25, p1: main, z2: 32, p2: cs },
      { name: '28→29', z1: 28, p1: cs, z2: 29, p2: main },
      { name: '22→35', z1: 22, p1: cs, z2: 35, p2: main },
      { name: '15→42', z1: 15, p1: cs, z2: 42, p2: main },
      { name: '35→22', z1: 35, p1: cs, z2: 22, p2: main },
      { name: '13→18', z1: 13, p1: cs, z2: 18, p2: idl },
      { name: '18→34', z1: 18, p1: idl, z2: 34, p2: main },
    ]
    for (const { name, z1, p1, z2, p2 } of pairs) {
      it(`${name}: no point inside the other gear, gap 0.004–0.015`, () => {
        for (const a1 of angles) {
          const a2 = meshAngle(a1, z1, p1, z2, p2)
          const g1 = worldPolygon(z1, a1, p1)
          const g2 = worldPolygon(z2, a2, p2)
          expect(
            g2.some((p) => pointInPolygon(p, g1)),
            `g2 in g1 @${a1}`,
          ).toBe(false)
          expect(
            g1.some((p) => pointInPolygon(p, g2)),
            `g1 in g2 @${a1}`,
          ).toBe(false)
          const gap = Math.min(minDistance(g1, g2), minDistance(g2, g1))
          expect(gap).toBeGreaterThan(0.004)
          expect(gap).toBeLessThan(0.015)
        }
      })
    }
  })

  describe('reverse idler', () => {
    it('sits at about (-1.997, 1.279), on the camera side', () => {
      expect(idler.y).toBeCloseTo(-1.997, 3)
      expect(idler.z).toBeCloseTo(1.279, 3)
    })
    it('the two reverse gears on main and counter shafts do not touch', () => {
      const gap = A - gearDims(R[0], M).ra - gearDims(R[1], M).ra
      expect(gap).toBeGreaterThan(0)
      expect(gap).toBeCloseTo(0.274, 2)
    })
  })
})
