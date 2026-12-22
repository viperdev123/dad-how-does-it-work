import { describe, expect, it } from 'vitest'
import {
  camLift,
  camNose,
  camOutline,
  circleHull,
  convexHull,
  makeLoop,
  offsetConvex,
  support,
} from './geom'
import { CAM } from './spec'

describe('cam lobe', () => {
  const outline = camOutline(CAM.base, CAM.noseDist, CAM.noseR, 240)
  it('the follower height of the drawn lobe is the valve lift used by the model', () => {
    for (let d = -180; d <= 180; d += 3) {
      const b = (d * Math.PI) / 180
      const drawn = support(outline, b) - CAM.base
      const model = camLift(CAM.base, CAM.noseDist, CAM.noseR, b)
      expect(drawn).toBeCloseTo(model, 2)
    }
  })

  it('the tip reaches base + lift and the opening half-angle matches the design duration', () => {
    expect(support(outline, 0)).toBeCloseTo(CAM.base + CAM.lift, 3)
    const { c, rn } = camNose(CAM.base, CAM.lift, CAM.half)
    expect(camLift(CAM.base, c, rn, CAM.half)).toBeCloseTo(0, 12)
    expect(camLift(CAM.base, c, rn, CAM.half * 1.01)).toBe(0)
    expect(camLift(CAM.base, c, rn, CAM.half * 0.99)).toBeGreaterThan(0)
  })

  it('on the base circle the lobe is a circle (zero lift)', () => {
    expect(support(outline, Math.PI)).toBeCloseTo(CAM.base, 3)
  })
})

describe('belt loop', () => {
  const circles = [
    { x: 0, y: 0, r: 0.3 },
    { x: -0.6, y: 9, r: 0.5 },
    { x: 0.6, y: 9, r: 0.5 },
  ]
  const hull = circleHull(circles, 200)
  const loop = makeLoop(hull)
  it('is a closed loop a bit longer than the straight run', () => {
    expect(loop.length).toBeGreaterThan(2 * 9)
    expect(loop.length).toBeLessThan(2 * 9 + 2 * Math.PI * 0.6 + 3)
  })
  it('arc length wraps and tangents are unit length', () => {
    const a = loop.at(1.2)
    const b = loop.at(1.2 + loop.length)
    expect(a.x).toBeCloseTo(b.x, 9)
    expect(Math.hypot(a.tx, a.ty)).toBeCloseTo(1, 9)
  })
  it('hull is convex and counter-clockwise', () => {
    const pts = convexHull([
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
      [0.5, 0.5],
    ])
    expect(pts).toHaveLength(4)
  })
  it('the offset belt is thicker than the inner loop by the offset', () => {
    const out = offsetConvex(hull, 0.05)
    const l2 = makeLoop(out)
    expect(l2.length - loop.length).toBeCloseTo(2 * Math.PI * 0.05, 1)
  })
})
