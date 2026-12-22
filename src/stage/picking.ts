import * as THREE from 'three'
import type { Cutaway } from './cutaway'

export interface PickHit {
  partId: string
  object: THREE.Object3D
  point: THREE.Vector3
}

const isVisibleInTree = (o: THREE.Object3D) => {
  for (let p: THREE.Object3D | null = o; p; p = p.parent) if (!p.visible) return false
  return true
}

/** Walk up to the first ancestor tagged with userData.partId. */
export function partIdOf(o: THREE.Object3D): string | null {
  for (let p: THREE.Object3D | null = o; p; p = p.parent) {
    const id = p.userData?.partId
    if (typeof id === 'string') return id
  }
  return null
}

/**
 * Hover / click picking. The raycast runs at most once per frame (call `update()` from the
 * frame loop). Hits that are hidden, or in the clipped-away half of the cutaway, are skipped.
 */
export class Picking {
  private pending: PointerEvent | null = null
  private down: { x: number; y: number } | null = null
  private ray = new THREE.Raycaster()
  private ndc = new THREE.Vector2()
  private hoverId: string | null = null
  private listeners: Array<[string, EventListener]> = []

  onHover: (hit: PickHit | null, e: PointerEvent | null) => void = () => {}
  onClick: (hit: PickHit | null) => void = () => {}

  constructor(
    private canvas: HTMLCanvasElement,
    private camera: THREE.Camera,
    private root: () => THREE.Object3D,
    private cutaway: Cutaway,
  ) {
    const on = (type: string, fn: (e: PointerEvent) => void) => {
      canvas.addEventListener(type, fn as EventListener)
      this.listeners.push([type, fn as EventListener])
    }
    on('pointermove', (e) => (this.pending = e))
    on('pointerleave', () => {
      this.pending = null
      this.setHover(null, null)
    })
    on('pointerdown', (e) => (this.down = { x: e.clientX, y: e.clientY }))
    on('pointerup', (e) => {
      const d = this.down
      this.down = null
      // a drag rotates the camera; only a near-stationary press is a click
      if (d && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 5) this.onClick(this.pickAt(e))
    })
  }

  pickAt(e: { clientX: number; clientY: number }): PickHit | null {
    const r = this.canvas.getBoundingClientRect()
    this.ndc.set(
      ((e.clientX - r.left) / r.width) * 2 - 1,
      -((e.clientY - r.top) / r.height) * 2 + 1,
    )
    this.ray.setFromCamera(this.ndc, this.camera)
    for (const h of this.ray.intersectObject(this.root(), true)) {
      if (!isVisibleInTree(h.object)) continue
      if (this.cutaway.isClipped(h.object, h.point)) continue
      const partId = partIdOf(h.object)
      if (partId) return { partId, object: h.object, point: h.point }
    }
    return null
  }

  /** Call once per frame. */
  update() {
    const e = this.pending
    this.pending = null
    if (!e) return
    if (e.buttons) return this.setHover(null, null) // orbiting
    this.setHover(this.pickAt(e), e)
  }

  private setHover(hit: PickHit | null, e: PointerEvent | null) {
    const id = hit?.partId ?? null
    if (id === this.hoverId && !hit) return
    this.hoverId = id
    this.onHover(hit, e)
  }

  dispose() {
    for (const [t, fn] of this.listeners) this.canvas.removeEventListener(t, fn)
    this.listeners = []
  }
}
