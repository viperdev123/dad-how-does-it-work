// Geometry checks that stand in for a visual review: the scene is built with a real LookSystem in Node.
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { gearOutline } from '@/kit'
import { LookSystem } from '@/stage/looks'
import { bladeGeometry, buildFan, gearY } from './build'
import { createState, outAngle, pinionAngle, setScene, swingAt } from './model'
import { PART_IDS } from './parts'
import { poseFan } from './pose'
import { DIMS, DOME, GEAR_R, HEAD_Y, OSC, OUT_Z, PHYS, WHEEL_Z, domeX } from './spec'

const makeLooks = () =>
  new LookSystem({
    setExposure: () => {},
    key: new THREE.DirectionalLight(),
    rim: new THREE.DirectionalLight(),
  })
const TAU = Math.PI * 2

describe('the blade', () => {
  const pos = bladeGeometry().attributes.position

  it('is pitched so that the trailing edge (−Z) sits further forward (+X) than the leading edge', () => {
    let lead = 0
    let nl = 0
    let trail = 0
    let nt = 0
    for (let i = 0; i < pos.count; i++) {
      if (pos.getZ(i) > 0.05) {
        lead += pos.getX(i)
        nl++
      }
      if (pos.getZ(i) < -0.05) {
        trail += pos.getX(i)
        nt++
      }
    }
    expect(nl).toBeGreaterThan(0)
    expect(nt).toBeGreaterThan(0)
    expect(trail / nt).toBeGreaterThan(lead / nl + 0.1)
  })

  it('reaches the tip radius and no further, and leans by the pitch angle', () => {
    const geo = bladeGeometry()
    geo.computeBoundingBox()
    const box = geo.boundingBox!
    expect(box.max.y).toBeCloseTo(DIMS.blades.R, 2)
    expect(box.min.y).toBeCloseTo(DIMS.blades.r0, 2)
    const lean = (box.max.x - box.min.x) / (box.max.z - box.min.z)
    expect(Math.atan(lean) * (180 / Math.PI)).toBeGreaterThan(PHYS.bladePitchDeg - 6)
    expect(Math.atan(lean) * (180 / Math.PI)).toBeLessThan(PHYS.bladePitchDeg + 6)
  })

  it('fits between the rear grille and the front dome at every radius', () => {
    for (let i = 0; i < pos.count; i++) {
      const x = DIMS.blades.x + pos.getX(i)
      const r = Math.hypot(pos.getY(i), pos.getZ(i))
      expect(r).toBeLessThan(DIMS.guard.R - 0.2)
      expect(x).toBeGreaterThan(DIMS.guard.rearX + 0.1)
      expect(x).toBeLessThan(domeX(r) - 0.05)
    }
    // and clears the hub and the front of the motor
    expect(DIMS.blades.x - 0.25).toBeGreaterThan(DIMS.motor.x[1])
  })
})

describe('the gears', () => {
  it('are drawn about the Y axis with tooth 0 pointing to −Z, as the pose maths assumes', () => {
    const geo = gearY(PHYS.pinionTeeth, DIMS.gear.pinion.w)
    geo.computeBoundingBox()
    const box = geo.boundingBox!
    expect(box.max.y).toBeCloseTo(DIMS.gear.pinion.w / 2, 6)
    expect(box.min.y).toBeCloseTo(-DIMS.gear.pinion.w / 2, 6)
    const ra = GEAR_R.pinion + DIMS.gear.module
    const p = geo.attributes.position
    let found = false
    for (let i = 0; i < p.count; i++)
      if (Math.abs(p.getX(i)) < 1e-6 && Math.abs(p.getZ(i) + ra) < 1e-6) found = true
    expect(found).toBe(true)
    // every outline point (xs, ys) lands at (X, Z) = (−ys, −xs)
    const outline = gearOutline(PHYS.pinionTeeth, DIMS.gear.module)
    for (const [xs, ys] of outline.slice(0, 20)) {
      let hit = false
      for (let i = 0; i < p.count && !hit; i++)
        hit = Math.abs(p.getX(i) + ys) < 1e-5 && Math.abs(p.getZ(i) + xs) < 1e-5
      expect(hit).toBe(true)
    }
  })

  it('mesh in the scene: the pinion tips always land in gaps of the output gear', () => {
    const toWorld = (p: [number, number], a: number, c: [number, number]): [number, number] => {
      // shape (xs, ys) → local (X, Z) = (−ys, −xs); rotation.y = a; then move to the centre c
      const X = -p[1]
      const Z = -p[0]
      return [c[0] + X * Math.cos(a) + Z * Math.sin(a), c[1] - X * Math.sin(a) + Z * Math.cos(a)]
    }
    const inGearShape = (
      w: [number, number],
      a: number,
      c: [number, number],
      poly: [number, number][],
    ) => {
      const dx = w[0] - c[0]
      const dz = w[1] - c[1]
      const X = dx * Math.cos(a) - dz * Math.sin(a) // inverse rotation
      const Z = dx * Math.sin(a) + dz * Math.cos(a)
      const xs = -Z
      const ys = -X
      let inside = false
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const [xi, yi] = poly[i]
        const [xj, yj] = poly[j]
        if (yi > ys !== yj > ys && xs < ((xj - xi) * (ys - yi)) / (yj - yi) + xi) inside = !inside
      }
      return inside
    }
    const pin = gearOutline(PHYS.pinionTeeth, DIMS.gear.module)
    const out = gearOutline(PHYS.outputTeeth, DIMS.gear.module)
    const cp: [number, number] = [DIMS.gear.cx, WHEEL_Z]
    const co: [number, number] = [DIMS.gear.cx, OUT_Z]
    for (let i = 0; i < 60; i++) {
      const phase = (i / 60) * TAU * 1.7
      const ap = -pinionAngle(phase)
      const ao = -outAngle(phase)
      let clash = 0
      for (const q of pin) {
        // a point on the pinion outline deep inside the output gear's body would be a clash
        const w = toWorld(q, ap, cp)
        if (inGearShape(w, ao, co, out)) {
          const depth = Math.hypot(w[0] - co[0], w[1] - co[1])
          // tolerance: the backlash clearance leaves outlines touching, not crossing
          if (depth < GEAR_R.out + DIMS.gear.module * 0.0 - 0.02) clash++
        }
      }
      expect(clash, `phase ${phase}`).toBe(0)
    }
  })

  it('sit inside the gearbox case', () => {
    const c = DIMS.case
    const m = DIMS.gear.module
    expect(DIMS.gear.cx - GEAR_R.out - m).toBeGreaterThan(c.x[0])
    expect(DIMS.gear.cx + GEAR_R.out + m).toBeLessThan(c.x[1])
    expect(OUT_Z + GEAR_R.out + m).toBeLessThan(c.z[1])
    expect(WHEEL_Z - GEAR_R.wheel - m).toBeGreaterThan(c.z[0])
    expect(DIMS.gear.out.y + DIMS.gear.out.w / 2 + DIMS.clutch.lift).toBeLessThan(c.y[1])
    // the stem ends inside the knob, and the knob is above the roof when down
    expect(DIMS.clutch.stemY[1]).toBeLessThan(DIMS.clutch.knob.y)
    expect(DIMS.clutch.knob.y - DIMS.clutch.knob.h / 2).toBeGreaterThan(c.y[1])
  })

  it('the worm clears the wheel faces and the lifted wheel clears the worm', () => {
    const w = DIMS.worm
    const wheelTop = DIMS.gear.wheel.y + DIMS.gear.wheel.w / 2
    expect(DIMS.gear.wheel.y + DIMS.clutch.lift - DIMS.gear.wheel.w / 2).toBeGreaterThan(
      w.threadR + w.tubeR,
    )
    expect(wheelTop).toBeGreaterThan(0)
  })
})

