// Soft-edged building blocks: real parts are never a razor-sharp box. All pure geometry, no assets.
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

/** Box with rounded edges, centred on the origin. `r` is clamped so it always fits. */
export function roundedBox(w: number, h: number, d: number, r: number, segments = 3) {
  const rr = Math.max(1e-4, Math.min(r, Math.min(w, h, d) / 2 - 1e-4))
  return new RoundedBoxGeometry(w, h, d, segments, rr)
}

/** Box between min/max corners with rounded edges. */
export function roundedBoxBetween(
  x: [number, number],
  y: [number, number],
  z: [number, number],
  r: number,
  segments = 3,
) {
  const geo = roundedBox(x[1] - x[0], y[1] - y[0], z[1] - z[0], r, segments)
  geo.translate((x[0] + x[1]) / 2, (y[0] + y[1]) / 2, (z[0] + z[1]) / 2)
  return geo
}

/**
 * Rectangle outline in XY with rounded corners. `r` is one radius, or [bottom-left, bottom-right,
 * top-right, top-left]; radii are clamped to fit.
 */
export function roundedRectShape(
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  r: number | [number, number, number, number],
) {
  const lim = Math.min(x1 - x0, y1 - y0) / 2
  const [bl, br, tr, tl] = (Array.isArray(r) ? r : [r, r, r, r]).map((v) => Math.min(v, lim))
  const s = new THREE.Shape()
  s.moveTo(x0 + bl, y0)
  s.lineTo(x1 - br, y0)
  if (br > 0) s.absarc(x1 - br, y0 + br, br, -Math.PI / 2, 0, false)
  s.lineTo(x1, y1 - tr)
  if (tr > 0) s.absarc(x1 - tr, y1 - tr, tr, 0, Math.PI / 2, false)
  s.lineTo(x0 + tl, y1)
  if (tl > 0) s.absarc(x0 + tl, y1 - tl, tl, Math.PI / 2, Math.PI, false)
  s.lineTo(x0, y0 + bl)
  if (bl > 0) s.absarc(x0 + bl, y0 + bl, bl, Math.PI, 1.5 * Math.PI, false)
  return s
}

/**
 * Round the corners of an open polyline: each interior vertex is replaced by a quadratic curve that
 * starts and ends `radius` away along the two edges (shortened if an edge is too short).
 */
export function filletPolyline(
  pts: readonly (readonly [number, number])[],
  radius: number,
  segments = 6,
): [number, number][] {
  if (pts.length < 3 || radius <= 0) return pts.map((p) => [p[0], p[1]])
  const out: [number, number][] = [[pts[0][0], pts[0][1]]]
  for (let i = 1; i < pts.length - 1; i++) {
    const [px, py] = pts[i - 1]
    const [vx, vy] = pts[i]
    const [nx, ny] = pts[i + 1]
    const lp = Math.hypot(vx - px, vy - py)
    const ln = Math.hypot(nx - vx, ny - vy)
    const t = Math.min(radius, lp / 2, ln / 2)
    const a: [number, number] = [vx + ((px - vx) / lp) * t, vy + ((py - vy) / lp) * t]
    const b: [number, number] = [vx + ((nx - vx) / ln) * t, vy + ((ny - vy) / ln) * t]
    for (let s = 0; s <= segments; s++) {
      const u = s / segments
      const k0 = (1 - u) * (1 - u)
      const k1 = 2 * u * (1 - u)
      const k2 = u * u
      out.push([k0 * a[0] + k1 * vx + k2 * b[0], k0 * a[1] + k1 * vy + k2 * b[1]])
    }
  }
  out.push([pts[pts.length - 1][0], pts[pts.length - 1][1]])
  return out
}

/** Pipe through 3D points whose corners are bent with radius `bend` (like a real brake pipe). */
export function bentPipe(
  pts: readonly (readonly [number, number, number])[],
  radius: number,
  bend: number,
  radial = 10,
) {
  const v = pts.map((p) => new THREE.Vector3(p[0], p[1], p[2]))
  const path = new THREE.CurvePath<THREE.Vector3>()
  let cursor = v[0].clone()
  for (let i = 1; i < v.length - 1; i++) {
    const lp = v[i].distanceTo(v[i - 1])
    const ln = v[i].distanceTo(v[i + 1])
    const t = Math.min(bend, lp / 2, ln / 2)
    const a = v[i].clone().add(v[i - 1].clone().sub(v[i]).normalize().multiplyScalar(t))
    const b = v[i].clone().add(v[i + 1].clone().sub(v[i]).normalize().multiplyScalar(t))
    if (a.distanceTo(cursor) > 1e-6) path.add(new THREE.LineCurve3(cursor.clone(), a))
    path.add(new THREE.QuadraticBezierCurve3(a, v[i].clone(), b))
    cursor = b
  }
  path.add(new THREE.LineCurve3(cursor.clone(), v[v.length - 1].clone()))
  const segs = Math.max(8, Math.ceil(path.getLength() * 14))
  return new THREE.TubeGeometry(path, segs, radius, radial, false)
}

/** A smooth flexible hose along a spline. */
export function splineHose(
  pts: readonly (readonly [number, number, number])[],
  radius: number,
  radial = 12,
) {
  const curve = new THREE.CatmullRomCurve3(
    pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])),
    false,
    'centripetal',
  )
  return new THREE.TubeGeometry(curve, Math.max(16, pts.length * 18), radius, radial, false)
}

/**
 * Extrude a 2D shape (XY) along Z with a rounded bevel. The result is centred on z = 0 and its total
 * depth is `depth` (the bevel is included, not added).
 */
export function bevelExtrude(shape: THREE.Shape, depth: number, bevel: number, segments = 3) {
  const b = Math.min(bevel, depth / 2 - 1e-4)
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: depth - 2 * b,
    bevelEnabled: b > 0,
    bevelThickness: b,
    bevelSize: b,
    bevelOffset: -b,
    bevelSegments: segments,
    curveSegments: 24,
  })
  geo.translate(0, 0, -(depth - 2 * b) / 2)
  return geo
}

/** Hexagon-head bolt along +Y with a chamfered head and a plain shank. */
export function hexBolt(headR: number, headH: number, shankR: number, shankLen: number) {
  const head = new THREE.CylinderGeometry(headR, headR, headH, 6)
  head.translate(0, headH / 2, 0)
  const shank = new THREE.CylinderGeometry(shankR, shankR, shankLen, 12)
  shank.translate(0, -shankLen / 2, 0)
  const merged = mergeGeometries([head, shank])
  head.dispose()
  shank.dispose()
  return merged
}

/** Concatenate indexed geometries that share the same attributes (position, normal, uv). */
export function mergeGeometries(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const pos: number[] = []
  const nor: number[] = []
  const uv: number[] = []
  const idx: number[] = []
  let base = 0
  for (const g of list) {
    const p = g.getAttribute('position')
    const n = g.getAttribute('normal')
    const t = g.getAttribute('uv')
    for (let i = 0; i < p.count; i++) {
      pos.push(p.getX(i), p.getY(i), p.getZ(i))
      if (n) nor.push(n.getX(i), n.getY(i), n.getZ(i))
      if (t) uv.push(t.getX(i), t.getY(i))
    }
    const ix = g.getIndex()
    if (ix) for (let i = 0; i < ix.count; i++) idx.push(ix.getX(i) + base)
    else for (let i = 0; i < p.count; i++) idx.push(i + base)
    base += p.count
  }
  const out = new THREE.BufferGeometry()
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  if (nor.length) out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  if (uv.length) out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  out.setIndex(idx)
  return out
}
