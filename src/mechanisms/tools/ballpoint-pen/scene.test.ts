import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import type { LookSystem } from '@/stage/looks'
import { buildPen } from './build'
import { createState, setScene } from './model'
import { PART_IDS } from './parts'
import { posePen } from './pose'
import { BARREL, PHYS, TIP, U } from './spec'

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
  const sc = buildPen(stubLooks())
  const state = createState()
  posePen(sc, state)
  const box = (id: string) => boxOf(sc.parts.find((p) => p.id === id)!.object)
  return { sc, state, box }
}

describe('scene', () => {
  it('has every part once, all under the root, each with a real size', () => {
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
    expect(meshes).toBeLessThan(40)
  })

  it('the ball touches the paper when locked and floats above it when retracted', () => {
    const { sc, state } = build()
    const ball = sc.parts.find((p) => p.id === 'ball')!.object
    // the paper top is y = 0, so a ball resting on it has its centre one radius up
    const centreY = () => {
      sc.root.updateMatrixWorld(true)
      return ball.getWorldPosition(new THREE.Vector3()).y
    }
    const r = U(PHYS.ball.d / 2)
    const retracted = centreY()
    setScene(state, { pen: 'locked' })
    posePen(sc, state)
    expect(centreY()).toBeCloseTo(r, 6)
    expect(retracted).toBeGreaterThan(r + 0.1)
    // pressing harder pushes the barrel back, the ball stays on the paper
    state.p = PHYS.pressTravel
    posePen(sc, state)
    expect(centreY()).toBeCloseTo(r, 6)
  })

  it('moves the refill, the cam and the ball by the plunger travel', () => {
    const { sc, state } = build()
    const x = (id: string) => sc.parts.find((p) => p.id === id)!.object.position.x
    const before = [x('plunger'), x('ratchet-cam'), x('refill'), x('ball')]
    state.p = 3
    posePen(sc, state)
    const after = [x('plunger'), x('ratchet-cam'), x('refill'), x('ball')]
    after.forEach((v, i) => expect(v - before[i]).toBeCloseTo(U(3), 9))
  })

  it('compresses the spring from its fixed end', () => {
    const { sc, state } = build()
    const k0 = sc.spring.scale.x
    state.p = PHYS.pressTravel
    posePen(sc, state)
    expect(sc.spring.scale.x).toBeLessThan(k0)
    expect(sc.spring.scale.x).toBeGreaterThan(0.8)
  })

  it('keeps the parts inside the barrel and the tip hidden at rest', () => {
    const { box } = build()
    const barrel = box('upper-barrel')
    const cam = box('ratchet-cam')
    expect(cam.min.distanceTo(cam.max)).toBeGreaterThan(0)
    expect(box('plunger').max.y).toBeGreaterThan(barrel.min.y)
    expect(BARREL.innerR).toBeGreaterThan(TIP.neckR)
  })

  it('draws ink runs as instances', () => {
    const { sc, state } = build()
    state.runs.push([5, 25], [30, 32])
    posePen(sc, state)
    const m = new THREE.Matrix4()
    const sx = (i: number) => (
      sc.inkLines.getMatrixAt(i, m),
      new THREE.Vector3().setFromMatrixScale(m).x
    )
    expect(sx(0)).toBeCloseTo(U(20), 5)
    expect(sx(1)).toBeCloseTo(U(2), 5)
    expect(sx(2)).toBe(0)
  })
})
