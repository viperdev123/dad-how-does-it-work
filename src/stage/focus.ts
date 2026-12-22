import * as THREE from 'three'
import type { PartDef } from '@/mechanisms/types'
import type { Cutaway } from './cutaway'
import type { PostFx } from './post'

const DIM_OPACITY = 0.25

const materialsOf = (obj: THREE.Object3D) => {
  const out = new Set<THREE.Material>()
  obj.traverse((o) => {
    const m = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined
    for (const x of Array.isArray(m) ? m : m ? [m] : []) out.add(x)
  })
  return out
}

/** Outline / dim / isolate for tours and hover (SPEC §8). Parts are looked up by id. */
export class FocusFx {
  private byId: Map<string, PartDef>
  private focusIds: string[] = []
  private hoverId: string | null = null
  private selectedId: string | null = null
  private saved = new Map<
    THREE.Material,
    { transparent: boolean; opacity: number; depthWrite: boolean }
  >()
  private isolated: PartDef[] = []
  private dimOn = false

  constructor(
    private parts: PartDef[],
    private cutaway: Cutaway,
    private post: PostFx | null,
  ) {
    this.byId = new Map(parts.map((p) => [p.id, p]))
  }

  private applyOutline() {
    if (!this.post) return
    const ids = new Set(this.focusIds)
    if (this.hoverId) ids.add(this.hoverId)
    if (this.selectedId) ids.add(this.selectedId)
    const objs: THREE.Object3D[] = []
    for (const id of ids) {
      const p = this.byId.get(id)
      if (p) objs.push(p.object)
    }
    this.post.setSelection(objs)
  }

  setFocus(ids: string[]) {
    this.focusIds = ids
    this.applyOutline()
    if (this.dimOn) this.setDim(true)
  }
  setSelected(id: string | null) {
    this.selectedId = id
    this.applyOutline()
  }
  setHover(id: string | null) {
    this.hoverId = id
    this.applyOutline()
  }

  setDim(on: boolean, keep: string[] = this.focusIds) {
    this.dimOn = on
    for (const [m, s] of this.saved) {
      m.transparent = s.transparent
      m.opacity = s.opacity
      m.depthWrite = s.depthWrite
      m.needsUpdate = true
    }
    this.saved.clear()
    if (!on) return
    const kept = new Set(keep)
    for (const p of this.parts) {
      if (p.clip || kept.has(p.id)) continue // the case has its own transparency rules
      for (const m of materialsOf(p.object)) {
        this.saved.set(m, {
          transparent: m.transparent,
          opacity: m.opacity,
          depthWrite: m.depthWrite,
        })
        m.transparent = true
        m.opacity = DIM_OPACITY
        m.depthWrite = false
        m.needsUpdate = true
      }
    }
  }

  /** Show only `ids`, each cut in half so the inside can be seen. `null` restores everything. */
  setIsolate(ids: string[] | null) {
    for (const p of this.isolated) {
      this.cutaway.unregister(p.object)
      for (const m of materialsOf(p.object)) {
        m.clippingPlanes = []
        m.needsUpdate = true
      }
    }
    this.isolated = []
    if (!ids) {
      for (const p of this.parts) p.object.visible = true
      this.cutaway.apply() // the case obeys its own mode again
      return
    }
    const show = new Set(ids)
    for (const p of this.parts) {
      p.object.visible = show.has(p.id)
      if (show.has(p.id)) this.isolated.push(p)
    }
    for (const p of this.isolated) if (!p.clip) this.cutaway.register(p.object)
  }

  dispose() {
    this.setDim(false)
    this.setIsolate(null)
    this.post?.setSelection([])
  }
}
