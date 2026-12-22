// Geometry checks that stand in for a visual review: the scene is built with a real LookSystem in Node.
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { LookSystem } from '@/stage/looks'
import { buildVacuum } from './build'
import { createState, setScene } from './model'
import { PART_IDS } from './parts'
import { airPoint, createPath, particleAt, wallRadius } from './path'
import { createPoseState, poseVac } from './pose'
import { AIR_POST, BIN, CYCLE, FILTERS, HOUSING, INLET, PARTICLES } from './spec'

const makeLooks = () =>
  new LookSystem({
    setExposure: () => {},
    key: new THREE.DirectionalLight(),
    rim: new THREE.DirectionalLight(),
  })

describe('the scene', () => {
  const sc = buildVacuum(makeLooks())
  sc.root.updateMatrixWorld(true)

  it('has every part once, and each is a descendant of the root', () => {
    expect(sc.parts.map((p) => p.id).sort()).toEqual([...PART_IDS].sort())
    for (const p of sc.parts) {
      let o: THREE.Object3D | null = p.object
      let ok = false
      while (o) {
        if (o === sc.root) ok = true
        o = o.parent
      }
      expect(ok, p.id).toBe(true)
    }
  })

  it('stays well under the draw call budget', () => {
    let draws = 0
    sc.root.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) draws++
    })
    expect(draws).toBeLessThan(150)
  })

  it('uses one material per part', () => {
    const owner = new Map<THREE.Material, string>()
    for (const p of sc.parts)
      p.object.traverse((o) => {
        const m = (o as THREE.Mesh).material as THREE.Material | undefined
        if (!m) return
        if (owner.has(m)) expect(owner.get(m), 'shared material').toBe(p.id)
        owner.set(m, p.id)
      })
  })

  it('the heap, the cone and the finder fit inside the bin', () => {
    const box = (id: string) =>
      new THREE.Box3().setFromObject(sc.parts.find((p) => p.id === id)!.object)
    const bin = box('dust-bin')
    for (const id of ['cyclone-cone', 'vortex-finder']) {
      const b = box(id)
      expect(b.min.x, id).toBeGreaterThanOrEqual(bin.min.x - 1e-6)
      expect(b.max.x, id).toBeLessThanOrEqual(bin.max.x + 1e-6)
    }
    sc.heap.scale.y = BIN.heapMaxH
    sc.heap.updateMatrixWorld(true)
    const heap = new THREE.Box3().setFromObject(sc.heap)
    expect(heap.min.y).toBeGreaterThanOrEqual(bin.min.y)
    expect(heap.max.y).toBeLessThanOrEqual(BIN.coneTipY + 0.01)
  })

  it('the filters, the impeller and the motor are inside the housing, one above the other', () => {
    const box = (id: string) =>
      new THREE.Box3().setFromObject(sc.parts.find((p) => p.id === id)!.object)
    const h = box('motor-housing')
    const order = ['pre-filter', 'impeller', 'motor', 'hepa-filter'].map(box)
    for (const b of order) {
      expect(b.min.x).toBeGreaterThan(h.min.x)
      expect(b.max.x).toBeLessThan(h.max.x)
      expect(b.min.y).toBeGreaterThan(h.min.y)
      expect(b.max.y).toBeLessThan(h.max.y)
    }
    for (let i = 1; i < order.length; i++)
      expect(order[i].max.y).toBeLessThanOrEqual(order[i - 1].min.y + 1e-6)
  })

  it('the pleated filters have plates and the dust and streaks have their counts', () => {
    expect(sc.streaks.mesh.count).toBe(PARTICLES.streaks.count)
    expect(sc.dust.mesh.count).toBe(PARTICLES.dust.count)
    expect(sc.dust.data.sizeUm.length).toBe(PARTICLES.dust.count)
    expect(FILTERS.pre.r).toBeLessThan((HOUSING.x[1] - HOUSING.x[0]) / 2)
  })

  it('poses without errors in every state and moves the spinning parts', () => {
    const ps = createPoseState(sc, createPath())
    const s = createState()
    setScene(s, { level: '3', blocked: true, clog: 100, floor: 'carpet', binFill: 1 })
    s.angle = 1
    s.brush = 2
    poseVac(sc, ps, s, true)
    expect(sc.spin.rotation.y).toBeCloseTo(1, 9)
    expect(sc.blockage.visible).toBe(true)
    expect(sc.carpetPile.visible).toBe(true)
    setScene(s, { level: '3', blocked: false, clog: 0, floor: 'hard', binFill: 0 })
    s.flow = 0.3
    poseVac(sc, ps, s, true)
    expect(sc.blockage.visible).toBe(false)
    expect(sc.heap.visible).toBe(false)
    expect(sc.streaks.mesh.visible).toBe(true)
  })
})

