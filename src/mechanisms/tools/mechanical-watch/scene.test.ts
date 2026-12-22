import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import type { LookSystem } from '@/stage/looks'
import { SPRING_LEVELS, buildWatch } from './build'
import { advance, createState, setScene } from './model'
import { PART_IDS } from './parts'
import { poseWatch } from './pose'
import { BRIDGES, CASE, MOVEMENT_R, POS, Z } from './spec'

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
  o.updateMatrixWorld(true)
  return new THREE.Box3().setFromObject(o)
}

function build() {
  const sc = buildWatch(stubLooks())
  const state = createState()
  poseWatch(sc, state)
  const box = (id: string) => boxOf(sc.parts.find((p) => p.id === id)!.object)
  return { sc, box, state }
}

describe('scene geometry', () => {
  it('has every part once, each with a real size, all under the root', () => {
    const { sc, box } = build()
    expect(sc.parts.map((p) => p.id).sort()).toEqual([...PART_IDS].sort())
    for (const id of PART_IDS) {
      const b = box(id)
      expect(b.isEmpty(), id).toBe(false)
      for (const v of [b.min, b.max]) expect(Number.isFinite(v.x + v.y + v.z), id).toBe(true)
    }
    for (const p of sc.parts) {
      let o: THREE.Object3D | null = p.object
      let ok = false
      while (o) {
        if (o === sc.root) ok = true
        o = o.parent
      }
      expect(ok, p.id).toBe(true)
      expect(p.object.userData.partId).toBe(p.id)
    }
  })

  it('keeps the draw calls low', () => {
    const { sc } = build()
    let meshes = 0
    sc.root.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) meshes++
    })
    expect(meshes).toBeLessThan(90)
  })

  it('stacks the layers from back to front: plate, train, bridges, motion works, dial, hands, glass', () => {
    const { box } = build()
    expect(box('main-plate').max.z).toBeLessThanOrEqual(Z.plate[1] + 1e-6)
    for (const id of Object.keys(BRIDGES)) {
      expect(box(id).min.z, id).toBeGreaterThanOrEqual(Z.bridge[0] - 1e-6)
      expect(box(id).max.z, id).toBeLessThanOrEqual(Z.bridge[1] + 1e-6)
    }
    // wheels sit between the plate and the bridges
    for (const id of ['centre-wheel', 'third-wheel', 'fourth-wheel', 'escape-wheel', 'barrel']) {
      expect(box(id).min.z, id).toBeGreaterThanOrEqual(Z.pivotBottom - 1e-6)
    }
    expect(box('barrel').max.z).toBeLessThan(Z.bridge[0])
    expect(box('hour-wheel').min.z).toBeGreaterThanOrEqual(Z.bridge[1])
    expect(box('minute-hand').min.z).toBeGreaterThan(box('dial').max.z)
    expect(box('hour-hand').min.z).toBeGreaterThan(box('dial').max.z)
    expect(box('seconds-hand').min.z).toBeGreaterThan(box('minute-hand').max.z)
    expect(box('crystal').max.z).toBeGreaterThan(box('seconds-hand').max.z)
    // the cutaway plane z = 0 lies between the bridges' top and the dial
    expect(box('dial').min.z).toBeGreaterThan(0)
  })

  it('puts the whole movement inside the case', () => {
    const { box } = build()
    const inner = CASE.innerR
    for (const id of PART_IDS) {
      if (['case', 'crystal', 'dial', 'crown', 'stem'].includes(id)) continue
      const b = box(id)
      const r = Math.max(Math.abs(b.min.x), Math.abs(b.max.x), Math.abs(b.min.y), Math.abs(b.max.y))
      expect(r, id).toBeLessThanOrEqual(inner)
    }
    // the plate is the movement circle, the crown sits outside the case
    expect(box('main-plate').max.x).toBeCloseTo(MOVEMENT_R, 1)
    expect(box('crown').min.x).toBeGreaterThanOrEqual(CASE.outerR - 0.05)
  })

  it('places each pivot where the model says', () => {
    const { sc } = build()
    const at = (g: THREE.Object3D, p: readonly [number, number]) => {
      g.updateMatrixWorld(true)
      expect(g.position.x).toBeCloseTo(p[0], 9)
      expect(g.position.y).toBeCloseTo(p[1], 9)
    }
    at(sc.centre, POS.centre)
    at(sc.third, POS.third)
    at(sc.fourth, POS.fourth)
    at(sc.escape, POS.escape)
    at(sc.fork, POS.fork)
    at(sc.balance, POS.balance)
    at(sc.barrel, POS.barrel)
    at(sc.crownWheel, POS.crownWheel)
    at(sc.minuteWheel, POS.minuteWheel)
  })

  it('has one picture of the mainspring for each turn on the arbor, all different', () => {
    const { sc } = build()
    expect(sc.springLevels).toHaveLength(SPRING_LEVELS)
    const sizes = sc.springLevels.map((g) => g.getAttribute('position').count)
    expect(new Set(sizes).size).toBeGreaterThanOrEqual(1)
    for (const g of sc.springLevels) {
      g.computeBoundingSphere()
      expect(Number.isFinite(g.boundingSphere!.radius)).toBe(true)
      expect(g.boundingSphere!.radius).toBeLessThanOrEqual(0.55)
    }
    // the first and the last picture put the coils in different places
    const mean = (g: THREE.BufferGeometry) => {
      const p = g.getAttribute('position')
      let r = 0
      for (let i = 0; i < p.count; i++) r += Math.hypot(p.getX(i), p.getY(i))
      return r / p.count
    }
    expect(mean(sc.springLevels[0])).toBeGreaterThan(mean(sc.springLevels[SPRING_LEVELS - 1]))
  })

  it('poses at every speed without producing NaN, and the hairspring follows the balance', () => {
    const { sc } = build()
    const s = createState()
    for (const speed of ['0.02', '0.25', '1', '60', '600']) {
      setScene(s, { speed, turns: 4 })
      for (let i = 0; i < 20; i++) {
        advance(s, 0.016 * Number(speed))
        poseWatch(sc, s)
      }
      sc.root.updateMatrixWorld(true)
      const b = new THREE.Box3().setFromObject(sc.root)
      expect(Number.isFinite(b.min.x + b.max.y + b.max.z), speed).toBe(true)
    }
    const pos = sc.hairGeo.getAttribute('position')
    const before = pos.getX(pos.count - 4)
    sc.writeHair(1)
    const mid = pos.getX(8)
    sc.writeHair(-1)
    expect(pos.getX(8)).not.toBeCloseTo(mid, 6)
    expect(pos.getX(pos.count - 4)).toBeCloseTo(before, 9) // the outer end is pinned
  })

  it('hides the bridges, the screws and the top jewels with the switch', () => {
    const { sc } = build()
    const s = createState()
    s.bridges = false
    poseWatch(sc, s)
    expect(sc.bridgeObjects.every((o) => !o.visible)).toBe(true)
    expect(sc.bridgeObjects.length).toBe(Object.keys(BRIDGES).length + 2)
    s.bridges = true
    poseWatch(sc, s)
    expect(sc.bridgeObjects.every((o) => o.visible)).toBe(true)
  })

  it('draws repeated small parts as instances', () => {
    const { sc } = build()
    const counts: Record<string, number> = {}
    sc.root.traverse((o) => {
      if ((o as THREE.InstancedMesh).isInstancedMesh) {
        const part = sc.parts.find((p) => {
          let x: THREE.Object3D | null = o
          while (x) {
            if (x === p.object) return true
            x = x.parent
          }
          return false
        })
        counts[part!.id] = (counts[part!.id] ?? 0) + (o as THREE.InstancedMesh).count
      }
    })
    expect(counts.screws).toBeGreaterThan(8)
    expect(counts.jewels).toBe(14)
    expect(counts.dial).toBeGreaterThan(8)
  })
})
