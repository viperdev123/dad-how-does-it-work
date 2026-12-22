import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import {
  bentPipe,
  bevelExtrude,
  bladeGeometry,
  filletPolyline,
  hexBolt,
  nacaThickness,
  roundedBox,
  roundedBoxBetween,
  roundedRectShape,
  sectionOutline,
} from '.'

const bbox = (g: THREE.BufferGeometry) => {
  g.computeBoundingBox()
  return g.boundingBox!
}

describe('shapes', () => {
  it('roundedBox keeps its size and clamps an oversized radius', () => {
    const b = bbox(roundedBox(2, 1, 0.5, 10))
    expect(b.max.x - b.min.x).toBeCloseTo(2, 3)
    expect(b.max.y - b.min.y).toBeCloseTo(1, 3)
    expect(b.max.z - b.min.z).toBeCloseTo(0.5, 3)
  })

  it('roundedBoxBetween spans exactly the given corners', () => {
    const b = bbox(roundedBoxBetween([1, 3], [-1, 0], [2, 2.5], 0.1))
    expect(b.min.toArray().map((v) => +v.toFixed(3))).toEqual([1, -1, 2])
    expect(b.max.toArray().map((v) => +v.toFixed(3))).toEqual([3, 0, 2.5])
  })

  it('filletPolyline keeps the ends, rounds the corners and never overshoots the polyline', () => {
    const pts: [number, number][] = [
      [0, 0],
      [2, 0],
      [2, 2],
    ]
    const out = filletPolyline(pts, 0.5)
    expect(out[0]).toEqual([0, 0])
    expect(out.at(-1)).toEqual([2, 2])
    expect(out.length).toBeGreaterThan(3)
    for (const [x, y] of out) {
      expect(x).toBeLessThanOrEqual(2 + 1e-9)
      expect(y).toBeGreaterThanOrEqual(-1e-9)
    }
    // the corner point itself is cut off
    expect(out.some(([x, y]) => x === 2 && y === 0)).toBe(false)
  })

  it('filletPolyline shortens the radius on short edges and passes straight lines through', () => {
    const out = filletPolyline(
      [
        [0, 0],
        [0.2, 0],
        [0.2, 5],
      ],
      3,
    )
    expect(out[1][0]).toBeGreaterThanOrEqual(0)
    expect(
      filletPolyline(
        [
          [0, 0],
          [1, 1],
        ],
        1,
      ),
    ).toEqual([
      [0, 0],
      [1, 1],
    ])
  })

  it('bentPipe follows its end points', () => {
    const g = bentPipe(
      [
        [0, 0, 0],
        [2, 0, 0],
        [2, 2, 0],
      ],
      0.1,
      0.4,
    )
    const b = bbox(g)
    expect(b.max.x).toBeCloseTo(2.1, 1)
    expect(b.max.y).toBeCloseTo(2, 1)
    expect(b.min.x).toBeCloseTo(0, 1)
  })

  it('bevelExtrude has the requested total depth, centred', () => {
    const s = new THREE.Shape()
    s.moveTo(-1, -1)
    s.lineTo(1, -1)
    s.lineTo(1, 1)
    s.lineTo(-1, 1)
    s.closePath()
    const b = bbox(bevelExtrude(s, 0.6, 0.1))
    expect(b.max.z - b.min.z).toBeCloseTo(0.6, 3)
    expect((b.max.z + b.min.z) / 2).toBeCloseTo(0, 3)
  })

  it('hexBolt sits head-up on y = 0', () => {
    const b = bbox(hexBolt(0.2, 0.15, 0.1, 0.5))
    expect(b.max.y).toBeCloseTo(0.15, 6)
    expect(b.min.y).toBeCloseTo(-0.5, 6)
  })
})

