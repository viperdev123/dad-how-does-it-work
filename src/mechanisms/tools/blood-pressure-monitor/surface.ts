// A surface of revolution about the X axis whose rows can be changed every frame.
import * as THREE from 'three'

export class Revolved extends THREE.BufferGeometry {
  private pos: Float32Array

  /** `rows` profile points, each turned into a ring of `radial` segments */
  constructor(
    readonly rows: number,
    readonly radial: number,
  ) {
    super()
    const w = radial + 1
    this.pos = new Float32Array(rows * w * 3)
    const uv = new Float32Array(rows * w * 2)
    for (let r = 0; r < rows; r++)
      for (let k = 0; k < w; k++) {
        uv[(r * w + k) * 2] = r / (rows - 1)
        uv[(r * w + k) * 2 + 1] = k / radial
      }
    const idx: number[] = []
    for (let r = 0; r < rows - 1; r++)
      for (let k = 0; k < radial; k++) {
        const a = r * w + k
        const b = (r + 1) * w + k
        const c = a + 1
        const d = b + 1
        idx.push(a, c, b, b, c, d)
      }
    this.setAttribute('position', new THREE.BufferAttribute(this.pos, 3))
    this.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
    this.setIndex(idx)
  }

  /** ring `row`: centre (x, cy, 0), semi-axes ry (up) and rz (toward the viewer) */
  set(row: number, x: number, cy: number, ry: number, rz: number) {
    const w = this.radial + 1
    for (let k = 0; k < w; k++) {
      const th = (k / this.radial) * Math.PI * 2
      const i = (row * w + k) * 3
      this.pos[i] = x
      this.pos[i + 1] = cy + ry * Math.cos(th)
      this.pos[i + 2] = rz * Math.sin(th)
    }
  }

  /** call after all rows are set */
  finish() {
    this.getAttribute('position').needsUpdate = true
    this.computeVertexNormals()
    this.computeBoundingSphere()
    this.computeBoundingBox()
  }
}
