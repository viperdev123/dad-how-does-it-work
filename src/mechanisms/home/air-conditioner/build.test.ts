import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { LookSystem } from '@/stage/looks'
import { buildAc } from './build'
import { createState, setScene } from './model'
import { PART_IDS } from './parts'
import { poseAc, flapAngle } from './pose'
import { DIMS, EXPLODE, PATHS } from './spec'
import { decorateParts, flowTubes } from './extras'

const looks = () =>
  new LookSystem({
    setExposure: () => {},
    key: new THREE.DirectionalLight(),
    rim: new THREE.DirectionalLight(),
  })

const sc = buildAc(looks())
const bbox = (id: string) => {
  const p = sc.parts.find((x) => x.id === id)!
  sc.root.updateMatrixWorld(true)
  return new THREE.Box3().setFromObject(p.object)
}
const inside = (inner: THREE.Box3, outer: THREE.Box3, eps = 1e-6) =>
  outer.min.x - eps <= inner.min.x &&
  inner.max.x <= outer.max.x + eps &&
  outer.min.y - eps <= inner.min.y &&
  inner.max.y <= outer.max.y + eps &&
  outer.min.z - eps <= inner.min.z &&
  inner.max.z <= outer.max.z + eps
const box = (x: [number, number], y: [number, number], z: [number, number]) =>
  new THREE.Box3(new THREE.Vector3(x[0], y[0], z[0]), new THREE.Vector3(x[1], y[1], z[1]))

