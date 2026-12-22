import * as THREE from 'three'
import gsap from 'gsap'
import type { PartDef } from '@/mechanisms/types'

const DURATION = 0.8
const _q = new THREE.Quaternion()
const _v = new THREE.Vector3()

interface Item {
  obj: THREE.Object3D
  /** world-space offset at full explosion */
  off: THREE.Vector3
  /** rest-pose world centre, the dashed line starts here */
  c0: THREE.Vector3
  /** local offset currently added to obj.position */
  applied: THREE.Vector3
}

/**
 * Exploded view (SPEC §5). Offsets are world-space, so a part inside a spinning group still slides
 * straight. Because a mechanism may rewrite a part's position every frame, the previous offset is
 * taken off before `update` and the new one put back after it: the rest pose is never lost.
 */
export class Explode {
  /** 0 = assembled, 1 = fully exploded */
  k = 0
  private items: Item[] = []
  private lines: THREE.LineSegments
  private tween: gsap.core.Tween | null = null

  constructor(
    parts: PartDef[],
    private scene: THREE.Object3D,
  ) {
    scene.updateMatrixWorld(true)
    for (const p of parts) {
      if (!p.explode) continue
      const c0 = new THREE.Box3().setFromObject(p.object).getCenter(new THREE.Vector3())
      this.items.push({
        obj: p.object,
        off: new THREE.Vector3(...p.explode),
        c0,
        applied: new THREE.Vector3(),
      })
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute(
      'position',
      new THREE.BufferAttribute(new Float32Array(this.items.length * 6), 3),
    )
    this.lines = new THREE.LineSegments(
      geo,
      new THREE.LineDashedMaterial({
        color: 0x9aa3ad,
        dashSize: 0.12,
        gapSize: 0.1,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
      }),
    )
    this.lines.frustumCulled = false
    this.lines.visible = false
    scene.add(this.lines)
  }

  get active() {
    return this.k > 0.001
  }

  set(on: boolean, instant = false) {
    this.tween?.kill()
    if (instant) {
      this.k = on ? 1 : 0
      return
    }
    this.tween = gsap.to(this, { k: on ? 1 : 0, duration: DURATION, ease: 'power2.inOut' })
  }

  /** Call right before the mechanism updates its pose. */
  before() {
    for (const it of this.items) {
      if (it.applied.lengthSq() === 0) continue
      it.obj.position.sub(it.applied)
      it.applied.set(0, 0, 0)
    }
  }

  /** Call right after the mechanism updated its pose. */
  after() {
    const on = this.active
    this.lines.visible = on
    if (!on) return
    const pos = this.lines.geometry.getAttribute('position') as THREE.BufferAttribute
    this.items.forEach((it, i) => {
      const parent = it.obj.parent
      if (parent) {
        parent.updateWorldMatrix(true, false)
        parent.getWorldQuaternion(_q).invert()
        _v.copy(it.off).multiplyScalar(this.k).applyQuaternion(_q)
        it.obj.position.add(_v)
        it.applied.copy(_v)
      }
      const e = it.c0
      pos.setXYZ(i * 2, e.x, e.y, e.z)
      pos.setXYZ(
        i * 2 + 1,
        e.x + it.off.x * this.k,
        e.y + it.off.y * this.k,
        e.z + it.off.z * this.k,
      )
    })
    pos.needsUpdate = true
    this.lines.computeLineDistances()
  }

  dispose() {
    this.tween?.kill()
    this.before()
    this.scene.remove(this.lines)
    this.lines.geometry.dispose()
    ;(this.lines.material as THREE.Material).dispose()
  }
}
