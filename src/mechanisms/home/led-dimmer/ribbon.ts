// A flat glowing ribbon whose height follows a sampled curve; updated each frame. Pure geometry.
import * as THREE from 'three'

export interface Ribbon {
  geometry: THREE.BufferGeometry
  /** values[i] is the curve height (world y offset from `baseY`) at sample i */
  set(values: ArrayLike<number>): void
}

export function makeRibbon(
  n: number,
  x0: number,
  x1: number,
  z: number,
  halfWidth: number,
  baseY: number,
): Ribbon {
  const pos = new Float32Array((n + 1) * 2 * 3)
  const nor = new Float32Array((n + 1) * 2 * 3)
  const idx: number[] = []
  for (let i = 0; i <= n; i++) {
    const x = x0 + ((x1 - x0) * i) / n
    for (let k = 0; k < 2; k++) {
      const o = (i * 2 + k) * 3
      pos[o] = x
      pos[o + 1] = baseY
      pos[o + 2] = z
      nor[o + 2] = 1
    }
    if (i < n) {
      const a = i * 2
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
    }
  }
  const geometry = new THREE.BufferGeometry()
  const attr = new THREE.BufferAttribute(pos, 3)
  attr.setUsage(THREE.DynamicDrawUsage)
  geometry.setAttribute('position', attr)
  geometry.setAttribute('normal', new THREE.BufferAttribute(nor, 3))
  geometry.setIndex(idx)
  return {
    geometry,
    set(values) {
      for (let i = 0; i <= n; i++) {
        const y = baseY + values[i]
        pos[i * 2 * 3 + 1] = y - halfWidth
        pos[(i * 2 + 1) * 3 + 1] = y + halfWidth
      }
      attr.needsUpdate = true
      geometry.computeBoundingSphere()
      geometry.computeBoundingBox()
    },
  }
}
