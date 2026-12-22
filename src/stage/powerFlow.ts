import * as THREE from 'three'
import type { LookId } from './looks'

interface FlowPart {
  flowId: string
  materials: THREE.MeshStandardMaterial[]
}

const HOT: Record<LookId, { color: number; gain: number }> = {
  studio: { color: 0xff5a10, gain: 0.9 },
  blueprint: { color: 0xff4f00, gain: 1.1 },
}

/** Glows every part whose flow id the mechanism reports (SPEC §6.4). */
export class PowerFlow {
  enabled = true
  private parts: FlowPart[] = []
  private color = new THREE.Color()

  /** Collect the materials of each part (one material per part is the rule, groups may hold several). */
  setParts(parts: { object: THREE.Object3D; flowId?: string }[]) {
    this.reset()
    this.parts = []
    for (const p of parts) {
      if (!p.flowId) continue
      const materials = new Set<THREE.MeshStandardMaterial>()
      p.object.traverse((o) => {
        const m = (o as THREE.Mesh).material
        for (const x of Array.isArray(m) ? m : m ? [m] : [])
          if ((x as THREE.MeshStandardMaterial).isMeshStandardMaterial)
            materials.add(x as THREE.MeshStandardMaterial)
      })
      this.parts.push({ flowId: p.flowId, materials: [...materials] })
    }
  }

  update(t: number, on: Set<string> | null, look: LookId) {
    const active = this.enabled ? on : null
    const k = 0.55 + 0.35 * Math.sin(t * 4.2)
    const { color, gain } = HOT[look]
    this.color.setHex(color)
    for (const p of this.parts) {
      const lit = !!active?.has(p.flowId)
      for (const m of p.materials) {
        if (lit) {
          m.emissive.copy(this.color)
          m.emissiveIntensity = k * gain
        } else if (m.emissiveIntensity) m.emissiveIntensity = 0
      }
    }
  }

  private reset() {
    for (const p of this.parts) for (const m of p.materials) m.emissiveIntensity = 0
  }

  dispose() {
    this.reset()
    this.parts = []
  }
}
