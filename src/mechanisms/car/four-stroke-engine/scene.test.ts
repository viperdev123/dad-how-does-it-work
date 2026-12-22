import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import type { LookSystem } from '@/stage/looks'
import { buildEngine } from './build'
import { createState, pinY, rodAngle, valveLift, setScene, crankPin } from './model'
import { PART_IDS } from './parts'
import { poseEngine } from './pose'
import { DECK_Y, DIMS, ENGINE, ROOF_Y, VALVE } from './spec'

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

function build() {
  const sc = buildEngine(stubLooks())
  const state = createState()
  poseEngine(sc, state)
  return { sc, state }
}

describe('scene', () => {
  it('has every part once, all under the root, each with a real size', () => {
    const { sc } = build()
    expect(sc.parts.map((p) => p.id).sort()).toEqual([...PART_IDS].sort())
    sc.root.updateMatrixWorld(true)
    for (const p of sc.parts) {
      let o: THREE.Object3D | null = p.object
      while (o && o !== sc.root) o = o.parent
      expect(o, p.id).toBe(sc.root)
      const size = new THREE.Box3().setFromObject(p.object).getSize(new THREE.Vector3())
      expect(size.length(), p.id).toBeGreaterThan(0.2)
    }
  })

  it('the piston crown never reaches an open valve, and stays below the roof', () => {
    const { sc, state } = build()
    let worst = Infinity
    for (let a = 0; a < 720; a += 1) {
      setScene(state, { angle: a })
      poseEngine(sc, state)
      const crown = pinY(a) + ENGINE.pinToCrown
      for (const v of ['intake', 'exhaust'] as const)
        worst = Math.min(worst, ROOF_Y - valveLift(v, a) - crown)
      expect(crown).toBeLessThanOrEqual(DECK_Y + 1e-9)
    }
    expect(worst).toBeGreaterThan(0.1)
  })

  it('the connecting rod beam stays inside the bore where it passes the cylinder', () => {
    const half = ENGINE.bore / 2
    const r = DIMS.rod
    for (let a = 0; a < 720; a += 5) {
      const [px, py] = crankPin(a)
      const al = rodAngle(a)
      for (let s = r.beamStart; s <= ENGINE.rodLen - r.beamEnd; s += 0.1) {
        const w =
          r.beam[0] +
          (r.beam[1] - r.beam[0]) * ((s - r.beamStart) / (ENGINE.rodLen - r.beamEnd - r.beamStart))
        for (const side of [-1, 1]) {
          const lx = side * w
          const x = px + lx * Math.cos(al) - s * Math.sin(al)
          const y = py + lx * Math.sin(al) + s * Math.cos(al)
          if (y >= DIMS.barrel.y0)
            expect(Math.abs(x), `a=${a} y=${y.toFixed(2)}`).toBeLessThan(half)
        }
      }
    }
  })

  it('the crankshaft web (counterweight) clears the crankcase walls', () => {
    const c = DIMS.case
    expect(DIMS.crank.cwR).toBeLessThan(c.halfW - c.wall)
    expect(DIMS.crank.cwR).toBeLessThan(-(c.bottom + c.wall))
    expect(DIMS.crank.cwR).toBeLessThan(c.innerTop)
  })

  it('the valve head sits at the roof and the stem reaches the bucket', () => {
    const { sc, state } = build()
    setScene(state, { angle: 300 }) // both valves shut
    poseEngine(sc, state)
    sc.root.updateMatrixWorld(true)
    const box = new THREE.Box3().setFromObject(sc.intake.stem)
    expect(box.min.y).toBeCloseTo(ROOF_Y, 6)
    expect(box.max.y).toBeCloseTo(ROOF_Y + VALVE.stemLen, 6)
  })

  it('the throttle plate shuts across the flow at 0% and lies along it when open', () => {
    const { sc, state } = build()
    setScene(state, { throttle: 100 })
    poseEngine(sc, state)
    expect(sc.plate.rotation.z).toBeCloseTo(0, 6)
    setScene(state, { throttle: 0 })
    poseEngine(sc, state)
    expect(sc.plate.rotation.z).toBeGreaterThan(1.3)
    expect(sc.plate.rotation.z).toBeLessThan(Math.PI / 2)
  })
})
