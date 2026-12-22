import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import type { LookSystem } from '@/stage/looks'
import { buildCooker } from './build'
import { createState, setScene, advance } from './model'
import { PART_IDS } from './parts'
import { poseCooker, magnetDrop, leverAngle } from './pose'
import { BODY, CONTACTS, LEVER, MAGNET_BODY, PLATE, POT, SENSOR, WATER } from './spec'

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
  const sc = buildCooker(stubLooks())
  const state = createState()
  poseCooker(sc, state)
  const box = (id: string) => boxOf(sc.parts.find((p) => p.id === id)!.object)
  return { sc, box, state }
}

describe('scene geometry', () => {
  it('has every part once, each with a real size, all under the root', () => {
    const { sc, box } = build()
    expect(sc.parts.map((p) => p.id).sort()).toEqual([...PART_IDS].sort())
    // the steam has no puffs until something boils
    for (const id of PART_IDS.filter((i) => i !== 'steam')) {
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
    }
  })

  it('keeps the draw calls low', () => {
    const { sc } = build()
    let meshes = 0
    sc.root.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) meshes++
    })
    expect(meshes).toBeLessThan(40)
  })

  it('stacks body, plate, pot and sensor without overlap', () => {
    const { box } = build()
    const plate = box('heating-plate')
    const pot = box('inner-pot')
    const body = box('body')
    expect(plate.min.y).toBeCloseTo(PLATE.y[0], 3)
    expect(plate.max.y).toBeCloseTo(PLATE.y[1], 3)
    expect(pot.min.y).toBeGreaterThanOrEqual(plate.max.y - 1e-6)
    expect(pot.min.y).toBeCloseTo(POT.floorY, 3)
    // the pot flange rests on the body rim; the pot fits inside the body
    expect(pot.max.y).toBeGreaterThanOrEqual(body.max.y)
    expect(body.max.y).toBeCloseTo(BODY.height, 3)
    const sensor = box('thermal-sensor')
    expect(sensor.max.y).toBeLessThanOrEqual(pot.min.y + 1e-6)
    const ferrite = box('ferrite-disc')
    expect(ferrite.max.y).toBeLessThanOrEqual(sensor.min.y + 1e-6)
    expect(ferrite.min.y).toBeCloseTo(SENSOR.ferrite.y[0], 3)
  })

  it('the magnet touches the ferrite when the lever is pressed and drops when it is up', () => {
    const { sc, box } = build()
    const s = createState()
    setScene(s, { cook: true })
    poseCooker(sc, s)
    const ferrite = box('ferrite-disc')
    const up = box('magnet')
    expect(up.max.y).toBeCloseTo(ferrite.min.y, 3)
    const drop = magnetDrop(leverAngle(0))
    expect(drop).toBeGreaterThan(0.1)
    s.cook = false
    s.latched = false
    s.lever = 0
    poseCooker(sc, s)
    const down = box('magnet')
    expect(up.max.y - down.max.y).toBeCloseTo(drop, 3)
  })

  it('the inner arm of the lever lifts the magnet carrier', () => {
    const { sc, box } = build()
    const s = createState()
    setScene(s, { cook: true })
    poseCooker(sc, s)
    const carrierBottom = MAGNET_BODY.topLatched - MAGNET_BODY.h - MAGNET_BODY.carrier.thick
    const lever = box('cook-lever')
    // the lever's inner tip sits right under the carrier, the handle is outside the body
    expect(lever.max.x).toBeGreaterThan(BODY.outerR)
    expect(lever.min.x).toBeLessThan(0.05)
    expect(carrierBottom).toBeGreaterThan(0)
    const tipY = LEVER.pivot.y - LEVER.inner * Math.sin(LEVER.pressed)
    expect(tipY + LEVER.thick / 2).toBeCloseTo(carrierBottom, 1)
  })

  it('the power contacts touch when latched and part when the lever is up', () => {
    const { sc } = build()
    const touch = (latched: boolean) => {
      const s = createState()
      if (latched) setScene(s, { cook: true })
      poseCooker(sc, s)
      sc.leaf.updateMatrixWorld(true)
      const boxLeaf = new THREE.Box3().setFromObject(sc.leaf)
      return boxLeaf.max.y
    }
    const fixedBottom = CONTACTS.fixed.headY - CONTACTS.head.h / 2
    expect(touch(true)).toBeGreaterThanOrEqual(fixedBottom - 0.01)
    expect(touch(false)).toBeLessThan(fixedBottom - 0.1)
  })

  it('the lid opens around the hinge and the water rises with the amount', () => {
    const { sc } = build()
    const s = createState()
    s.waterG = 1200
    advance(s, 0.1)
    poseCooker(sc, s)
    const high = sc.water.scale.y
    s.waterG = 300
    advance(s, 0.1)
    poseCooker(sc, s)
    expect(high).toBeGreaterThan(sc.water.scale.y)
    expect(sc.water.position.y).toBeCloseTo(WATER.floorY, 6)
    s.lidOpen = true
    advance(s, 60)
    poseCooker(sc, s)
    expect(sc.lidPivot.rotation.z).toBeGreaterThan(1)
  })

  it('shows steam while boiling and none when cold', () => {
    const { sc } = build()
    const s = createState()
    poseCooker(sc, s)
    expect(sc.steam.count).toBe(0)
    setScene(s, { cook: true, tempC: 99, absorb: 0.6 })
    advance(s, 60)
    poseCooker(sc, s)
    expect(sc.steam.count).toBeGreaterThan(10)
  })
})