describe('air conditioner scene', () => {
  it('builds every part exactly once, with a finite non-empty bounding box', () => {
    expect(sc.parts.map((p) => p.id)).toEqual(PART_IDS)
    for (const id of PART_IDS) {
      const b = bbox(id)
      expect(b.isEmpty(), id).toBe(false)
      for (const v of [...b.min.toArray(), ...b.max.toArray()])
        expect(Number.isFinite(v), id).toBe(true)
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

  it('stays within the draw-call budget', () => {
    let meshes = 0
    sc.root.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) meshes++
    })
    expect(meshes + flowTubes().length).toBeLessThanOrEqual(120)
  })

  it('the indoor internals sit inside the indoor housing and clear of its walls', () => {
    const ind = DIMS.indoor
    const t = ind.shell
    const room = box(
      [ind.x[0] + t, ind.x[1] - t],
      [ind.y[0], ind.y[1] - t],
      [ind.z[0] + t, ind.z[1] - t],
    )
    for (const id of ['filter', 'evaporator-coil', 'blower-fan', 'temp-sensor'])
      expect(
        inside(bbox(id), room),
        `${id} ${JSON.stringify(bbox(id))} in ${JSON.stringify(room)}`,
      ).toBe(true)
    // the louvres stand in the outlet, so they may dip a little below the floor line
    const outlet = room.clone()
    outlet.min.y = ind.y[0] - 0.15
    expect(inside(bbox('louvres'), outlet)).toBe(true)
    // the front bulges a little past the nominal line
    expect(inside(bbox('indoor-housing'), box([ind.x[0] - 0.2, ind.x[1]], ind.y, ind.z))).toBe(true)
  })

  it('the blower drum clears both coil slabs and the louvre slats', () => {
    const { evap: ev, blower: bl, louvres: lv } = DIMS
    for (const [a, b] of [
      [ev.footL, ev.apex],
      [ev.apex, ev.footR],
    ] as const) {
      const dx = b[0] - a[0]
      const dy = b[1] - a[1]
      const len = Math.hypot(dx, dy)
      const vx = bl.c[0] - a[0]
      const vy = bl.c[1] - a[1]
      const along = (vx * dx + vy * dy) / len
      expect(along).toBeGreaterThan(0)
      expect(along).toBeLessThan(len)
      const dist = Math.abs(vx * dy - vy * dx) / len
      expect(dist - ev.thick / 2).toBeGreaterThan(bl.r)
    }
    expect(bl.c[1] - bl.r).toBeGreaterThan(lv.slats.at[1] + lv.slats.size[1] / 2 + 0.1 - 0.05)
    // the coil is below the filter and above the housing floor
    expect(ev.apex[1] + ev.thick).toBeLessThan(DIMS.filter.y)
    // blades stay inside the drum discs
    expect(bl.bladeR + Math.hypot(bl.bladeW, bl.bladeT) / 2).toBeLessThanOrEqual(bl.r)
  })

  it('the outdoor internals sit inside the outdoor housing', () => {
    const od = DIMS.outdoor
    const t = od.shell
    const room = box(
      [od.x[0] + t, od.x[1] - t],
      [od.y[0] + t, od.y[1] - t],
      [od.z[0] + t, od.z[1] - t],
    )
    for (const id of ['condenser-coil', 'condenser-fan', 'compressor', 'compressor-motor'])
      expect(inside(bbox(id), room), id).toBe(true)
    // the fan guard is inside the front panel, and the compressor does not touch the coil
    expect(bbox('fan-guard').max.z).toBeLessThan(od.z[1] - t)
    expect(bbox('compressor').max.x).toBeLessThan(bbox('condenser-coil').min.x)
    expect(bbox('compressor').min.x).toBeGreaterThan(od.x[0] + t)
  })

  it('the fan sits in front of the coil, behind the guard, and fits the opening', () => {
    const fan = bbox('condenser-fan')
    const coil = bbox('condenser-coil')
    expect(fan.min.z).toBeGreaterThanOrEqual(coil.max.z - 1e-6)
    expect(fan.max.z).toBeLessThan(DIMS.guard.z)
    expect(DIMS.fan.r).toBeLessThan(DIMS.outdoor.opening.r)
    expect(DIMS.fan.struts.len).toBeGreaterThan(DIMS.fan.r)
    expect(DIMS.guard.rings[DIMS.guard.rings.length - 1]).toBeLessThanOrEqual(
      DIMS.outdoor.opening.r,
    )
  })

  it('the motor fits inside the compressor shell', () => {
    const shell = DIMS.compressor.profile
    const rAt = (h: number) => {
      for (let i = 1; i < shell.length; i++) {
        const [r0, h0] = shell[i - 1]
        const [r1, h1] = shell[i]
        if (h >= h0 && h <= h1) return r0 + ((r1 - r0) * (h - h0)) / (h1 - h0 || 1)
      }
      return 0
    }
    const m = DIMS.motor
    for (const h of [m.cy - m.h / 2, m.cy + m.h / 2])
      expect(rAt(h), `h=${h}`).toBeGreaterThan(m.statorRo)
    for (const h of [m.cy - m.shaftLen / 2, m.cy + m.shaftLen / 2])
      expect(rAt(h), `h=${h}`).toBeGreaterThan(m.shaftR)
  })

  it('every pipe ends on the part it should connect to', () => {
    const near = (p: number[], b: THREE.Box3, tol: number) =>
      b
        .clone()
        .expandByScalar(tol)
        .containsPoint(new THREE.Vector3(...p))
    const first = <T>(a: T[]) => a[0]
    const last = <T>(a: T[]) => a[a.length - 1]
    expect(near(first(PATHS.suction), bbox('evaporator-coil'), 0.3)).toBe(true)
    expect(near(last(PATHS.suction), bbox('compressor'), 0.05)).toBe(true)
    expect(near(first(PATHS.discharge), bbox('compressor'), 0.05)).toBe(true)
    expect(near(last(PATHS.discharge), bbox('condenser-coil'), 0.1)).toBe(true)
    expect(near(first(PATHS.liquid), bbox('condenser-coil'), 0.1)).toBe(true)
    expect(near(last(PATHS.liquid), bbox('expansion-valve'), 0.05)).toBe(true)
    expect(near(first(PATHS.valveOut), bbox('expansion-valve'), 0.05)).toBe(true)
    expect(near(last(PATHS.valveOut), bbox('evaporator-coil'), 0.3)).toBe(true)
    // pipes that go through the wall do cross x = 0
    for (const path of [PATHS.suction, PATHS.liquid]) {
      const xs = path.map((p) => p[0])
      expect(Math.min(...xs)).toBeLessThan(DIMS.wall.x[0])
      expect(Math.max(...xs)).toBeGreaterThan(DIMS.wall.x[1])
    }
  })

  it('the refrigerant paths chain end to end', () => {
    const same = (a: number[], b: number[]) => a.every((v, i) => Math.abs(v - b[i]) < 0.8)
    expect(same(PATHS.valveOut[1], PATHS.evap[0])).toBe(true)
    expect(same(PATHS.evap[2], PATHS.suction[0])).toBe(true)
    expect(same(PATHS.condenser[7], PATHS.liquid[0])).toBe(true)
    expect(same(PATHS.liquid[7], PATHS.valveOut[0])).toBe(true)
  })

  it('the flow tubes and exploded offsets refer to real parts and flow ids', () => {
    expect(flowTubes()).toHaveLength(6)
    for (const id of Object.keys(EXPLODE)) expect(PART_IDS).toContain(id)
    decorateParts(sc.parts)
    for (const p of sc.parts) expect(p.explode, p.id).toBeDefined()
  })

  it('the pose spins the fans and compressor, swings the flap and tints the coils', () => {
    const s = createState()
    setScene(s, { compOn: true, roomTemp: 30 })
    s.angBlower = 1
    s.angFanOut = 2
    s.angComp = 3
    poseAc(sc, s)
    expect(sc.blower.rotation.z).toBe(1)
    expect(sc.fanRotor.rotation.z).toBe(2)
    expect(sc.compRotor.rotation.y).toBe(3)
    expect(sc.flap.rotation.z).toBeLessThan(0)
    expect(flapAngle(s)).toBeLessThanOrEqual(DIMS.louvres.open + DIMS.louvres.swing)
    expect(sc.heat['evaporator-coil'].emissiveIntensity).toBeGreaterThan(0.5)
    expect(sc.heat['evaporator-coil'].emissive.b).toBeGreaterThan(
      sc.heat['evaporator-coil'].emissive.r,
    )
    expect(sc.heat['discharge-line'].emissive.r).toBeGreaterThan(
      sc.heat['discharge-line'].emissive.b,
    )
    setScene(s, { power: false, compOn: false })
    s.fanIn = 0
    poseAc(sc, s)
    expect(sc.flap.rotation.z).toBeCloseTo(0, 9)
    expect(sc.heat['evaporator-coil'].emissiveIntensity).toBe(0)
  })

  it('parts with a power-flow id are never colour-tinted', () => {
    const tinted = Object.keys(sc.heat)
    for (const p of sc.parts) if (p.flowId) expect(tinted).not.toContain(p.id)
  })
})
