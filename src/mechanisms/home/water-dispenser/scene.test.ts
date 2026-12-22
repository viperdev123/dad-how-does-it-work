import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import type { LookSystem } from '@/stage/looks'
import { buildDispenser, clipProfile, heightForShare, offsetPath, volumeTable } from './build'
import { advance, createState, setScene } from './model'
import { PART_IDS } from './parts'
import { poseDispenser, swapLift } from './pose'
import { BOTTLE, BOTTLE_SHAPE, BUBBLES, CAB, COLD_SHAPE, HOT_SHAPE } from './spec'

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

const boxOf = (o: THREE.Object3D) => {
  o.updateMatrixWorld(true)
  return new THREE.Box3().setFromObject(o)
}

function build() {
  const sc = buildDispenser(stubLooks())
  const state = createState()
  poseDispenser(sc, state)
  const box = (id: string) => boxOf(sc.parts.find((p) => p.id === id)!.object)
  return { sc, box, state }
}

describe('scene graph', () => {
  it('has every part once, each a descendant of the root with a real size', () => {
    const { sc, box } = build()
    expect(sc.parts.map((p) => p.id).sort()).toEqual([...PART_IDS].sort())
    for (const p of sc.parts) {
      let o: THREE.Object3D | null = p.object
      while (o && o !== sc.root) o = o.parent
      expect(o, p.id).toBe(sc.root)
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
    expect(meshes).toBeLessThan(60)
  })

  it('stands the tanks inside the cabinet, the cold one above the hot one, the bottle on top', () => {
    const { box } = build()
    const cab = box('cabinet')
    const cold = box('cold-tank')
    const hot = box('hot-tank')
    const bottle = box('bottle')
    expect(cold.min.y).toBeGreaterThan(hot.max.y)
    expect(cold.min.x).toBeGreaterThan(cab.min.x)
    expect(cold.max.x).toBeLessThan(cab.max.x)
    expect(hot.max.x).toBeLessThan(cab.max.x)
    expect(bottle.min.y).toBeLessThan(CAB.yTop + 0.5)
    expect(bottle.max.y).toBeGreaterThan(CAB.yTop + 4)
    // the hot water sits inside the hot tank and the cold water inside the cold tank
    const inside = (a: THREE.Box3, b: THREE.Box3) =>
      a.min.x >= b.min.x - 1e-3 &&
      a.max.x <= b.max.x + 1e-3 &&
      a.min.y >= b.min.y - 1e-3 &&
      a.max.y <= b.max.y + 1e-3
    expect(inside(box('hot-water'), hot)).toBe(true)
    expect(inside(box('bottle-water'), bottle)).toBe(true)
  })

  it('puts the taps on the front of the cabinet, above the drip tray', () => {
    const { box } = build()
    const cab = box('cabinet')
    const tray = box('drip-tray')
    for (const id of ['cold-tap', 'hot-tap']) {
      const b = box(id)
      expect(b.max.x).toBeGreaterThan(cab.max.x)
      expect(b.min.y).toBeGreaterThan(tray.max.y - 0.05)
    }
  })
})

describe('water geometry helpers', () => {
  it('cuts a profile at a level and closes it across the top', () => {
    const prof = [
      [0, 0],
      [1, 0],
      [1, 4],
      [0.5, 5],
    ] as const
    const half = clipProfile(prof, 2)
    expect(half[half.length - 2].y).toBeCloseTo(2)
    expect(half[half.length - 2].x).toBeCloseTo(1)
    expect(half[half.length - 1].x).toBe(0)
    const all = clipProfile(prof, 9)
    expect(all[all.length - 2].y).toBe(5)
    // degenerate: an empty level still gives a drawable outline
    expect(clipProfile(prof, -1).length).toBeGreaterThanOrEqual(3)
  })

  it('maps a share of the bottle to a height with the right volume', () => {
    const prof = [
      [0, 0],
      [1, 0],
      [1, 10],
      [0, 10],
    ] as const
    const t = volumeTable(prof)
    expect(t[t.length - 1].v).toBeCloseTo(Math.PI * 10, 6)
    expect(heightForShare(t, 0.5)).toBeCloseTo(5, 3)
    expect(heightForShare(t, 0)).toBe(0)
    expect(heightForShare(t, 1)).toBeCloseTo(10, 6)
  })

  it('offsets a vertical wall inward by the thickness', () => {
    const out = offsetPath(
      [
        [1, 0],
        [1, 5],
      ],
      0.1,
    )
    expect(out[0][0]).toBeCloseTo(0.9)
    expect(out[1][0]).toBeCloseTo(0.9)
  })

  it('the bottle holds about the rated 19 litres of the profile volume', () => {
    const { sc } = build()
    const full = sc.bottleTable[sc.bottleTable.length - 1].v
    expect(full).toBeGreaterThan(BOTTLE.capL * 0.9)
    expect(full).toBeLessThan(BOTTLE.capL * 1.35)
    expect(sc.bottleTable[0].y).toBeCloseTo(BOTTLE_SHAPE.neckTipY, 2)
  })
})

describe('posing', () => {
  it('lowers the bottle water as the level falls', () => {
    const { sc, state } = build()
    const top = () => boxOf(sc.bottleWater.mesh).max.y
    const full = top()
    state.bottleL = 5
    poseDispenser(sc, state)
    expect(top()).toBeLessThan(full - 2)
    state.bottleL = 0
    poseDispenser(sc, state)
    expect(sc.bottleWater.mesh.visible).toBe(false)
  })

  it('fills the tanks by their volume and drops the float when the hot tank empties', () => {
    const { sc, state } = build()
    const ballOf = () => {
      sc.floatArm.updateMatrixWorld(true)
      return new THREE.Vector3(0.62, 0, 0).applyMatrix4(sc.floatArm.matrixWorld).y
    }
    const full = ballOf()
    expect(boxOf(sc.hotWater.mesh).max.y).toBeCloseTo(HOT_SHAPE.fullY, 1)
    state.hotV = 0.3
    poseDispenser(sc, state)
    expect(ballOf()).toBeLessThan(full - 0.3)
    expect(boxOf(sc.coldWater.mesh).max.y).toBeLessThanOrEqual(
      COLD_SHAPE.water[COLD_SHAPE.water.length - 1][1] + 0.01,
    )
  })

  it('shows bubbles only while air is coming in, and lifts the bottle during a swap', () => {
    const { sc, state } = build()
    expect(sc.bubbles.visible).toBe(false)
    setScene(state, { coldOpen: true })
    advance(state, 5)
    poseDispenser(sc, state)
    expect(sc.bubbles.visible).toBe(true)
    expect(sc.bubbles.count).toBe(BUBBLES.count)
    state.swapT = BOTTLE.swapDur / 2
    expect(swapLift(state)).toBeCloseTo(BOTTLE.swapLift, 6)
    poseDispenser(sc, state)
    expect(sc.bottleObjects[0].position.y).toBeCloseTo(BOTTLE.swapLift, 6)
  })

  it('pulls the lock pin up when released, presses the levers and shows the streams', () => {
    const { sc, state } = build()
    const y0 = sc.lock.position.y
    setScene(state, { lockReleased: true, hotOpen: true, coldOpen: true })
    poseDispenser(sc, state)
    expect(sc.lock.position.y).toBeGreaterThan(y0 + 0.2)
    expect(sc.hotTap.lever.rotation.z).toBeLessThan(-0.2)
    expect(sc.coldTap.stream.visible).toBe(true)
    expect(sc.hotTap.stream.visible).toBe(true)
  })

  it('turns the fuse black when it is blown and lights the lamps', () => {
    const { sc, state } = build()
    const c0 = sc.fuseMaterial.color.getHex()
    setScene(state, { fuseBlown: true, hotC: 70, coldC: 20 })
    poseDispenser(sc, state)
    expect(sc.fuseMaterial.color.getHex()).not.toBe(c0)
    expect(sc.lampHot.emissiveIntensity).toBe(0)
    state.fuseBlown = false
    state.heaterOn = true
    state.compOn = true
    poseDispenser(sc, state)
    expect(sc.lampHot.emissiveIntensity).toBeGreaterThan(0)
    expect(sc.lampCold.emissiveIntensity).toBeGreaterThan(0)
  })

  it('disposes cleanly', () => {
    const { sc } = build()
    expect(() => sc.dispose()).not.toThrow()
  })
})
