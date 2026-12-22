// Small geometry helpers for the watch: everything is built along the Z axis (the dial axis).
import * as THREE from 'three'
import { bevelExtrude, gearShape, mergeGeometries, roundedBox } from '@/kit'
import { GEAR_SEG, type V2 } from './spec'

const TAU = Math.PI * 2

export const mid = (z: readonly number[]) => (z[0] + z[1]) / 2

/** Merge geometries and free the pieces. */
export function merge(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const keep = list.map((g) => {
    const out = g.index ? g.toNonIndexed() : g
    if (out !== g) g.dispose()
    for (const name of Object.keys(out.attributes))
      if (!['position', 'normal', 'uv'].includes(name)) out.deleteAttribute(name)
    out.clearGroups()
    return out
  })
  const merged = mergeGeometries(keep)
  for (const g of keep) g.dispose()
  return merged
}

/** Solid cylinder along Z from z0 to z1. */
export function cylZ(r: number, z0: number, z1: number, seg = 16) {
  return new THREE.CylinderGeometry(r, r, z1 - z0, seg)
    .rotateX(Math.PI / 2)
    .translate(0, 0, (z0 + z1) / 2)
}

/** Lathe about Z. Profile as [radius, z] pairs. */
export function latheZ(profile: readonly V2[], seg = 64) {
  return new THREE.LatheGeometry(
    profile.map(([r, z]) => new THREE.Vector2(r, z)),
    seg,
  ).rotateX(Math.PI / 2)
}

/** Hollow ring about Z. */
export const ringZ = (ri: number, ro: number, z0: number, z1: number, seg = 48) =>
  latheZ(
    [
      [ri, z0],
      [ro, z0],
      [ro, z1],
      [ri, z1],
      [ri, z0],
    ],
    seg,
  )

/** Disc about Z with rounded edges. */
export function discZ(ri: number, ro: number, z0: number, z1: number, bevel: number, seg = 96) {
  const b = Math.min(bevel, (z1 - z0) / 2 - 1e-4)
  return latheZ(
    [
      [ri, z0],
      [ro - b, z0],
      [ro, z0 + b],
      [ro, z1 - b],
      [ro - b, z1],
      [ri, z1],
      [ri, z0],
    ],
    seg,
  )
}

/** Involute gear in the XY plane (tooth 0 on +x) between z0 and z1. */
export function gearZ(
  teeth: number,
  m: number,
  bore: number,
  z0: number,
  z1: number,
  holes = 0,
  bevel: number = GEAR_SEG.bevel,
) {
  const { shape } = gearShape(teeth, m, bore, holes)
  return bevelExtrude(shape, z1 - z0, bevel, 2).translate(0, 0, mid([z0, z1]))
}

/** Rounded bar between two points in the XY plane (thickness along z). */
export function barXY(a: V2, b: V2, w: number, z0: number, z1: number, r = 0.01) {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1])
  const geo = roundedBox(len, w, z1 - z0, Math.min(r, w / 2 - 1e-4, (z1 - z0) / 2 - 1e-4), 2)
  geo.rotateZ(Math.atan2(b[1] - a[1], b[0] - a[0]))
  geo.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, mid([z0, z1]))
  return geo
}

/** Outline of two circles joined by their outer tangents (a stadium, or a tapered hull). */
export function hullShape(p1: V2, r1: number, p2: V2, r2: number) {
  const dx = p2[0] - p1[0]
  const dy = p2[1] - p1[1]
  const d = Math.hypot(dx, dy)
  const s = new THREE.Shape()
  if (d < 1e-6) {
    s.absarc(p1[0], p1[1], Math.max(r1, r2), 0, TAU, false)
    return s
  }
  const th = Math.atan2(dy, dx)
  const beta = Math.acos(Math.max(-1, Math.min(1, (r1 - r2) / d)))
  const at = (p: V2, r: number, a: number): V2 => [p[0] + r * Math.cos(a), p[1] + r * Math.sin(a)]
  const start = at(p1, r1, th + beta)
  s.moveTo(start[0], start[1])
  const e1 = at(p2, r2, th + beta)
  s.lineTo(e1[0], e1[1])
  s.absarc(p2[0], p2[1], r2, th + beta, th - beta, true)
  const e2 = at(p1, r1, th - beta)
  s.lineTo(e2[0], e2[1])
  s.absarc(p1[0], p1[1], r1, th - beta, th + beta - TAU, true)
  return s
}

/**
 * A thin strip (ribbon) along a spiral centre line, with a rectangular section. `pts` holds the
 * centre points and the outward direction at each; writes 4 vertices per sample into `pos`.
 */
export function fillRibbon(
  pos: Float32Array,
  pts: readonly { x: number; y: number; nx: number; ny: number }[],
  hw: number,
  z0: number,
  z1: number,
) {
  let o = 0
  for (const p of pts) {
    const ox = p.x + p.nx * hw
    const oy = p.y + p.ny * hw
    const ix = p.x - p.nx * hw
    const iy = p.y - p.ny * hw
    pos[o++] = ox
    pos[o++] = oy
    pos[o++] = z1
    pos[o++] = ox
    pos[o++] = oy
    pos[o++] = z0
    pos[o++] = ix
    pos[o++] = iy
    pos[o++] = z0
    pos[o++] = ix
    pos[o++] = iy
    pos[o++] = z1
  }
}

export function ribbonGeometry(
  pts: readonly { x: number; y: number; nx: number; ny: number }[],
  hw: number,
  z0: number,
  z1: number,
) {
  const n = pts.length
  const pos = new Float32Array(n * 12)
  fillRibbon(pos, pts, hw, z0, z1)
  const idx: number[] = []
  for (let i = 0; i < n - 1; i++)
    for (let k = 0; k < 4; k++) {
      const a = i * 4 + k
      const b = i * 4 + ((k + 1) % 4)
      idx.push(a, b, a + 4, b, b + 4, a + 4)
    }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  return geo
}
