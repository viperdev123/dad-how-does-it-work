// Where a bit of air (or a speck of dust) is at a given moment of its trip through the machine.
import * as THREE from 'three'
import { AIR_POST, AIR_PRE, BIN, CYCLE, INLET, SPREAD, SWIRL, ZONES } from './spec'

const TAU = Math.PI * 2
const clamp01 = (v: number) => Math.min(1, Math.max(0, v))
const smooth = (t: number) => t * t * (3 - 2 * t)
const vec = (p: readonly [number, number, number]) => new THREE.Vector3(p[0], p[1], p[2])

export interface AirPath {
  pre: THREE.CatmullRomCurve3
  post: THREE.CatmullRomCurve3
}

export function createPath(): AirPath {
  return {
    pre: new THREE.CatmullRomCurve3(AIR_PRE.map(vec), false, 'centripetal'),
    post: new THREE.CatmullRomCurve3(AIR_POST.map(vec), false, 'centripetal'),
  }
}

/** radius of the swirl chamber wall at height y: the cylinder, then the cone, then the open tip */
export function wallRadius(y: number): number {
  if (y >= BIN.coneTopY) return BIN.chamberR
  if (y <= BIN.coneTipY) return BIN.coneTipR
  const t = (y - BIN.coneTipY) / (BIN.coneTopY - BIN.coneTipY)
  return BIN.coneTipR + (BIN.chamberR - BIN.coneTipR) * t
}

const finderTop = AIR_POST[0][1]

/** Point of the swirl at height y, angle a, radius r (round the axis of the bin). */
const swirl = (out: THREE.Vector3, y: number, r: number, a: number) =>
  out.set(BIN.cx + r * Math.cos(a), y, r * Math.sin(a))

/** Position along the whole trip, u in [0, 1): nozzle → hose → swirl down → finder up → filters → exhaust. */
export function airPoint(path: AirPath, u: number, out: THREE.Vector3): THREE.Vector3 {
  const { pre, down, up } = CYCLE
  if (u < pre) return path.pre.getPointAt(u / pre, out)
  if (u < down) {
    const w = (u - pre) / (down - pre)
    const y = INLET.y + (SWIRL.endY - INLET.y) * w
    const r = Math.max(SWIRL.upR, wallRadius(y) * INLET.offsetZ)
    return swirl(out, y, r, SWIRL.startAngle + TAU * SWIRL.turnsDown * w)
  }
  if (u < up) {
    const w = (u - down) / (up - down)
    const y = SWIRL.endY + (finderTop - SWIRL.endY) * w
    const a = SWIRL.startAngle + TAU * (SWIRL.turnsDown + SWIRL.turnsUp * w)
    return swirl(out, y, SWIRL.upR, a)
  }
  return path.post.getPointAt(clamp01((u - up) / (1 - up)), out)
}

/** True while the point is inside the cyclone, where it must not be pushed sideways. */
export const inCyclone = (u: number) => u >= CYCLE.pre && u < CYCLE.up

/** How far the particles at this place spread across the pipe (z) and in the plane (n). */
export function spreadAt(x: number, y: number): { sz: number; sn: number } {
  let sz: number = SPREAD.base
  let sn: number = SPREAD.base
  const ramp = (v: number, a: number, b: number) =>
    smooth(clamp01((v - a) / SPREAD.edge)) * smooth(clamp01((b - v) / SPREAD.edge))
  for (const zone of ZONES) {
    const w = ramp(x, zone.x[0], zone.x[1]) * ramp(y, zone.y[0], zone.y[1])
    sz = Math.max(sz, zone.sz * w)
    sn = Math.max(sn, zone.sn * w)
  }
  return { sz, sn }
}

const _a = new THREE.Vector3()
const _b = new THREE.Vector3()

/** unit direction of travel at u (finite difference of airPoint), written into `out` */
export function airTangent(path: AirPath, u: number, out: THREE.Vector3): THREE.Vector3 {
  const e = 0.004
  airPoint(path, Math.min(0.9999, u + e), _a)
  airPoint(path, Math.max(0, u - e), _b)
  out.copy(_a).sub(_b)
  if (out.lengthSq() < 1e-10) out.set(1, 0, 0)
  return out.normalize()
}

/**
 * Where a particle with spread (zi, ni in −1..1) is at u: the centre line moved sideways. Writes the
 * position into `pos` and the direction into `tan`.
 */
export function particleAt(
  path: AirPath,
  u: number,
  zi: number,
  ni: number,
  pos: THREE.Vector3,
  tan: THREE.Vector3,
) {
  airPoint(path, u, pos)
  airTangent(path, u, tan)
  if (inCyclone(u)) return
  const { sz, sn } = spreadAt(pos.x, pos.y)
  // the in-plane normal of the direction of travel
  const nx = -tan.y
  const ny = tan.x
  const len = Math.hypot(nx, ny) || 1
  pos.x += (nx / len) * sn * ni
  pos.y += (ny / len) * sn * ni
  pos.z += sz * zi
}

export { smooth as smoothstep }
