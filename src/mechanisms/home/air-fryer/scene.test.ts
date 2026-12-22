import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import type { LookSystem } from '@/stage/looks'
import { buildFryer } from './build'
import { createState } from './model'
import { PART_IDS } from './parts'
import { poseFryer } from './pose'
import { AIR_LOOPS, BASKET, COIL, FAN, HOUSE, SWITCH } from './spec'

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

const E = 1e-6
const boxOf = (o: THREE.Object3D) => {
  o.updateMatrixWorld(true)
  return new THREE.Box3().setFromObject(o)
}
const inside = HOUSE.outerX - HOUSE.wall
const insideZ = HOUSE.outerZ - HOUSE.wall

function build() {
  const sc = buildFryer(stubLooks())
  const state = createState()
  poseFryer(sc, state)
  const box = (id: string) => boxOf(sc.parts.find((p) => p.id === id)!.object)
  return { sc, box, state }
}

describe('scene geometry', () => {
  it('has every part once, each with a real size', () => {
    const { sc, box } = build()
    expect(sc.parts.map((p) => p.id).sort()).toEqual([...PART_IDS].sort())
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
    expect(meshes).toBeLessThan(40)
  })

  it('puts the machinery inside the housing, one above the other, nothing overlapping', () => {
    const { box } = build()
    const coil = box('heating-element')
    const fan = box('fan')
    const motor = box('fan-motor')
    // coil: inside the walls, the lead reaching the right wall
    expect(coil.min.x).toBeGreaterThan(-inside)
    expect(coil.max.x).toBeCloseTo(COIL.leadX, 3)
    expect(coil.min.z).toBeGreaterThan(-insideZ)
    expect(coil.max.z).toBeLessThan(insideZ)
    // order from the top: motor, fan, coil, with gaps
    expect(motor.max.y).toBeLessThan(HOUSE.topPlate[0] + E)
    expect(fan.min.y).toBeGreaterThan(coil.max.y)
    expect(fan.max.y).toBeLessThanOrEqual(motor.min.y + E)
    expect(fan.max.y - fan.min.y).toBeLessThan(0.3)
    // the fan is a disc about as wide as the coil
    expect(fan.max.x).toBeGreaterThan(FAN.blades.r0 + FAN.blades.len - 0.05)
    expect(fan.max.x).toBeLessThan(COIL.r1 + 0.1)
    expect(fan.max.x - fan.min.x).toBeCloseTo(fan.max.z - fan.min.z, 1)
    // the coil is above the basket and the food
    expect(coil.min.y).toBeGreaterThan(HOUSE.bayTop)
  })

  it('fits the basket and the food in the bay, with room for the air to go round', () => {
    const { box, sc } = build()
    const basket = box('basket')
    const food = box('food')
    // the body (without the front panel and handle) is inside the bay walls
    expect(basket.min.x).toBeGreaterThanOrEqual(-BASKET.halfX - E)
    expect(basket.min.x).toBeGreaterThan(-inside)
    expect(basket.min.y).toBeGreaterThanOrEqual(HOUSE.floor - E)
    expect(basket.max.y).toBeLessThanOrEqual(HOUSE.bayTop + E)
    expect(basket.max.z).toBeLessThanOrEqual(insideZ + E)
    expect(basket.min.z).toBeGreaterThanOrEqual(-insideZ - E)
    // the front panel is flush with the front wall
    expect(basket.max.x).toBeGreaterThan(HOUSE.outerX)
    // the chips lie on the floor, inside the walls, below their rim
    expect(food.min.y).toBeGreaterThan(BASKET.floorY + BASKET.floorThick)
    expect(food.max.y).toBeLessThan(BASKET.wallTop)
    expect(food.min.x).toBeGreaterThan(-BASKET.halfX + BASKET.wallThick)
    expect(food.max.x).toBeLessThan(BASKET.halfX - BASKET.wallThick)
    expect(Math.abs(food.min.z)).toBeLessThan(BASKET.halfZ - BASKET.wallThick)
    expect(Math.abs(food.max.z)).toBeLessThan(BASKET.halfZ - BASKET.wallThick)
    // the air loops stay in the chamber: below the top plate, inside the walls
    for (const loop of AIR_LOOPS)
      for (const [x, y, z] of loop) {
        expect(Math.abs(x)).toBeLessThan(inside)
        expect(y).toBeGreaterThan(HOUSE.floor)
        expect(y).toBeLessThan(HOUSE.topPlate[0])
        expect(z).toBe(0)
      }
    void sc
  })

  it('slides the basket and the food clear of the housing, and the switch springs out', () => {
    const { sc, box, state } = build()
    const pressed = sc.plunger.position.x + SWITCH.plunger.len / 2
    expect(pressed).toBeCloseTo(SWITCH.tipPressed, 9)
    state.basketPos = 1
    poseFryer(sc, state)
    const basket = box('basket')
    const food = box('food')
    expect(basket.min.x).toBeGreaterThanOrEqual(HOUSE.outerX)
    expect(food.min.x).toBeGreaterThan(HOUSE.outerX)
    const tip = sc.plunger.position.x + SWITCH.plunger.len / 2
    expect(tip).toBeCloseTo(SWITCH.tipReleased, 9)
    // while the basket is half way the plunger rests on its back wall
    state.basketPos = 0.1
    poseFryer(sc, state)
    const mid = sc.plunger.position.x + SWITCH.plunger.len / 2
    expect(mid).toBeGreaterThan(SWITCH.tipPressed)
    expect(mid).toBeLessThanOrEqual(SWITCH.tipReleased)
  })

  it('puts the dials on the front wall and the plunger inside its body', () => {
    const { box } = build()
    const t = box('temp-dial')
    const m = box('timer-dial')
    expect(t.min.x).toBeGreaterThanOrEqual(HOUSE.outerX - HOUSE.wall - E)
    expect(t.max.z).toBeLessThan(m.min.z) // two separate knobs
    const sw = box('safety-switch')
    expect(sw.min.x).toBeGreaterThan(-inside - E)
    expect(sw.max.x).toBeLessThanOrEqual(SWITCH.tipReleased + E)
  })

  it('glows the coil and tints the chips as the state changes', () => {
    const { sc, state } = build()
    expect(sc.coilMaterial.emissiveIntensity).toBe(0)
    state.coilC = 600
    state.brown = 1
    state.moisture = 0
    poseFryer(sc, state)
    expect(sc.coilMaterial.emissiveIntensity).toBeGreaterThan(1)
    const c = sc.foodMaterial.color
    expect(c.r).toBeLessThan(0.5) // dark brown, not the pale raw colour
  })
})
