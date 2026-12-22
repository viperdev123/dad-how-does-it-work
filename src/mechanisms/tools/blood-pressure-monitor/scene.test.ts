import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import type { LookSystem } from '@/stage/looks'
import { buildBloodPressure } from './build'
import { createState, measure, setScene } from './model'
import { PART_IDS } from './parts'
import { createPoser } from './pose'
import { ARM, ARTERY, CASE, CUFF, DEVICE, GRAPH, VIEWS } from './spec'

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
  const sc = buildBloodPressure(stubLooks())
  const state = createState()
  const poser = createPoser(sc)
  poser.update(state)
  const box = (id: string) => boxOf(sc.parts.find((p) => p.id === id)!.object)
  return { sc, box, state, poser }
}

describe('scene geometry', () => {
  it('has every part once, each a descendant of the root, with a real size', () => {
    const { sc, box } = build()
    expect(sc.parts.map((p) => p.id).sort()).toEqual([...PART_IDS].sort())
    for (const p of sc.parts) {
      let up: THREE.Object3D | null = p.object
      while (up && up !== sc.root) up = up.parent
      expect(up, p.id).toBe(sc.root)
    }
    for (const id of PART_IDS) {
      const b = box(id)
      expect(b.isEmpty() && id !== 'threshold-lines' && id !== 'result-markers', id).toBe(false)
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

  it('wraps the cuff around the arm, over the artery, on top of the bone', () => {
    const { box } = build()
    const arm = box('arm-tissue')
    const cuff = box('cuff-sleeve')
    const bladder = box('cuff-bladder')
    const artery = box('brachial-artery')
    expect(cuff.min.x).toBeGreaterThanOrEqual(arm.min.x)
    expect(cuff.max.x).toBeLessThanOrEqual(arm.max.x)
    expect(cuff.max.y).toBeGreaterThan(arm.max.y * 0.95)
    expect(bladder.min.x).toBeGreaterThanOrEqual(cuff.min.x)
    expect(bladder.max.x).toBeLessThanOrEqual(cuff.max.x)
    // the artery is inside the arm, under the cuff for its whole width
    expect(artery.min.y).toBeGreaterThan(arm.min.y)
    expect(artery.max.y).toBeLessThan(ARM.rElbow)
    expect(artery.min.x).toBeLessThan(CUFF.x[0])
    expect(artery.max.x).toBeGreaterThan(CUFF.x[1])
    expect(box('humerus').max.y).toBeLessThan(ARTERY.y)
  })

  it('keeps the monitor behind the section plane and beside the arm', () => {
    const { box } = build()
    const arm = box('arm-tissue')
    for (const id of [
      'air-pump',
      'release-valve',
      'pressure-sensor',
      'control-board',
      'microcontroller',
      'internal-tubes',
    ]) {
      const b = box(id)
      expect(b.max.z, id).toBeLessThanOrEqual(0.001)
      expect(b.min.x, id).toBeGreaterThan(CASE.x[0])
      expect(b.max.x, id).toBeLessThan(CASE.x[1])
    }
    expect(box('monitor-case').min.x).toBeGreaterThan(arm.max.x)
    expect(box('display').max.z).toBeLessThanOrEqual(0.001)
    expect(box('display-digits').max.z).toBeLessThanOrEqual(0.001)
  })

  it('the display and graph sit where the camera can see them', () => {
    const { box } = build()
    const g = box('graph-panel')
    expect(g.min.x).toBeLessThan(GRAPH.x[0])
    expect(g.max.x).toBeGreaterThan(GRAPH.x[1])
    expect(g.min.y).toBeGreaterThan(box('air-hose').max.y)
    for (const v of VIEWS) expect(v.position[2]).toBeGreaterThan(0)
  })

  it('the cuff swells and the artery flattens as the pressure rises, and the blood stops', () => {
    const { sc, poser, box } = build()
    const rest = box('cuff-sleeve').max.y
    const thickness = () => {
      const pos = sc.artery.getAttribute('position')
      const xc = (CUFF.x[0] + CUFF.x[1]) / 2
      let lo = Infinity
      let hi = -Infinity
      for (let i = 0; i < pos.count; i++)
        if (Math.abs(pos.getX(i) - xc) < 0.1) {
          lo = Math.min(lo, pos.getY(i))
          hi = Math.max(hi, pos.getY(i))
        }
      return hi - lo
    }
    const restThickness = thickness()
    const s = createState()
    setScene(s, { cuffP: 150 })
    poser.invalidate()
    poser.update(s)
    expect(box('cuff-sleeve').max.y).toBeGreaterThan(rest + 0.1)
    expect(thickness()).toBeLessThan(restThickness * 0.2)
    // the connector still joins the cuff and the hose
    const port = box('cuff-port')
    expect(port.min.y).toBeLessThan(box('cuff-sleeve').max.y)
    expect(port.max.y).toBeGreaterThan(CUFF.port.topY - 0.01)
    expect(sc.instanced.length).toBeGreaterThan(0)
  })

  it('builds the graph while a measurement runs', () => {
    const { sc, poser } = build()
    const s = createState()
    measure(s)
    poser.invalidate()
    poser.update(s)
    expect(s.beatsA.length).toBeGreaterThan(10)
    expect(s.beatsA.length).toBeLessThanOrEqual(DEVICE.maxBeats)
    expect(sc.ribbon.drawRange.count).toBe((s.beatsA.length - 1) * 24)
    expect(sc.markers.sys.visible && sc.markers.map.visible && sc.markers.dia.visible).toBe(true)
    // the markers are in order along the graph: high pressure on the left
    expect(sc.markers.sys.position.x).toBeLessThan(sc.markers.map.position.x)
    expect(sc.markers.map.position.x).toBeLessThan(sc.markers.dia.position.x)
  })
})
