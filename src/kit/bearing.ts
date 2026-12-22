import * as THREE from 'three'
import { ringX } from './lathe'

export interface BearingMaterials {
  ring: THREE.Material
  ball: THREE.Material
}

export const BEARING = { balls: 10, ballRadius: 0.062, width: 0.16, ringGap: 0.2, ringWall: 0.08 }

/** Ball bearing along X: two rings plus 10 balls as one InstancedMesh. Geometry is owned by the caller's dispose of the group. */
export function createBearing(ri: number, mats: BearingMaterials) {
  const { balls, ballRadius, width, ringGap, ringWall } = BEARING
  const g = new THREE.Group()
  const outer = new THREE.Mesh(ringX(ri + ringGap, ri + ringGap + 0.12, width), mats.ring)
  const inner = new THREE.Mesh(ringX(ri, ri + ringWall, width), mats.ring)
  const ball = new THREE.InstancedMesh(
    new THREE.SphereGeometry(ballRadius, 12, 8),
    mats.ball,
    balls,
  )
  const d = new THREE.Object3D()
  for (let i = 0; i < balls; i++) {
    const a = (i * Math.PI * 2) / balls
    d.position.set(0, (ri + 0.14) * Math.cos(a), (ri + 0.14) * Math.sin(a))
    d.updateMatrix()
    ball.setMatrixAt(i, d.matrix)
  }
  g.add(outer, inner, ball)
  return { group: g, outer, inner, balls: ball }
}