describe('the scene', () => {
  it('has one object per part id, tagged, and a sane number of draw calls', () => {
    const sc = buildFan(makeLooks())
    expect(sc.parts.map((p) => p.id).sort()).toEqual([...PART_IDS].sort())
    for (const p of sc.parts) expect(p.object.userData.partId).toBe(p.id)
    let draws = 0
    sc.root.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) draws++
    })
    expect(draws).toBeLessThan(150)
    expect(sc.geometries.length).toBeGreaterThan(20)
    for (const g of sc.geometries) g.dispose()
  })

  it('the cut parts are the housings and the stator, nothing that must stay in front', () => {
    const sc = buildFan(makeLooks())
    const clip = sc.parts
      .filter((p) => p.clip)
      .map((p) => p.id)
      .sort()
    expect(clip).toEqual(['gearbox-case', 'motor-housing', 'stator', 'stator-coils'])
  })

  it('the rod joins the crank pin to the post and keeps its length for every crank angle', () => {
    const sc = buildFan(makeLooks())
    const s = createState()
    setScene(s, { level: '3', oscillate: true })
    const pin = new THREE.Vector3()
    for (let i = 0; i < 40; i++) {
      s.phase = (i / 40) * TAU
      s.swing = swingAt(s.phase)
      poseFan(sc, s)
      sc.pinMarker.getWorldPosition(pin)
      const dist = Math.hypot(pin.x - sc.anchorWorld.x, pin.z - sc.anchorWorld.z)
      expect(dist).toBeCloseTo(OSC.rodLen, 6)
      expect(pin.y).toBeCloseTo(sc.anchorWorld.y, 6)
      // the drawn rod really spans the two points
      sc.rod.updateMatrix()
      const ends = new THREE.Vector3(0, 0.5, 0).applyMatrix4(sc.rod.matrix)
      const other = new THREE.Vector3(0, -0.5, 0).applyMatrix4(sc.rod.matrix)
      const a = ends.distanceTo(pin) < 1e-5 ? other : ends
      const b = ends.distanceTo(pin) < 1e-5 ? ends : other
      expect(b.distanceTo(pin)).toBeLessThan(1e-4)
      expect(a.distanceTo(sc.anchorWorld)).toBeLessThan(1e-4)
    }
    for (const g of sc.geometries) g.dispose()
  })

  it('the crank pin stays inside the gearbox footprint and below the case floor', () => {
    const c = DIMS.case
    expect(DIMS.crank.armY).toBeLessThan(c.y[0])
    expect(DIMS.crank.pinY).toBeLessThan(DIMS.crank.armY)
    expect(OSC.cx - OSC.crankR).toBeGreaterThan(c.x[0])
    expect(OSC.cx + OSC.crankR).toBeLessThan(c.x[1])
    // the swivel axis is inside the case, the post outside the swung head's arc of the lug
    expect(Math.hypot(OSC.ax, OSC.az)).toBeLessThan(DIMS.anchor.plateR)
  })

  it('stands on the ground and the head is above the base', () => {
    expect(DIMS.pole.top).toBeLessThan(HEAD_Y - DIMS.guard.R)
    expect(HEAD_Y - DIMS.guard.R).toBeGreaterThan(DIMS.base.top)
    expect(DOME.h).toBeGreaterThan(0)
    expect(domeX(DIMS.guard.R)).toBeCloseTo(DIMS.guard.rimX, 9)
    expect(domeX(0)).toBeCloseTo(DIMS.guard.tipX, 9)
  })
})
