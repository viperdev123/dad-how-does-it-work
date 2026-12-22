import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import type { LookSystem } from '@/stage/looks'
import { buildWasher } from './build'
import { createState, setScene } from './model'
import { PART_IDS } from './parts'
import { poseWasher } from './pose'
import { AXIS, DRIVE, DRUM, HOUSE, PULLEY, TUB, UNIT_MM, WATER } from './spec'

/** just enough of the look system to build the scene without a renderer */
const stubLooks = () =>
  ({
    look: 'studio',
    material: () => new THREE.MeshPhysicalMaterial(),
    mesh(geo: THREE.BufferGeometry) {
      return new THREE.Mesh(geo, new THREE.MeshPhysicalMaterial())
    },
    adopt() {},
  }) as unknown as LookSystem

const E = 1e-3
function build() {
  const sc = buildWasher(stubLooks())
  const state = createState()
  poseWasher(sc, state)
  const box = (id: string) => {
    const o = sc.parts.find((p) => p.id === id)!.object
    o.updateMatrixWorld(true)
    return new THREE.Box3().setFromObject(o)
  }
  return { sc, state, box }
}

describe('scene geometry', () => {
  it('has every part once, each a descendant of the root with a real size', () => {
    const { sc, box, state } = build()
    setScene(state, { phase: 'wash', level: 0.12, w: 1 })
    poseWasher(sc, state)
    expect(sc.parts.map((p) => p.id).sort()).toEqual([...PART_IDS].sort())
    for (const p of sc.parts) {
      let o: THREE.Object3D | null = p.object
      while (o && o !== sc.root) o = o.parent
      expect(o, p.id).toBe(sc.root)
      expect(p.object.userData.partId).toBe(p.id)
    }
    for (const id of PART_IDS) {
      const b = box(id)
      expect(b.isEmpty(), id).toBe(false)
      for (const v of [b.min, b.max]) expect(Number.isFinite(v.x + v.y + v.z), id).toBe(true)
    }
  })

  it('keeps the draw calls low', () => {
    const { sc } = build()
    let meshes = 0
    sc.root.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) meshes++
    })
    expect(meshes).toBeLessThan(60)
  })

  it('nests the drum inside the tub inside the cabinet', () => {
    const { box } = build()
    const drum = box('drum')
    const tub = box('outer-tub')
    const cab = box('cabinet')
    expect(drum.min.y).toBeGreaterThan(tub.min.y)
    expect(drum.max.y).toBeLessThan(tub.max.y)
    expect(drum.min.z).toBeGreaterThan(tub.min.z)
    expect(drum.max.z).toBeLessThan(tub.max.z)
    expect(drum.min.x).toBeGreaterThan(tub.min.x - E)
    expect(tub.max.y).toBeLessThan(HOUSE.topInner)
    expect(tub.min.y).toBeGreaterThan(HOUSE.floor)
    expect(cab.max.y).toBeCloseTo(HOUSE.y[1], 3)
    expect(tub.max.y - tub.min.y).toBeCloseTo(TUB.rOut * 2, 1)
  })

  it('has the water, cloth and lifters inside the drum', () => {
    const { sc, state, box } = build()
    setScene(state, { phase: 'wash', level: 0.12, w: 1, rpm: 52 })
    poseWasher(sc, state)
    const water = box('water')
    const drum = box('drum')
    expect(water.min.y).toBeGreaterThan(drum.min.y)
    expect(water.max.y).toBeLessThan(AXIS.y)
    expect(water.max.z).toBeLessThanOrEqual(DRUM.rIn - WATER.inset + E)
    const lifters = box('lifters')
    expect(lifters.min.y).toBeGreaterThan(drum.min.y - E)
    expect(lifters.max.y).toBeLessThan(drum.max.y + E)
    const clothes = sc.clothes
    const m = new THREE.Matrix4()
    const p = new THREE.Vector3()
    for (let i = 0; i < clothes.count; i++) {
      clothes.getMatrixAt(i, m)
      p.setFromMatrixPosition(m)
      expect(Math.hypot(p.y, p.z)).toBeLessThan(DRUM.rIn)
    }
  })

  it('puts the pulleys and the belt in one plane, with the belt as wide as the groove', () => {
    const { box } = build()
    const big = box('drum-pulley')
    const small = box('motor-pulley')
    const belt = box('drive-belt')
    for (const b of [big, small]) {
      expect(b.min.x).toBeGreaterThan(DRIVE.x[0] - 0.1)
      expect(b.max.x).toBeLessThan(DRIVE.x[1] + E)
    }
    expect(belt.min.x).toBeGreaterThan(DRIVE.beltX[0] - E)
    expect(belt.max.x).toBeLessThan(DRIVE.beltX[1] + 0.1)
    expect((big.max.y - big.min.y) / 2).toBeGreaterThan((PULLEY.drumMm / UNIT_MM) * 0.99)
    expect((big.max.y - big.min.y) / (small.max.y - small.min.y)).toBeGreaterThan(4)
    // the belt wraps both pulleys
    expect(belt.min.y).toBeLessThan(DRIVE.motor.y)
    expect(belt.max.y).toBeGreaterThan(big.max.y - E)
  })

  it('the rear is open: nothing but the drive and hoses reaches behind the cabinet', () => {
    const { box } = build()
    expect(box('cabinet').min.x).toBeLessThan(HOUSE.x[0] + 0.1)
    expect(box('drum-pulley').min.x).toBeGreaterThan(HOUSE.x[0])
  })

  it('the springs hang from the top and the dampers stand on the floor', () => {
    const { box } = build()
    const springs = box('springs')
    const dampers = box('dampers')
    expect(springs.max.y).toBeLessThanOrEqual(HOUSE.topInner + 0.05)
    expect(springs.min.y).toBeGreaterThan(box('outer-tub').max.y - 0.5)
    expect(dampers.min.y).toBeGreaterThan(HOUSE.floor - 0.1)
    expect(dampers.max.y).toBeLessThan(box('outer-tub').min.y + 0.2)
  })

  it('the tub assembly shakes when the load is lopsided, and the springs follow', () => {
    const { sc, state } = build()
    setScene(state, { phase: 'spin', rpm: 200, w: 0.8, unbalanced: true, spinRpm: 1000 })
    let top = 0
    for (let a = 0; a < 6.3; a += 0.3) {
      state.angle = a
      poseWasher(sc, state)
      top = Math.max(top, Math.abs(sc.swing.position.y))
    }
    expect(top).toBeGreaterThan(0.05)
    state.unbalanced = false
    poseWasher(sc, state)
    expect(sc.swing.position.length()).toBe(0)
    expect(sc.springs[0].scale.y).toBeCloseTo(1, 9)
  })
})
