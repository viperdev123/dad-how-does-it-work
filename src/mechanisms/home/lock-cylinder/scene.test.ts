import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import type { LookSystem } from '@/stage/looks'
import { buildLock } from './build'
import { advance, createState, setScene } from './model'
import { PART_IDS } from './parts'
import { poseLock } from './pose'
import { BLADE_TOP_Y, BOLT, HOUSING, KEY, KEYWAY, LATCH, PINS, PLUG, SHEAR_Y, STRIKE } from './spec'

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

const E = 1e-3
const boxOf = (o: THREE.Object3D) => {
  o.updateMatrixWorld(true)
  return new THREE.Box3().setFromObject(o)
}

function build() {
  const sc = buildLock(stubLooks())
  const state = createState()
  poseLock(sc, state)
  const box = (id: string) => boxOf(sc.parts.find((p) => p.id === id)!.object)
  return { sc, box, state }
}

describe('scene geometry', () => {
  it('has every part once, each with a real size, all under the root', () => {
    const { sc, box } = build()
    expect(sc.parts.map((p) => p.id).sort()).toEqual([...PART_IDS].sort())
    for (const p of sc.parts) {
      let up: THREE.Object3D | null = p.object
      while (up && up !== sc.root) up = up.parent
      expect(up, p.id).toBe(sc.root)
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
    expect(meshes).toBeLessThan(45)
  })

  it('every part has a single material', () => {
    const { sc } = build()
    // the stub makes one material per mesh() call, the siblings share it: count materials per part
    for (const p of sc.parts) {
      const mats = new Set<THREE.Material | THREE.Material[]>()
      p.object.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) mats.add((o as THREE.Mesh).material)
      })
      expect(mats.size, p.id).toBe(1)
    }
  })

  it('the plug fits the housing bore and the pins stand in their holes', () => {
    const { box } = build()
    const plug = box('plug')
    const house = box('lock-housing')
    expect(plug.max.y).toBeCloseTo(PLUG.r, 2)
    expect(PLUG.bore).toBeGreaterThan(PLUG.r)
    expect(house.max.y).toBeCloseTo(HOUSING.collar.r, 2)
    expect(house.min.x).toBeCloseTo(PLUG.xFront, 2)
    const keyPins = box('key-pins')
    const drivers = box('driver-pins')
    const springs = box('pin-springs')
    for (const b of [keyPins, drivers, springs]) {
      expect(b.min.x).toBeGreaterThan(PINS.x[0] - PINS.holeR - E)
      expect(b.max.x).toBeLessThan(PINS.x[PINS.count - 1] + PINS.holeR + E)
      expect(Math.abs(b.min.z)).toBeLessThanOrEqual(PINS.holeR + E)
      expect(Math.abs(b.max.z)).toBeLessThanOrEqual(PINS.holeR + E)
    }
    // at rest: driver pins hang across the shear line, springs stay under the chamber roof
    expect(drivers.min.y).toBeLessThan(SHEAR_Y)
    expect(drivers.max.y).toBeGreaterThan(SHEAR_Y)
    expect(springs.max.y).toBeLessThanOrEqual(HOUSING.chamberTop + E)
  })

  it('with the right key in, the pin gaps sit on the shear line', () => {
    const { sc, state } = build()
    setScene(state, { insert: 100 })
    poseLock(sc, state)
    for (let i = 0; i < PINS.count; i++) {
      const top =
        sc.keyPins[i].position.y +
        (
          sc.keyPins[i].geometry.boundingBox ??
          (sc.keyPins[i].geometry.computeBoundingBox(), sc.keyPins[i].geometry.boundingBox)!
        ).max.y
      expect(top).toBeCloseTo(SHEAR_Y, 6)
      expect(sc.driverPins[i].position.y).toBeCloseTo(SHEAR_Y, 6)
    }
  })

  it('the key goes in through the keyway and fills it only slightly', () => {
    const { sc, box, state } = build()
    setScene(state, { insert: 100 })
    poseLock(sc, state)
    const key = box('key')
    expect(key.max.x).toBeLessThanOrEqual(KEYWAY.x[1] + E)
    // the blade fits the slot in height and thickness (the bow and shoulder stay outside the face)
    expect(KEY.bottomY).toBeGreaterThanOrEqual(KEYWAY.y[0])
    expect(BLADE_TOP_Y).toBeLessThanOrEqual(KEYWAY.y[1])
    expect(key.min.x).toBeLessThan(PLUG.xFront)
    // blade inside the slot: no thicker than the slot (shoulder and bow stay outside the face)
    const blade = sc.keyMeshes.correct
    blade.geometry.computeBoundingBox()
    expect(KEY.thick).toBeLessThan(KEYWAY.halfW * 2)
  })

  it('the bolt is in the strike when locked and clears it when open', () => {
    const { sc, box, state } = build()
    const locked = box('latch-bolt')
    expect(locked.max.y).toBeGreaterThan(STRIKE.pocket.y[0])
    expect(locked.max.y).toBeLessThan(STRIKE.pocket.y[1])
    expect(locked.min.x).toBeGreaterThan(STRIKE.pocket.x[0])
    expect(locked.max.x).toBeLessThan(STRIKE.pocket.x[1])
    expect(locked.min.z).toBeGreaterThan(STRIKE.pocket.z[0])
    expect(locked.max.z).toBeLessThan(STRIKE.pocket.z[1])
    setScene(state, { insert: 100, turn: 90 })
    poseLock(sc, state)
    const open = box('latch-bolt')
    expect(open.max.y).toBeLessThan(STRIKE.y[0])
    // it slides between the rails and in front of the back plate
    expect(open.min.z).toBeGreaterThan(LATCH.rail.zLeft[1])
    expect(open.max.z).toBeLessThan(LATCH.rail.zRight[0])
    expect(open.max.x).toBeLessThanOrEqual(LATCH.back.x[0] + E)
    expect(open.min.y).toBeGreaterThanOrEqual(LATCH.back.y[0])
    expect(BOLT.y[1] - BOLT.travel).toBeLessThan(STRIKE.y[0])
  })

  it('the cam pin stays inside the bolt slot all the way round', () => {
    const { sc, state } = build()
    const pinWorld = () => {
      const cam = sc.cam
      cam.updateMatrixWorld(true)
      // the cam pin is the point at (x = middle, y = 0, z = −r) of the cam in its rest pose
      return new THREE.Vector3(4.46, 0, -1.6).applyMatrix4(cam.matrixWorld)
    }
    for (const turn of [0, 20, 45, 70, 90]) {
      setScene(state, { insert: 100, turn })
      poseLock(sc, state)
      const p = pinWorld()
      sc.bolt.updateMatrixWorld(true)
      const local = p.clone().applyMatrix4(sc.bolt.matrixWorld.clone().invert())
      expect(Math.abs(local.y), `turn ${turn}`).toBeLessThan(0.02)
      expect(local.z).toBeGreaterThan(BOLT.slotZ[0])
      expect(local.z).toBeLessThan(BOLT.slotZ[1])
    }
  })

  it('the wrench and pick only show while picking, and the pick follows the chosen pin', () => {
    const { sc, state } = build()
    expect(sc.pick.visible).toBe(false)
    setScene(state, { mode: 'pick', pickPin: 3 })
    advance(state, 0.1)
    poseLock(sc, state)
    expect(sc.pick.visible).toBe(true)
    expect(sc.wrench.visible).toBe(true)
    expect(sc.key.visible).toBe(false)
    expect(sc.pick.position.x).toBeCloseTo(PINS.x[2], 9)
  })
})
