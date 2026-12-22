// Parts whose shape is rewritten every frame: the shim discs that bend, and the coil spring.
// Pure geometry code, no assets. Numbers come from spec.ts.
import * as THREE from 'three'
import { SPRING } from './spec'

/**
 * A thin ring-shaped disc (a valve shim) with a hole in the middle. The inner edge stays put and the
 * rim lifts by `lift`, bending the disc into a shallow dish: y = lift · ρ², ρ = 0 at the hole, 1 at the rim.
 */
export class FlexDisc {
  readonly geo: THREE.LatheGeometry
  private base: Float32Array
  private rho: Float32Array
  private kind: Uint8Array
  private ux: Float32Array
  private uz: Float32Array
  private span: number
  private lift = Number.NaN

  constructor(r0: number, rOut: number, t: number, steps: number, seg: number) {
    // counter-clockwise (radius, y): the underside out, the rim up, the top face in, the hole down
    const pts: THREE.Vector2[] = []
    for (let i = 0; i <= steps; i++) pts.push(new THREE.Vector2(r0 + ((rOut - r0) * i) / steps, 0))
    for (let i = steps; i >= 0; i--) pts.push(new THREE.Vector2(r0 + ((rOut - r0) * i) / steps, t))
    pts.push(new THREE.Vector2(r0, 0))
    this.geo = new THREE.LatheGeometry(pts, seg)
    const pos = this.geo.getAttribute('position') as THREE.BufferAttribute
    this.base = Float32Array.from(pos.array)
    this.span = rOut - r0
    const n = pos.count
    this.rho = new Float32Array(n)
    this.kind = new Uint8Array(n)
    this.ux = new Float32Array(n)
    this.uz = new Float32Array(n)
    const per = pts.length
    for (let v = 0; v < n; v++) {
      const x = this.base[v * 3]
      const z = this.base[v * 3 + 2]
      const r = Math.hypot(x, z)
      this.rho[v] = Math.min(1, Math.max(0, (r - r0) / this.span))
      this.ux[v] = r > 1e-9 ? x / r : 0
      this.uz[v] = r > 1e-9 ? z / r : 0
      const j = v % per
      this.kind[v] = j <= steps ? 2 : j <= 2 * steps + 1 ? 1 : 0
    }
    this.setLift(0)
  }

  /** bend the disc: positive lifts the rim up, negative down */
  setLift(lift: number) {
    if (Math.abs(lift - this.lift) < 1e-5) return
    this.lift = lift
    const pos = this.geo.getAttribute('position') as THREE.BufferAttribute
    const nor = this.geo.getAttribute('normal') as THREE.BufferAttribute
    const p = pos.array as Float32Array
    const nr = nor.array as Float32Array
    for (let v = 0; v < pos.count; v++) {
      const rho = this.rho[v]
      p[v * 3 + 1] = this.base[v * 3 + 1] + lift * rho * rho
      const k = this.kind[v]
      if (k === 0) continue
      const slope = (2 * lift * rho) / this.span
      const len = Math.hypot(slope, 1)
      const s = k === 1 ? 1 : -1
      nr[v * 3] = (-slope * this.ux[v] * s) / len
      nr[v * 3 + 1] = s / len
      nr[v * 3 + 2] = (-slope * this.uz[v] * s) / len
    }
    pos.needsUpdate = true
    nor.needsUpdate = true
  }
}

/**
 * A true helical coil spring as a tube around a helix, rebuilt in place when the spring changes
 * length. The end turns are closed (their pitch is one wire diameter), the rest are spread evenly,
 * so compressing the spring really does close up the coils.
 */
export class CoilSpring {
  readonly geo = new THREE.BufferGeometry()
  private pos: Float32Array
  private nor: Float32Array
  private n = SPRING.turns * SPRING.segsPerTurn
  private m = SPRING.radial
  private last = [Number.NaN, Number.NaN]

  constructor() {
    const { n, m } = this
    const count = (n + 1) * (m + 1)
    this.pos = new Float32Array(count * 3)
    this.nor = new Float32Array(count * 3)
    const idx: number[] = []
    for (let i = 0; i < n; i++)
      for (let j = 0; j < m; j++) {
        const a = i * (m + 1) + j
        const b = (i + 1) * (m + 1) + j
        idx.push(a, b, a + 1, b, b + 1, a + 1)
      }
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3))
    this.geo.setAttribute('normal', new THREE.BufferAttribute(this.nor, 3))
    this.geo.setIndex(idx)
    this.update(0, 4)
    // a generous sphere so it is never culled while it changes length
    this.geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 5, 0), SPRING.r + 12)
  }

  /** bottom and top are the heights of the two seats the spring sits between */
  update(bottom: number, top: number) {
    if (Math.abs(bottom - this.last[0]) < 1e-6 && Math.abs(top - this.last[1]) < 1e-6) return
    this.last = [bottom, top]
    const { n, m, pos, nor } = this
    const { r: R, wire, turns, deadTurns: d } = SPRING
    const yBot = bottom + wire
    const total = Math.max(0, top - wire - yBot)
    const closed = 2 * wire
    const activeTurns = turns - 2 * d
    const activeRise = Math.max(0, total - 2 * d * closed)
    const activePitch = activeRise / activeTurns
    const T = new THREE.Vector3()
    const N = new THREE.Vector3()
    const B = new THREE.Vector3()
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * turns
      let y: number
      let pitch: number
      if (a < d) {
        y = yBot + a * closed
        pitch = closed
      } else if (a < turns - d) {
        y = yBot + d * closed + (a - d) * activePitch
        pitch = activePitch
      } else {
        y = yBot + d * closed + activeRise + (a - (turns - d)) * closed
        pitch = closed
      }
      const th = a * Math.PI * 2
      const c = Math.cos(th)
      const s = Math.sin(th)
      T.set(-R * s * Math.PI * 2, pitch, R * c * Math.PI * 2).normalize()
      N.set(-c, 0, -s)
      B.crossVectors(T, N)
      for (let j = 0; j <= m; j++) {
        const phi = (j / m) * Math.PI * 2
        const cp = Math.cos(phi)
        const sp = Math.sin(phi)
        const k = (i * (m + 1) + j) * 3
        const nx = cp * N.x + sp * B.x
        const ny = cp * N.y + sp * B.y
        const nz = cp * N.z + sp * B.z
        nor[k] = nx
        nor[k + 1] = ny
        nor[k + 2] = nz
        pos[k] = R * c + wire * nx
        pos[k + 1] = y + wire * ny
        pos[k + 2] = R * s + wire * nz
      }
    }
    ;(this.geo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true
    ;(this.geo.getAttribute('normal') as THREE.BufferAttribute).needsUpdate = true
  }
}
