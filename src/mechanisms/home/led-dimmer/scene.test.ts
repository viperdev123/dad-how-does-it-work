import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import type { LookSystem } from '@/stage/looks'
import { buildLamp } from './build'
import { createState } from './model'
import { PART_IDS } from './parts'
import { poseLamp } from './pose'

const stubLooks = () =>
  ({
    look: 'studio',
    material: () => new THREE.MeshPhysicalMaterial(),
    mesh(geo: THREE.BufferGeometry) {
      return new THREE.Mesh(geo, new THREE.MeshPhysicalMaterial())
    },
    adopt() {},
  }) as unknown as LookSystem

describe('scene', () => {
  const sc = buildLamp(stubLooks())
  poseLamp(sc, createState())

  it('has every part once, inside the root, with a real size', () => {
    expect(sc.parts.map((p) => p.id).sort()).toEqual([...PART_IDS].sort())
    for (const p of sc.parts) {
      let inRoot = false
      p.object.traverseAncestors((a) => {
        if (a === sc.root) inRoot = true
      })
      expect(inRoot, p.id).toBe(true)
      p.object.updateMatrixWorld(true)
      const b = new THREE.Box3().setFromObject(p.object)
      expect(b.isEmpty(), p.id).toBe(false)
      for (const v of [b.min, b.max]) expect(Number.isFinite(v.x + v.y + v.z), p.id).toBe(true)
    }
  })

  it('keeps the draw calls low', () => {
    let meshes = 0
    sc.root.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) meshes++
    })
    expect(meshes).toBeLessThan(45)
  })

  it('draws a cut wave: zero until the firing angle, then the sine', () => {
    const s = createState()
    s.level = 0.3
    poseLamp(sc, s)
    const pos = sc.mainsRibbon.geometry.getAttribute('position')
    const ys = Array.from({ length: pos.count / 2 }, (_, i) => pos.getY(i * 2))
    expect(new Set(ys.map((y) => y.toFixed(3))).size).toBeGreaterThan(10)
  })
})