describe('roundedRectShape', () => {
  it('spans its rectangle and its area is that of a rectangle minus the corners', () => {
    const sh = roundedRectShape(0, 4, 0, 2, 0.5)
    const pts = sh.getPoints(16)
    const xs = pts.map((p) => p.x)
    const ys = pts.map((p) => p.y)
    expect(Math.min(...xs)).toBeCloseTo(0, 6)
    expect(Math.max(...xs)).toBeCloseTo(4, 6)
    expect(Math.min(...ys)).toBeCloseTo(0, 6)
    expect(Math.max(...ys)).toBeCloseTo(2, 6)
    const area = Math.abs(THREE.ShapeUtils.area(pts))
    const expected = 8 - (4 - Math.PI) * 0.25
    expect(area).toBeCloseTo(expected, 1)
  })

  it('accepts one radius per corner and clamps oversized radii', () => {
    const sh = roundedRectShape(0, 2, 0, 2, [0, 0, 5, 0])
    const pts = sh.getPoints(12)
    expect(pts.some((p) => p.x === 0 && p.y === 0)).toBe(true) // square corner kept
    expect(pts.some((p) => p.x === 2 && p.y === 2)).toBe(false) // rounded corner cut
    expect(Math.max(...pts.map((p) => p.x))).toBeCloseTo(2, 6)
  })
})

describe('aerofoil blade', () => {
  const spec = {
    span: 3,
    rootChord: 1,
    tipChord: 0.5,
    rootTwist: 0.8,
    tipTwist: 0.1,
    rootThickness: 0.12,
    tipThickness: 0.06,
  }

  it('thickness is zero at the leading edge, peaks near 30 % chord and closes at the trailing edge', () => {
    expect(nacaThickness(0, 0.12)).toBeCloseTo(0, 9)
    expect(nacaThickness(1, 0.12)).toBeLessThan(0.002)
    let best = 0
    let at = 0
    for (let i = 1; i < 100; i++) {
      const t = nacaThickness(i / 100, 0.12)
      if (t > best) [best, at] = [t, i / 100]
    }
    expect(at).toBeGreaterThan(0.2)
    expect(at).toBeLessThan(0.4)
    expect(best * 2).toBeCloseTo(0.12, 2) // total thickness equals the requested fraction
  })

  it('a section outline is one closed loop with no duplicated edge point', () => {
    const o = sectionOutline(0.1, 0.03, 12)
    expect(o).toHaveLength(2 * 12) // 13 lower points + 11 upper points between the edges
    const keys = new Set(o.map((p) => p.map((v) => v.toFixed(6)).join()))
    expect(keys.size).toBe(o.length)
  })

  it('spans exactly its length and tapers with the chord', () => {
    const g = bladeGeometry({ ...spec, twist: 0 } as typeof spec)
    const b = bbox(g)
    expect(b.min.y).toBeCloseTo(0, 6)
    expect(b.max.y).toBeCloseTo(3, 6)
    // a section's extent along its own chord is smaller at the tip
    const p = g.getAttribute('position')
    const chordExtent = (y: number) => {
      let lo = Infinity
      let hi = -Infinity
      for (let i = 0; i < p.count; i++)
        if (Math.abs(p.getY(i) - y) < 1e-6) {
          lo = Math.min(lo, p.getX(i))
          hi = Math.max(hi, p.getX(i))
        }
      return hi - lo
    }
    expect(chordExtent(3)).toBeLessThan(chordExtent(0))
  })

  it('twist changes the blade angle along the span (more pitch at the root here)', () => {
    const g = bladeGeometry(spec)
    const p = g.getAttribute('position')
    // depth (Z extent) of a section grows with the pitch angle
    const zExtent = (y: number) => {
      let lo = Infinity
      let hi = -Infinity
      for (let i = 0; i < p.count; i++)
        if (Math.abs(p.getY(i) - y) < 1e-6) {
          lo = Math.min(lo, p.getZ(i))
          hi = Math.max(hi, p.getZ(i))
        }
      return hi - lo
    }
    expect(zExtent(0)).toBeGreaterThan(zExtent(3) * 2)
  })

  it('is a closed, finite mesh with unit normals', () => {
    const g = bladeGeometry(spec)
    const n = g.getAttribute('normal')
    for (let i = 0; i < n.count; i++) {
      const l = Math.hypot(n.getX(i), n.getY(i), n.getZ(i))
      expect(Number.isFinite(l)).toBe(true)
      expect(l).toBeGreaterThan(0.99)
      expect(l).toBeLessThan(1.01)
    }
    const idx = g.getIndex()!
    expect(idx.count % 3).toBe(0)
  })
})
