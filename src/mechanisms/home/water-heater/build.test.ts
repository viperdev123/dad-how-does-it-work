import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { LookSystem } from '@/stage/looks'
import { buildHeater } from './build'
import { decorateParts, flowTubes } from './extras'
import { advance, createState, liftOf, setScene } from './model'
import { PART_IDS } from './parts'
import { dropCount, poseHeater } from './pose'
import { DIMS, EXPLODE, PATHS, PHYS, REED, WIRES } from './spec'

const looks = () =>
  new LookSystem({
    setExposure: () => {},
    key: new THREE.DirectionalLight(),
    rim: new THREE.DirectionalLight(),
  })

const sc = buildHeater(looks())
const bbox = (id: string) => {
  const p = sc.parts.find((x) => x.id === id)!
  sc.root.updateMatrixWorld(true)
  return new THREE.Box3().setFromObject(p.object)
}
const box = (x: [number, number], y: [number, number], z: [number, number]) =>
  new THREE.Box3(new THREE.Vector3(x[0], y[0], z[0]), new THREE.Vector3(x[1], y[1], z[1]))
const inside = (inner: THREE.Box3, outer: THREE.Box3, eps = 1e-6) =>
  outer.containsBox(inner.clone().expandByScalar(-eps))

describe('water heater scene', () => {
  it('builds every part exactly once, with a finite non-empty bounding box', () => {
    expect(sc.parts.map((p) => p.id)).toEqual(PART_IDS)
    for (const id of PART_IDS) {
      const b = bbox(id)
      expect(b.isEmpty(), id).toBe(false)
      for (const v of [...b.min.toArray(), ...b.max.toArray()])
        expect(Number.isFinite(v), id).toBe(true)
    }
  })

  it('every part is a descendant of the root', () => {
    for (const p of sc.parts) {
      let o: THREE.Object3D | null = p.object
      while (o && o !== sc.root) o = o.parent
      expect(o, p.id).toBe(sc.root)
    }
  })

  it('one material per part, and no material shared between parts', () => {
    const owner = new Map<THREE.Material, string>()
    for (const p of sc.parts)
      p.object.traverse((o) => {
        const m = (o as THREE.Mesh).material as THREE.Material | undefined
        if (!m) return
        expect(owner.get(m) ?? p.id, p.id).toBe(p.id)
        owner.set(m, p.id)
      })
    expect(new Set(owner.values()).size).toBe(PART_IDS.length)
  })

  it('stays within the draw-call budget and instances the repeated small parts', () => {
    let meshes = 0
    sc.root.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) meshes++
    })
    expect(meshes + flowTubes().length).toBeLessThanOrEqual(110)
    const nozzles = sc.parts.find((p) => p.id === 'shower-nozzles')!.object as THREE.InstancedMesh
    expect(nozzles.isInstancedMesh).toBe(true)
    expect(nozzles.count).toBeGreaterThan(8)
    expect(sc.drops.isInstancedMesh).toBe(true)
    expect(sc.drops.count).toBe(DIMS.drops.count)
  })

  it('the working parts sit inside the housing and clear of its shell', () => {
    const H = DIMS.housing
    const t = H.shell
    const room = box(
      [H.x[0] + t, H.x[1] - t],
      [H.y[0] + t, H.y[1] - t],
      [H.z[0] + H.backT, H.z[1] - H.coverT],
    )
    for (const id of [
      'flow-sensor',
      'flow-piston',
      'flow-magnet',
      'flow-spring',
      'reed-switch',
      'connecting-pipe',
      'heating-chamber',
      'chamber-water',
      'heating-element',
      'thermal-cutout',
      'bimetal-disc',
      'relief-valve',
      'elcb',
      'wiring',
      'earth-wire',
    ])
      expect(inside(bbox(id), room, 0), `${id} ${JSON.stringify(bbox(id))}`).toBe(true)
    // the outlet and inlet pipes leave through the floor, the cord through the left wall
    expect(bbox('outlet-pipe').min.y).toBeLessThan(H.y[0])
    expect(bbox('inlet-pipe').max.y).toBeLessThan(H.y[0] + H.shell + 0.4)
  })

  it('the chamber and the sensor are centred on the cut plane, so the cut shows their middles', () => {
    for (const id of ['heating-chamber', 'flow-sensor', 'thermal-cutout', 'chamber-water']) {
      const b = bbox(id)
      expect((b.min.z + b.max.z) / 2, id).toBeCloseTo(0, 2)
    }
  })

  it('the water sits inside the chamber and the element inside the water', () => {
    expect(inside(bbox('chamber-water'), bbox('heating-chamber'))).toBe(true)
    const el = bbox('heating-element')
    const w = bbox('chamber-water')
    expect(el.min.x).toBeGreaterThan(w.min.x)
    expect(el.max.x).toBeLessThan(w.max.x)
    expect(el.min.y).toBeGreaterThan(w.min.y - 0.1)
  })

  it('the piston stays inside the sensor tube at every flow, and never touches the top', () => {
    const [sy0, sy1] = DIMS.sensor.y
    for (const flow of [0, 1, PHYS.switchOn, 3, 8]) {
      const s = createState()
      s.tap = (100 * flow) / PHYS.qMax
      setScene(s, {})
      poseHeater(sc, s)
      sc.root.updateMatrixWorld(true)
      const piston = new THREE.Box3().setFromObject(sc.piston)
      const magnet = new THREE.Box3().setFromObject(sc.magnet)
      expect(piston.max.y, `flow ${flow}`).toBeLessThan(sy1)
      expect(magnet.min.y, `flow ${flow}`).toBeGreaterThan(sy0)
      // the spring never turns inside out
      expect(sc.spring.scale.y).toBeGreaterThan(0.2)
    }
  })

  it('the magnet is level with the reed switch exactly when the flow switch closes', () => {
    const s = createState()
    s.tap = (100 * PHYS.switchOn) / PHYS.qMax
    setScene(s, {})
    poseHeater(sc, s)
    sc.root.updateMatrixWorld(true)
    const m = new THREE.Box3().setFromObject(sc.magnet)
    expect((m.min.y + m.max.y) / 2).toBeCloseTo(REED.y, 6)
    expect(liftOf(PHYS.switchOn)).toBeCloseTo(
      DIMS.sensor.stroke * (PHYS.switchOn / DIMS.sensor.qSat),
      9,
    )
  })

  it('the reed switch closes its gap when the switch is closed', () => {
    const s = createState()
    s.tap = 0
    setScene(s, {})
    poseHeater(sc, s)
    expect(sc.reedLower.position.y).toBe(0)
    setScene(s, { tap: 60 })
    poseHeater(sc, s)
    expect(sc.reedLower.position.y).toBeCloseTo(DIMS.reed.gap, 9)
  })

  it('the wiring ends where the parts are', () => {
    const [a, b, c] = WIRES
    expect(a[a.length - 1][1]).toBeCloseTo(REED.topY, 9)
    expect(b[0][1]).toBeCloseTo(REED.botY, 9)
    const cut = bbox('thermal-cutout')
    expect(b[b.length - 1][1]).toBeGreaterThan(cut.min.y)
    expect(b[b.length - 1][1]).toBeLessThan(cut.max.y)
    expect(c[c.length - 1][1]).toBeCloseTo(DIMS.element.postTop, 9)
  })

  it('the water tubes follow the water path from the inlet to the head', () => {
    const tubes = flowTubes()
    expect(tubes).toHaveLength(3)
    expect(PATHS.inlet[0][0]).toBeLessThan(DIMS.housing.x[0])
    const last = PATHS.outlet[PATHS.outlet.length - 1]
    expect(last[0]).toBeCloseTo(DIMS.head.x, 9)
    expect(last[1]).toBeGreaterThan(DIMS.head.y)
    for (const t of tubes) {
      expect(t.when(new Set(['water']))).toBe(true)
      expect(t.when(new Set(['power']))).toBe(false)
    }
  })

  it('the shower head hangs below the hose and the drops fall below the head', () => {
    const head = bbox('shower-head')
    const hose = bbox('shower-hose')
    expect(hose.min.y).toBeLessThanOrEqual(head.max.y + 1e-6)
    const s = createState()
    poseHeater(sc, s)
    sc.root.updateMatrixWorld(true)
    const m = new THREE.Matrix4()
    const p = new THREE.Vector3()
    const n = dropCount(s.flow)
    expect(n).toBeGreaterThan(0)
    for (let i = 0; i < n; i++) {
      sc.drops.getMatrixAt(i, m)
      p.setFromMatrixPosition(m)
      expect(p.y).toBeLessThanOrEqual(head.min.y + 0.02)
    }
  })

  it('the number of drops follows the flow', () => {
    expect(dropCount(0)).toBe(0)
    expect(dropCount(0.2)).toBeGreaterThanOrEqual(1)
    expect(dropCount(PHYS.qMax)).toBe(DIMS.drops.count)
    expect(dropCount(2)).toBeLessThan(dropCount(6))
  })

  it('every explode offset belongs to a real part', () => {
    for (const id of Object.keys(EXPLODE)) expect(PART_IDS).toContain(id)
    decorateParts(sc.parts)
    expect(sc.parts.find((p) => p.id === 'heating-element')!.explode).toBeDefined()
    expect(sc.parts.find((p) => p.id === 'elcb')!.specs?.[0].value).toContain('30')
  })

  it('posing is finite and reacts to the state', () => {
    const s = createState()
    setScene(s, { tap: 0, knob: 'high', jammed: true })
    for (let i = 0; i < 300; i++) advance(s, 1, 0.05)
    poseHeater(sc, s)
    expect(sc.disc.scale.x).toBeLessThan(1)
    setScene(s, { tap: 50, knob: 'high', earthed: false })
    poseHeater(sc, s)
    expect(sc.earthWire.visible).toBe(false)
    expect(sc.elementMat.emissiveIntensity).toBeGreaterThan(1)
    const t = createState()
    setScene(t, { knob: 'off' })
    poseHeater(sc, t)
    expect(sc.elementMat.emissiveIntensity).toBe(0)
    expect(sc.earthWire.visible).toBe(true)
  })

  it('exposes no clipped part other than the shells and the cut interior', () => {
    const clipped = sc.parts.filter((p) => p.clip).map((p) => p.id)
    expect(clipped.sort()).toEqual(
      [
        'chamber-water',
        'flow-sensor',
        'heating-chamber',
        'housing',
        'thermal-cutout',
        'wall',
      ].sort(),
    )
  })
})
