import * as THREE from 'three'

export type LookId = 'studio' | 'blueprint'
export type MaterialRole =
  | 'steel'
  | 'shaft'
  | 'dark'
  | 'brass'
  | 'friction'
  | 'fork'
  | 'case'
  /** glossy painted metal; the colour can be set per part with a tint */
  | 'paint'
  | 'rubber'
  /** see-through plastic */
  | 'glass'
  | 'chrome'
  /** matt cast metal */
  | 'cast'

interface StudioMat {
  color: number
  metalness: number
  roughness: number
  clearcoat?: number
  opacity?: number
}
const STUDIO: Record<MaterialRole, StudioMat> = {
  steel: { color: 0xa9afb8, metalness: 1, roughness: 0.34 },
  shaft: { color: 0x8a919b, metalness: 1, roughness: 0.26 },
  dark: { color: 0x6d737c, metalness: 1, roughness: 0.35 },
  brass: { color: 0xd4a637, metalness: 1, roughness: 0.32 },
  friction: { color: 0x4a3c33, metalness: 0, roughness: 0.92 },
  fork: { color: 0x7d8794, metalness: 0.8, roughness: 0.45 },
  case: { color: 0x434a54, metalness: 0.6, roughness: 0.66 },
  paint: { color: 0xc4161c, metalness: 0.2, roughness: 0.4, clearcoat: 1 },
  rubber: { color: 0x1a1c1f, metalness: 0, roughness: 0.85 },
  glass: { color: 0xcfe8ff, metalness: 0, roughness: 0.08, opacity: 0.3 },
  chrome: { color: 0xdfe3e8, metalness: 1, roughness: 0.14 },
  cast: { color: 0x7b7f86, metalness: 0.75, roughness: 0.6 },
}
const BLUEPRINT: Record<string, number> = {
  input: 0x7b61ff,
  counter: 0x22a699,
  main: 0x3d7bf0,
  output: 0x3a4657,
  synchro: 0xf2b632,
  fork: 0x9aa5b3,
  clutch: 0xc4577d,
  case: 0xffffff,
  idler: 0x147a70,
  brass: 0xe0a92a,
  friction: 0x6b5446,
}
const BLUEPRINT_FALLBACK = 0x8899aa

interface LookSettings {
  exposure: number
  key: number
  rim: number
}
const SETTINGS: Record<LookId, LookSettings> = {
  studio: { exposure: 0.9, key: 1.6, rim: 0.8 },
  blueprint: { exposure: 1.15, key: 2.2, rim: 0.3 },
}

/** Edge lines appear on the blueprint look only. Threshold angle 38°. */
const EDGE_ANGLE = 38

export interface LookTargets {
  setExposure: (v: number) => void
  key: THREE.DirectionalLight
  rim: THREE.DirectionalLight
}

/**
 * Material factory that knows the visual themes. One material per part so a part can be
 * highlighted alone; geometry may be shared between parts.
 */
export class LookSystem {
  look: LookId = 'studio'
  private meshes = new Set<THREE.Mesh | THREE.InstancedMesh>()
  private materials = new Set<THREE.MeshPhysicalMaterial>()
  private edges: THREE.LineSegments[] = []
  private edgeMaterial: THREE.LineBasicMaterial | null = null
  private listeners = new Set<(look: LookId) => void>()

  constructor(private t: LookTargets) {}

  /** Create a material for a part and track it so themes can recolour it. */
  material(role: MaterialRole, group: string, tint?: number): THREE.MeshPhysicalMaterial {
    const m = new THREE.MeshPhysicalMaterial({ side: THREE.DoubleSide })
    m.userData = { role, group, tint }
    this.materials.add(m)
    this.paint(m)
    return m
  }

  /** Create a tracked mesh with its own material. */
  mesh(geo: THREE.BufferGeometry, role: MaterialRole, group: string, tint?: number) {
    const mesh = new THREE.Mesh(geo, this.material(role, group, tint))
    this.meshes.add(mesh)
    if (this.look === 'blueprint') this.addEdges(mesh)
    return mesh
  }

  /** Track a mesh built elsewhere (e.g. by the kit). Instanced meshes get no edge lines. */
  adopt(mesh: THREE.Mesh | THREE.InstancedMesh) {
    this.meshes.add(mesh)
    if (this.look === 'blueprint') this.addEdges(mesh)
  }

  onChange(cb: (look: LookId) => void) {
    this.listeners.add(cb)
    return () => this.listeners.delete(cb)
  }

  set(look: LookId) {
    this.look = look
    document.documentElement.dataset.look = look
    for (const m of this.materials) this.paint(m)
    if (look === 'blueprint') for (const mesh of this.meshes) this.addEdges(mesh)
    for (const e of this.edges) e.visible = look === 'blueprint'
    const s = SETTINGS[look]
    this.t.setExposure(s.exposure)
    this.t.key.intensity = s.key
    this.t.rim.intensity = s.rim
    this.listeners.forEach((cb) => cb(look))
  }

  private paint(m: THREE.MeshPhysicalMaterial) {
    const { role, group, tint } = m.userData as {
      role: MaterialRole
      group: string
      tint?: number
    }
    if (this.look === 'studio') {
      const s = STUDIO[role]
      m.color.setHex(tint ?? s.color)
      m.metalness = s.metalness
      m.roughness = s.roughness
      m.clearcoat = s.clearcoat ?? 0
      m.transparent = s.opacity !== undefined
      m.opacity = s.opacity ?? 1
      m.depthWrite = s.opacity === undefined
      m.envMapIntensity = role === 'case' ? 0.45 : 0.7
    } else {
      const key = role === 'brass' || role === 'friction' ? role : group
      m.color.setHex(BLUEPRINT[key] ?? BLUEPRINT_FALLBACK)
      m.metalness = 0
      m.roughness = 0.75
      m.clearcoat = 0
      m.transparent = false
      m.opacity = 1
      m.depthWrite = true
      m.envMapIntensity = 0.55
    }
    m.needsUpdate = true
  }

  private addEdges(mesh: THREE.Mesh | THREE.InstancedMesh) {
    if ((mesh as THREE.InstancedMesh).isInstancedMesh) return
    if (mesh.userData.edges) return
    this.edgeMaterial ??= new THREE.LineBasicMaterial({
      color: 0x1b2533,
      transparent: true,
      opacity: 0.55,
    })
    const e = new THREE.LineSegments(
      new THREE.EdgesGeometry(mesh.geometry, EDGE_ANGLE),
      this.edgeMaterial,
    )
    e.raycast = () => {} // never pickable
    e.userData.isEdges = true
    mesh.userData.edges = e
    mesh.add(e)
    this.edges.push(e)
  }

  dispose() {
    for (const e of this.edges) {
      e.removeFromParent()
      e.geometry.dispose()
    }
    this.edgeMaterial?.dispose()
    for (const m of this.materials) m.dispose()
    this.edges = []
    this.materials.clear()
    this.meshes.clear()
    this.listeners.clear()
  }
}
