import * as THREE from 'three'

export type CaseMode = 'cut' | 'closed' | 'hidden'

/**
 * Clipping-plane cutaway (SPEC §6.3). The plane has normal (0,0,-1): the half facing the
 * default camera (+Z) is clipped away. Only registered objects (parts with clip: true) are cut.
 */
export class Cutaway {
  readonly plane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0)
  mode: CaseMode = 'cut'
  /** blueprint + closed renders the case see-through */
  translucentWhenClosed = false
  private roots = new Set<THREE.Object3D>()

  register(obj: THREE.Object3D) {
    this.roots.add(obj)
    this.apply()
  }

  unregister(obj: THREE.Object3D) {
    this.roots.delete(obj)
  }

  setMode(mode: CaseMode) {
    this.mode = mode
    this.apply()
  }

  /** Call again after a look change: edge lines and materials may have been added. */
  apply() {
    const cut = this.mode === 'cut'
    const ghost = this.translucentWhenClosed && this.mode === 'closed'
    for (const root of this.roots) {
      root.visible = this.mode !== 'hidden'
      root.traverse((o) => {
        const mat = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined
        if (!mat) return
        for (const m of Array.isArray(mat) ? mat : [mat]) {
          m.clippingPlanes = cut ? [this.plane] : []
          if (!(o as THREE.LineSegments).isLineSegments) {
            m.transparent = ghost
            m.opacity = ghost ? 0.35 : 1
            m.depthWrite = !ghost
          }
          m.needsUpdate = true
        }
      })
    }
  }

  /** Whether a world-space hit on `obj` lies in the clipped-away half. three's raycaster ignores clipping. */
  isClipped(obj: THREE.Object3D, worldPoint: THREE.Vector3) {
    if (this.mode !== 'cut') return false
    for (let o: THREE.Object3D | null = obj; o; o = o.parent) {
      if (this.roots.has(o)) return this.plane.distanceToPoint(worldPoint) < 0
    }
    return false
  }

  dispose() {
    this.roots.clear()
  }
}