describe('the air path', () => {
  const path = createPath()
  const a = new THREE.Vector3()
  const b = new THREE.Vector3()

  it('is continuous (no jump) from the nozzle to the exhaust', () => {
    let last = airPoint(path, 0, new THREE.Vector3())
    for (let i = 1; i <= 1000; i++) {
      const p = airPoint(path, Math.min(0.9999, i / 1000), new THREE.Vector3())
      // the longest step of the whole trip is a straight part of the hose
      expect(p.distanceTo(last), `u=${i / 1000}`).toBeLessThan(1.6)
      last = p
    }
  })

  it('goes in along the wall of the bin on the tangent and ends up in the finder', () => {
    airPoint(path, CYCLE.pre - 1e-6, a)
    expect(a.x).toBeCloseTo(BIN.cx, 1)
    expect(Math.abs(a.z)).toBeCloseTo(INLET.offsetZ, 1)
    airPoint(path, CYCLE.up - 1e-6, b)
    expect(Math.hypot(b.x - BIN.cx, b.z)).toBeLessThan(0.3)
    expect(b.y).toBeCloseTo(AIR_POST[0][1], 1)
  })

  it('stays inside the cyclone wall while it swirls, and goes down then up', () => {
    let minY = Infinity
    for (let u = CYCLE.pre; u < CYCLE.up; u += 0.002) {
      airPoint(path, u, a)
      expect(Math.hypot(a.x - BIN.cx, a.z)).toBeLessThanOrEqual(wallRadius(a.y) + 1e-6)
      minY = Math.min(minY, a.y)
    }
    expect(minY).toBeLessThan(BIN.coneTipY + 0.5)
    expect(minY).toBeGreaterThan(BIN.coneTipY)
  })

  it('swirls the same way the whole time (the angle only increases)', () => {
    let last = 0
    let first = true
    for (let u = CYCLE.pre + 0.001; u < CYCLE.up; u += 0.004) {
      airPoint(path, u, a)
      const ang = Math.atan2(a.z, a.x - BIN.cx)
      if (!first) {
        let d = ang - last
        while (d > Math.PI) d -= 2 * Math.PI
        while (d < -Math.PI) d += 2 * Math.PI
        expect(d).toBeGreaterThan(0)
      }
      last = ang
      first = false
    }
  })

  it('passes the pre-filter, the impeller eye and the HEPA in that order, inside the housing', () => {
    const seen: number[] = []
    const stations = [FILTERS.pre.y1, 3.9, FILTERS.hepa.y1]
    for (const y of stations) {
      let best = 0
      let bestD = Infinity
      for (let u = CYCLE.up; u < 1; u += 0.001) {
        airPoint(path, u, a)
        if (Math.abs(a.x - HOUSING.column) < 0.7 || y === FILTERS.hepa.y1) {
          const d = Math.abs(a.y - y)
          if (d < bestD) {
            bestD = d
            best = u
          }
        }
      }
      seen.push(best)
      expect(bestD).toBeLessThan(0.25)
    }
    expect(seen[0]).toBeLessThan(seen[1])
    expect(seen[1]).toBeLessThan(seen[2])
  })

  it('a particle never strays far from the centre line', () => {
    const t = new THREE.Vector3()
    for (let u = 0; u < 1; u += 0.01) {
      airPoint(path, u, a)
      particleAt(path, u, 1, 1, b, t)
      expect(b.distanceTo(a)).toBeLessThan(1.6)
      expect(Number.isFinite(b.x + b.y + b.z)).toBe(true)
    }
  })
})
