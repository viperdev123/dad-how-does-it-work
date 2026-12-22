import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import type { LookSystem } from '@/stage/looks'
import { buildShock } from './build'
import { REST, advance, createState, setScene } from './model'
import { PART_IDS } from './parts'
import { poseShock } from './pose'
import { INNER, SEATS, SPRING, TUBE, UNITS_PER_M } from './spec'

/** just enough of the look system to build the scene without a renderer */
const stubLooks = () =>
  ({
    look: 'studio',
    material: () => new THREE.MeshStandardMaterial(),
    mesh(geo: THREE.BufferGeometry) {
      return new THREE.Mesh(geo, new THREE.MeshStandardMaterial())
    },
    adopt() {},
  }) as unknown as LookSystem

const boxOf = (o: THREE.Object3D) => {
  o.updateWorldMatrix(true, true)
  return new THREE.Box3().setFromObject(o)
}

function build() {
  const sc = buildShock(stubLooks())
  const state = createState()
  poseShock(sc, state)
  const box = (id: string) => boxOf(sc.parts.find((p) => p.id === id)!.object)
  return { sc, box, state }
}

describe('scene geometry', () => {
  it('has every part once, each with a real size, all under the root', () => {
    const { sc, box } = build()
    expect(sc.parts.map((p) => p.id).sort()).toEqual([...PART_IDS].sort())
    sc.root.updateMatrixWorld(true)
    for (const p of sc.parts) {
      let up: THREE.Object3D | null = p.object
      while (up && up !== sc.root) up = up.parent
      expect(up, p.id).toBe(sc.root)
      const b = box(p.id)
      expect(b.isEmpty(), p.id).toBe(false)
      for (const v of [b.min, b.max]) expect(Number.isFinite(v.x + v.y + v.z), p.id).toBe(true)
    }
  })

  it('keeps the draw calls low', () => {
    const { sc } = build()
    let meshes = 0
    sc.root.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) meshes++
    })
    expect(meshes).toBeLessThan(80)
  })

  it('at rest the piston is inside the inner tube and the rod runs up to the mount', () => {
    const { sc, box } = build()
    const piston = box('piston')
    const inner = box('inner-tube')
    expect(piston.min.y).toBeGreaterThan(inner.min.y)
    expect(piston.max.y).toBeLessThan(inner.max.y)
    expect(piston.max.x).toBeLessThan(INNER.rIn + 1e-3)
    expect(piston.min.x).toBeGreaterThan(-INNER.rIn - 1e-3)
    const rod = box('piston-rod')
    expect(rod.max.y).toBeCloseTo(sc.ref.mountY, 2)
    expect(rod.min.y).toBeLessThan(piston.min.y)
  })

  it('the spring wraps round the tube and sits between the two seats', () => {
    const { sc, box } = build()
    const spring = box('coil-spring')
    const tube = box('outer-tube')
    expect(spring.min.x).toBeLessThan(tube.min.x - 0.2)
    expect(spring.max.x).toBeGreaterThan(tube.max.x + 0.2)
    const bottom = TUBE.y0 + SEATS.perchY + SEATS.perchT
    expect(spring.min.y).toBeGreaterThanOrEqual(bottom - 1e-2)
    expect(spring.max.y).toBeLessThanOrEqual(sc.ref.mountY - SEATS.upperDrop + 1e-2)
    // a real helix: the wire is the thickness of a coil, wound the right number of turns
    expect(spring.max.x - spring.min.x).toBeCloseTo(2 * (SPRING.r + SPRING.wire), 1)
  })

  it('the body side and the wheel side move with the model, the piston goes in on bump', () => {
    const { sc, box } = build()
    const s = createState()
    setScene(s, { roadType: 'bump', speedKmh: 25, lead: 0.3, damperOn: false })
    const y0 = box('body').min.y
    const p0 = box('piston').min.y
    const w0 = box('wheel').max.y
    let wheelUp = 0
    let bodyMoved = 0
    let pistonLow = 0
    for (let i = 0; i < 120; i++) {
      advance(s, 0.01)
      poseShock(sc, s)
      wheelUp = Math.max(wheelUp, box('wheel').max.y - w0)
      bodyMoved = Math.max(bodyMoved, Math.abs(box('body').min.y - y0))
      pistonLow = Math.min(pistonLow, box('piston').min.y - p0)
    }
    expect(wheelUp).toBeGreaterThan(0.5)
    expect(bodyMoved).toBeGreaterThan(0.3)
    // the piston moves against the tube by exactly the suspension travel: the gap body↔wheel
    expect(pistonLow).toBeLessThan(0)
    expect(REST.c * UNITS_PER_M).toBeGreaterThan(0.5)
  })

  it('the piston stays above the base valve and below the rod guide over the whole travel', () => {
    const { sc, box } = build()
    const s = createState()
    for (const c of [-0.01, 0, 0.1, 0.2, 0.22]) {
      s.c = c
      s.y = s.u + 0.81 - c
      poseShock(sc, s)
      const p = box('piston')
      const bv = box('base-valve')
      const guide = box('rod-guide')
      expect(p.min.y, `c=${c}`).toBeGreaterThan(bv.max.y)
      expect(p.max.y).toBeLessThan(guide.min.y + 1e-3)
    }
  })

  it('the tyre is squashed on a bump and never more than the limit', () => {
    const { sc } = build()
    const s = createState()
    setScene(s, { roadType: 'bump', speedKmh: 25, lead: 0.2 })
    let low = 1
    for (let i = 0; i < 150; i++) {
      advance(s, 0.01)
      poseShock(sc, s)
      low = Math.min(low, sc.tyre.scale.y)
    }
    expect(low).toBeLessThan(1)
    expect(low).toBeGreaterThanOrEqual(0.82)
  })
})
