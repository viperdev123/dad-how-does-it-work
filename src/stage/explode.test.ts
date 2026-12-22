import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import type { PartDef } from '@/mechanisms/types'
import { Explode } from './explode'

function rig() {
  const scene = new THREE.Scene()
  const spinner = new THREE.Group() // spins like the countershaft group
  const child = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1))
  child.position.set(0.3, 0, 0)
  spinner.add(child)
  const slider = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1)) // a part whose pose the mechanism rewrites
  scene.add(spinner, slider)
  const part = (id: string, object: THREE.Object3D, explode: [number, number, number]) =>
    ({ id, object, explode, labelKey: '', group: '', material: 'steel' }) as unknown as PartDef
  const ex = new Explode([part('a', child, [0, -1.6, 0]), part('b', slider, [-1.8, 0, 0])], scene)
  const frame = (spin: number, x: number) => {
    ex.before()
    spinner.rotation.x = spin // the mechanism's own update
    slider.position.x = x
    ex.after()
  }
  return { ex, child, slider, spinner, frame }
}

describe('Explode', () => {
  it('moves a part in world space even inside a spinning group', () => {
    const { ex, child, frame } = rig()
    ex.set(true, true)
    const base = new THREE.Vector3()
    for (const spin of [0, 0.9, 2.2, 4]) {
      frame(spin, 0)
      child.updateWorldMatrix(true, false)
      const w = child.getWorldPosition(base)
      // un-exploded world position is (0.3·1, 0.3·0, 0) rotated about x: x stays 0.3, and the offset is exactly (0, -1.6, 0)
      expect(w.x).toBeCloseTo(0.3, 6)
      expect(Math.hypot(w.y, w.z)).toBeCloseTo(1.6, 6)
      expect(w.y).toBeCloseTo(-1.6, 6)
    }
  })

  it('returns every part to its pose when collapsed, even though the pose keeps changing', () => {
    const { ex, child, slider, frame } = rig()
    ex.set(true, true)
    frame(1, 0.5)
    frame(2, 0.7)
    expect(slider.position.x).toBeCloseTo(0.7 - 1.8, 6)
    ex.set(false, true)
    frame(3, 0.9)
    expect(slider.position.x).toBeCloseTo(0.9, 9)
    expect(child.position.toArray()).toEqual([0.3, 0, 0])
  })

  it('draws the dashed lines only while exploded and disposes cleanly', () => {
    const { ex, frame } = rig()
    const lines = () => (ex as unknown as { lines: THREE.LineSegments }).lines
    frame(0, 0)
    expect(lines().visible).toBe(false)
    ex.set(true, true)
    frame(0, 0)
    expect(lines().visible).toBe(true)
    ex.dispose()
    expect(lines().parent).toBeNull()
  })
})
