// Geometry checks that stand in for a visual review: the scene is built with a real LookSystem in Node.
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { LookSystem } from '@/stage/looks'
import { bladeGeometry, buildDryer } from './build'
import { createState, setScene } from './model'
import { PART_IDS } from './parts'
import { poseDryer } from './pose'
import { AXIS_Y, BODY, FAN, FLOOR_Y, HEATER, MOTOR, NOZZLE, SAFETY, bodyRadiusAt } from './spec'

const makeLooks = () =>
  new LookSystem({
    setExposure: () => {},
    key: new THREE.DirectionalLight(),
    rim: new THREE.DirectionalLight(),
  })

describe('the fan blade', () => {
  it('is pitched so that the trailing edge (larger x) sits further back in z than the leading edge', () => {
    const pos = bladeGeometry().attributes.position
    let hi = 0
    let nh = 0
    let lo = 0
    let nl = 0
    for (let i = 0; i < pos.count; i++) {
      if (pos.getX(i) > 0.05) {
        hi += pos.getZ(i)
        nh++
      }
      if (pos.getX(i) < -0.05) {
        lo += pos.getZ(i)
        nl++
      }
    }
    expect(nh).toBeGreaterThan(0)
    expect(nl).toBeGreaterThan(0)
    // spinning towards +z, the surface leans back so that air is thrown towards +x
    expect(hi / nh).toBeLessThan(lo / nl)
  })

  it('reaches the tip radius and fits inside the body', () => {
    const geo = bladeGeometry()
    geo.computeBoundingBox()
    expect(geo.boundingBox!.max.y).toBeCloseTo(FAN.blades.rTip, 1)
    expect(FAN.blades.rTip).toBeLessThan(bodyRadiusAt(FAN.blades.x) - BODY.wall)
  })
})

describe('the scene', () => {
  const sc = buildDryer(makeLooks())

  it('has every part, once, and each one is a descendant of the root', () => {
    expect(sc.parts.map((p) => p.id).sort()).toEqual([...PART_IDS].sort())
    for (const p of sc.parts) {
      let o: THREE.Object3D | null = p.object
      while (o && o !== sc.root) o = o.parent
      expect(o, p.id).toBe(sc.root)
    }
  })

  it('stays small: few meshes, and repeated small parts are instanced', () => {
    let meshes = 0
    sc.root.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) meshes++
    })
    expect(meshes).toBeLessThan(120)
    const inst: number[] = []
    sc.root.traverse((o) => {
      if ((o as THREE.InstancedMesh).isInstancedMesh) inst.push((o as THREE.InstancedMesh).count)
    })
    expect(inst.length).toBeGreaterThanOrEqual(8)
    expect(Math.max(...inst)).toBeGreaterThanOrEqual(28)
  })

  it('has motor, fan and heater inside the barrel, in air-path order', () => {
    expect(MOTOR.can.x[1]).toBeLessThan(FAN.hub.x[1])
    expect(FAN.hub.x[1]).toBeLessThan(HEATER.mica.x[0])
    expect(HEATER.mica.x[1]).toBeLessThan(SAFETY.thermostat.x + 0.3)
    expect(SAFETY.thermostat.x).toBeLessThan(NOZZLE.outer[0][1] + 0.1)
    for (const x of [MOTOR.can.x[0], HEATER.mica.x[0], SAFETY.fuse.x])
      expect(bodyRadiusAt(x) - BODY.wall).toBeGreaterThan(1.1)
    // the coil clears the wall
    expect(HEATER.coil.outer.r + 0.1).toBeLessThan(bodyRadiusAt(HEATER.coil.x[1]) - BODY.wall)
  })

  it('stands on the floor: the cord is the lowest thing and the rig is lifted to match', () => {
    expect(FLOOR_Y).toBeCloseTo(-AXIS_Y, 1)
    const box = new THREE.Box3().setFromObject(sc.root)
    expect(box.min.y).toBeGreaterThan(-0.2)
    expect(box.min.y).toBeLessThan(0.3)
  })

  it('animates: the coil glows when hot, the thermostat flips, lint shows when blocked', () => {
    const s = createState()
    poseDryer(sc, s)
    expect(sc.coilMaterial.emissiveIntensity).toBe(0)
    expect(sc.lint.visible).toBe(false)
    setScene(s, { speed: '2', heat: '2' })
    poseDryer(sc, s)
    expect(sc.coilMaterial.emissiveIntensity).toBeGreaterThan(0.2)
    s.tripped = true
    s.blocked = true
    poseDryer(sc, s)
    expect(sc.thermoDisc.scale.y).toBeLessThan(0)
    expect(sc.lint.visible).toBe(true)
  })
})
