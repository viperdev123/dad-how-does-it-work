// Builds the water dispenser scene graph. All numbers come from spec.ts.
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { Brush, Evaluator, SUBTRACTION } from 'three-bvh-csg'
import {
  bentPipe,
  bevelExtrude,
  cylX,
  filletPolyline,
  roundedBoxBetween,
  roundedRectShape,
} from '@/kit'
import type { LookSystem, MaterialRole } from '@/stage/looks'
import type { PartDef } from '../../types'
import { PART_TINT, partMeta } from './parts'
import {
  BOTTLE_SHAPE,
  BUBBLES,
  CAB,
  CAP,
  CHASSIS,
  COMP,
  COND,
  COLD_SHAPE,
  ELEMENT,
  EVAP,
  FLOAT,
  FUSE,
  HOT_SHAPE,
  LAMP,
  LOCK,
  PAINT,
  PIPES,
  SEAT,
  SEG,
  TANK_WALL,
  TAP,
  THERMO,
  TRAY,
  WATER_TINT,
} from './spec'

type R2 = readonly [number, number]
type P2 = readonly [number, number]
type P3 = readonly [number, number, number]

/** points exactly on the axis give the lathe zero-length normals: keep them a hair off it */
const offAxis = (p: THREE.Vector2) => new THREE.Vector2(Math.max(SEG.pole, p.x), p.y)

/**
 * Long straight segments would blend the lathe normals of their two far ends into streaks of shading;
 * cutting them into short ones keeps the shading smooth.
 */
export function densify(pts: THREE.Vector2[], maxLen: number): THREE.Vector2[] {
  const out: THREE.Vector2[] = []
  pts.forEach((p, i) => {
    if (i > 0) {
      const a = pts[i - 1]
      const n = Math.ceil(a.distanceTo(p) / maxLen)
      for (let k = 1; k < n; k++) out.push(a.clone().lerp(p, k / n))
    }
    out.push(p)
  })
  return out
}
const smooth = (outline: THREE.Vector2[]) => densify(outline, SEG.maxLen).map(offAxis)

/** A water volume: a lathe cut off at a height, rebuilt when the level changes. */
export class WaterLathe {
  readonly mesh: THREE.Mesh
  private lastH = NaN
  constructor(
    material: THREE.Material,
    private profile: readonly P2[],
    private seg: number,
  ) {
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), material)
    this.set(profile[profile.length - 1][1])
  }
  /** lowest and highest y of the profile */
  get yMin() {
    return this.profile[0][1]
  }
  get yMax() {
    return this.profile[this.profile.length - 1][1]
  }
  set(h: number) {
    if (Math.abs(h - this.lastH) < 0.004) return
    this.lastH = h
    const old = this.mesh.geometry
    this.mesh.geometry = new THREE.LatheGeometry(
      clipProfile(this.profile, h).map(offAxis),
      this.seg,
    )
    old.dispose()
  }
  dispose() {
    this.mesh.geometry.dispose()
  }
}

/** The profile of a water volume up to height h, closed across the top. */
export function clipProfile(profile: readonly P2[], h: number): THREE.Vector2[] {
  const out: THREE.Vector2[] = []
  for (let i = 0; i < profile.length; i++) {
    const [r, y] = profile[i]
    if (y <= h) {
      out.push(new THREE.Vector2(r, y))
      continue
    }
    if (i > 0) {
      const [r0, y0] = profile[i - 1]
      if (y0 < h) {
        const k = (h - y0) / (y - y0)
        out.push(new THREE.Vector2(r0 + (r - r0) * k, h))
      }
    }
    break
  }
  if (out.length === 0) out.push(new THREE.Vector2(0, profile[0][1]))
  const top = out[out.length - 1]
  out.push(new THREE.Vector2(0, top.y))
  if (out.length < 3) out.splice(1, 0, new THREE.Vector2(1e-3, top.y))
  return out
}

/** Shift a path sideways (to the left of its direction) by t, mitred at the corners. */
export function offsetPath(pts: readonly P2[], t: number): [number, number][] {
  const seg = (a: P2, b: P2): [number, number] => {
    const dx = b[0] - a[0]
    const dy = b[1] - a[1]
    const len = Math.hypot(dx, dy)
    return len < 1e-9 ? [0, 0] : [-dy / len, dx / len]
  }
  return pts.map((p, i) => {
    const prev = pts[Math.max(0, i - 1)]
    const next = pts[Math.min(pts.length - 1, i + 1)]
    const a = seg(prev, p)
    const b = seg(p, next)
    let nx = a[0] + b[0]
    let ny = a[1] + b[1]
    const len = Math.hypot(nx, ny)
    if (len < 1e-9) {
      nx = b[0] || a[0]
      ny = b[1] || a[1]
    } else {
      nx /= len
      ny /= len
    }
    const dot = Math.max(0.3, nx * (a[0] || b[0]) + ny * (a[1] || b[1]))
    return [p[0] + (nx * t) / dot, p[1] + (ny * t) / dot] as [number, number]
  })
}

/** A thin lathe shell: the path and the same path moved inward by t, joined into one outline. */
export function shellOutline(path: readonly P2[], t: number): THREE.Vector2[] {
  const inner = offsetPath(path, t).map(([r, y]) => [Math.max(0, r), y] as P2)
  return [...path, ...[...inner].reverse()].map(([r, y]) => new THREE.Vector2(r, y))
}

/** Volume (L) up to each node of a profile that rises monotonically, for mapping a fill share to a height. */
export function volumeTable(profile: readonly P2[]): { y: number; v: number }[] {
  const out = [{ y: profile[0][1], v: 0 }]
  for (let i = 1; i < profile.length; i++) {
    const [r0, y0] = profile[i - 1]
    const [r1, y1] = profile[i]
    const dv = ((Math.PI * (y1 - y0)) / 3) * (r0 * r0 + r0 * r1 + r1 * r1)
    out.push({ y: y1, v: out[i - 1].v + Math.max(0, dv) })
  }
  return out
}
export function heightForShare(table: { y: number; v: number }[], share: number) {
  const target = table[table.length - 1].v * Math.min(1, Math.max(0, share))
  for (let i = 1; i < table.length; i++) {
    if (table[i].v >= target) {
      const a = table[i - 1]
      const b = table[i]
      const k = b.v === a.v ? 0 : (target - a.v) / (b.v - a.v)
      return a.y + (b.y - a.y) * k
    }
  }
  return table[table.length - 1].y
}

export interface TapRig {
  lever: THREE.Group
  stream: THREE.Mesh
  streamLen: number
  steam?: THREE.InstancedMesh
}

export interface DispenserScene {
  root: THREE.Group
  parts: PartDef[]
  looks: LookSystem
  dispose(): void
  // water
  bottleWater: WaterLathe
  coldWater: WaterLathe
  hotWater: WaterLathe
  bottleTable: { y: number; v: number }[]
  bottleObjects: THREE.Object3D[]
  bubbles: THREE.InstancedMesh
  // cooling
  evapMaterial: THREE.MeshPhysicalMaterial
  condMaterial: THREE.MeshPhysicalMaterial
  compressorBody: THREE.Object3D
  // heating
  elementMaterial: THREE.MeshPhysicalMaterial
  fuseMaterial: THREE.MeshPhysicalMaterial
  floatArm: THREE.Group
  // taps
  coldTap: TapRig
  hotTap: TapRig
  lock: THREE.Group
  lampHot: THREE.MeshPhysicalMaterial
  lampCold: THREE.MeshPhysicalMaterial
}

/** Box from min/max corners, non-indexed so it can be merged with other geometry. */
const softBox = (x: R2, y: R2, z: R2, r: number, segs = 2) =>
  roundedBoxBetween([...x], [...y], [...z], r, segs).toNonIndexed()

/** merge needs the same attributes everywhere */
function keepBasic(geo: THREE.BufferGeometry) {
  for (const name of Object.keys(geo.attributes))
    if (!['position', 'normal', 'uv'].includes(name)) geo.deleteAttribute(name)
  geo.clearGroups()
  return geo
}
const merge = (geos: THREE.BufferGeometry[]) => {
  const prepared = geos.map((g) => keepBasic(g.index ? g.toNonIndexed() : g))
  const out = mergeGeometries(prepared)
  for (const g of geos) g.dispose()
  if (!out) throw new Error('water-dispenser: could not merge geometry')
  return out
}

const cut = (a: THREE.BufferGeometry, b: THREE.BufferGeometry) => {
  const A = new Brush(a)
  const B = new Brush(b)
  A.updateMatrixWorld()
  B.updateMatrixWorld()
  return new Evaluator().evaluate(A, B, SUBTRACTION).geometry
}

const lathe = (outline: THREE.Vector2[], seg = SEG.round) =>
  new THREE.LatheGeometry(smooth(outline), seg)
const v2 = (pts: readonly P2[]) => pts.map(([r, y]) => new THREE.Vector2(r, y))

/** A smooth tube through 3D points. */
const tube = (pts: THREE.Vector3[], r: number, perPoint = 2) => {
  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal')
  return new THREE.TubeGeometry(curve, pts.length * perPoint, r, SEG.tube, false)
}

// ---------------- geometry ----------------

function cabinetGeometry() {
  const { outerX: ox, outerZ: oz, yBottom: y0, yTop: y1, wall, round, bevel, holeR, feet } = CAB
  const body = bevelExtrude(
    roundedRectShape(-ox, ox, y0, y1, [round[0], round[0], round[1], round[1]]),
    oz * 2,
    bevel,
    4,
  )
  const ri: [number, number, number, number] = [
    round[0] - wall,
    round[0] - wall,
    round[1] - wall,
    round[1] - wall,
  ]
  const inner = bevelExtrude(
    roundedRectShape(-ox + wall, ox - wall, y0 + wall, y1 - wall, ri),
    (oz - wall) * 2,
    0,
  )
  const hole = new THREE.CylinderGeometry(holeR, holeR, wall * 4, SEG.round)
  hole.translate(0, y1, 0)
  const shell = cut(cut(body, inner), hole)
  body.dispose()
  inner.dispose()
  hole.dispose()
  const parts: THREE.BufferGeometry[] = [shell]
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      const f = new THREE.CylinderGeometry(feet.r, feet.r * 1.1, feet.h, SEG.small)
      f.translate(sx * feet.x, feet.h / 2, sz * feet.z)
      parts.push(f)
    }
  return merge(parts)
}

/** shoulder curve of the bottle: [r, y] from the neck out to the body wall */
function shoulder(
  r0: number,
  r1: number,
  y0: number,
  h: number,
  a0: number,
  a1: number,
  n: number,
) {
  const out: [number, number][] = []
  for (let i = 0; i <= n; i++) {
    const a = a0 + ((a1 - a0) * i) / n
    out.push([r0 + (r1 - r0) * Math.sin(a), y0 + h * (1 - Math.cos(a))])
  }
  return out
}

function bottleOuterPath(): [number, number][] {
  const b = BOTTLE_SHAPE
  const pts: [number, number][] = [
    [b.neckR, b.neckTipY],
    [b.neckR, b.neckTopY],
    ...shoulder(b.neckR, b.bodyR, b.neckTopY, b.shoulderH, 0.12, Math.PI / 2, b.steps).slice(1),
    [b.bodyR, b.bodyTopY],
  ]
  // the base is a flattened dome
  for (let i = 1; i <= b.steps; i++) {
    const a = ((Math.PI / 2) * 0.78 * i) / b.steps
    pts.push([b.bodyR * Math.cos(a), b.bodyTopY + b.baseH * Math.sin(a)])
  }
  return pts
}

function bottleWaterProfile(): [number, number][] {
  const path = bottleOuterPath()
  const inner = offsetPath(path, BOTTLE_SHAPE.wall * BOTTLE_SHAPE.waterGap).map(
    ([r, y]) => [Math.max(0, r), y] as [number, number],
  )
  return [[0, inner[0][1]], ...inner]
}

function seatGeometry() {
  const b = BOTTLE_SHAPE
  const s = SEAT
  const outline: [number, number][] = [
    [s.throatR - s.wall * 2, s.throatBottomY],
    [s.throatR - s.wall * 2, b.neckTopY - s.gap - 0.05],
  ]
  // cradle follows the shoulder, a little below it
  for (const [r, y] of shoulder(b.neckR, b.bodyR, b.neckTopY, b.shoulderH, 0.36, 1.32, 10))
    outline.push([r, y - s.gap])
  outline.push(
    [s.rimR, b.neckTopY + b.shoulderH - s.gap],
    [s.rimR, s.rimTopY],
    [s.skirtR, s.rimTopY],
    [s.skirtR, CAB.yTop - 0.04],
    [s.throatR + s.wall, CAB.yTop - 0.04],
    [s.throatR + s.wall, s.throatBottomY],
    [outline[0][0], s.throatBottomY],
  )
  return lathe(v2(filletPolyline(outline, 0.05, 3)))
}

function tankShell(outer: readonly P2[], fillet: number) {
  const path = filletPolyline(outer, fillet, 6)
  return lathe(shellOutline(path, TANK_WALL))
}

/** a vertical lathe filled to a profile, as used for the water in the tanks */
const waterProfile = (pts: readonly P2[], fillet: number) => filletPolyline(pts, fillet, 6) as P2[]

function helixPoints(
  cx: number,
  cz: number,
  r: number,
  y0: number,
  y1: number,
  turns: number,
  start: number,
  perTurn: number,
) {
  const n = Math.round(turns * perTurn)
  const pts: THREE.Vector3[] = []
  for (let i = 0; i <= n; i++) {
    const k = i / n
    const a = start + k * turns * Math.PI * 2
    pts.push(new THREE.Vector3(cx + r * Math.cos(a), y0 + (y1 - y0) * k, cz + r * Math.sin(a)))
  }
  return pts
}

function evaporatorGeometry() {
  const e = EVAP
  const helix = tube(
    helixPoints(
      COLD_SHAPE.axisX,
      COLD_SHAPE.axisZ,
      e.r,
      e.y0,
      e.y1,
      e.turns,
      e.startAngle,
      e.perTurn,
    ),
    e.tubeR,
    2,
  )
  const end = helixPoints(
    COLD_SHAPE.axisX,
    COLD_SHAPE.axisZ,
    e.r,
    e.y0,
    e.y1,
    e.turns,
    e.startAngle,
    e.perTurn,
  )
  const last = end[end.length - 1]
  const suction = bentPipe(
    [[last.x, last.y, last.z], ...e.suction.map((p) => [...p] as [number, number, number])],
    e.pipeR,
    e.bend,
    SEG.tube,
  )
  return merge([helix, suction])
}

function condenserGeometry() {
  const c = COND
  const pts: [number, number, number][] = []
  for (let i = 0; i < c.rows; i++) {
    const y = c.yTop - c.pitch * i
    const a = i % 2 === 0 ? -c.z : c.z
    pts.push([c.x, y, a], [c.x, y, -a])
  }
  const rows = bentPipe(pts, c.tubeR, c.bend, SEG.tube)
  const discharge = bentPipe(
    c.discharge.map((p) => [...p] as [number, number, number]),
    c.pipeR,
    0.15,
    SEG.tube,
  )
  return merge([rows, discharge])
}

function capillaryGeometry() {
  const k = CAP
  const line = (pts: readonly P3[]) =>
    bentPipe(
      pts.map((p) => [...p] as [number, number, number]),
      k.lineR,
      0.12,
      SEG.tube,
    )
  const c = k.coil
  const n = c.turns * c.perTurn
  const pts: THREE.Vector3[] = []
  for (let i = 0; i <= n; i++) {
    const t = i / n
    const r = c.r * Math.sqrt(Math.sin(Math.PI * t))
    const a = t * c.turns * Math.PI * 2
    pts.push(
      new THREE.Vector3(c.x + r * Math.cos(a), c.y0 + (c.y1 - c.y0) * t, c.z + r * Math.sin(a)),
    )
  }
  return merge([line(k.pre), tube(pts, c.tubeR, 2), line(k.post)])
}

function compressorBodyGeometry() {
  const c = COMP
  const outline = filletPolyline(
    [
      [0.001, c.y0],
      [c.r, c.y0],
      [c.r, c.y1 - c.fillet],
      [0.001, c.y1 + 0.02],
    ],
    c.fillet,
    8,
  )
  const shell = lathe(v2(outline))
  const box = softBox([c.box.x[0] - COMP.x, c.box.x[1] - COMP.x], c.box.y, c.box.z, 0.03)
  return merge([shell, box])
}

function elementGeometry() {
  const e = ELEMENT
  const ax = HOT_SHAPE.axisX
  const az = HOT_SHAPE.axisZ
  const helix = helixPoints(ax, az, e.r, e.y0, e.y1, e.turns, 0, e.perTurn)
  const first = helix[0]
  const last = helix[helix.length - 1]
  const pts = [
    new THREE.Vector3(first.x, e.leadY, first.z),
    ...helix,
    new THREE.Vector3(last.x, e.leadY, last.z),
  ]
  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal')
  return new THREE.TubeGeometry(curve, pts.length * 2, e.tubeR, SEG.tube, false)
}

function pipesGeometry() {
  const p = PIPES
  const dip = new THREE.CylinderGeometry(p.dip.r, p.dip.r, p.dip.y1 - p.dip.y0, SEG.small)
  dip.translate(p.dip.x, (p.dip.y0 + p.dip.y1) / 2, p.dip.z)
  const line = (pts: readonly P3[]) =>
    bentPipe(
      pts.map((q) => [...q] as [number, number, number]),
      p.r,
      p.bend,
      SEG.tube,
    )
  return merge([dip, line(p.hot), line(p.cold)])
}

function chassisGeometry() {
  const c = CHASSIS
  return merge([
    softBox(c.plate.x, c.plate.y, [-c.plate.halfZ, c.plate.halfZ], c.round),
    softBox(c.hotShelf.x, c.hotShelf.y, c.hotShelf.z, c.round),
    softBox(c.coldArm.x, c.coldArm.y, c.coldArm.z, c.round),
    softBox(
      [COMP.basePlate.x[0], COMP.basePlate.x[1]],
      COMP.basePlate.y,
      COMP.basePlate.z,
      c.round,
    ),
  ])
}

function trayGeometry() {
  const t = TRAY
  const outer = roundedBoxBetween([...t.x], [...t.y], [-t.halfZ, t.halfZ], t.round, 3)
  const inner = roundedBoxBetween(
    [t.x[0] + t.wall, t.x[1] - t.wall],
    [t.y[0] + t.wall, t.y[1] + 0.2],
    [-t.halfZ + t.wall, t.halfZ - t.wall],
    t.round / 2,
    3,
  )
  const basin = cut(outer, inner)
  outer.dispose()
  inner.dispose()
  const gx0 = t.x[0] + t.wall
  const gx1 = t.x[1] - t.wall
  const gz = t.halfZ - t.wall
  const shape = roundedRectShape(gx0, gx1, -gz, gz, t.round)
  const s = t.slots
  const cx = (gx0 + gx1) / 2
  for (let i = 0; i < s.cols; i++)
    for (let j = 0; j < s.rows; j++) {
      const x = cx + (i - (s.cols - 1) / 2) * s.stepX
      const z = (j - (s.rows - 1) / 2) * s.stepZ
      shape.holes.push(
        roundedRectShape(x - s.w / 2, x + s.w / 2, z - s.len / 2, z + s.len / 2, s.w / 2),
      )
    }
  const grille = new THREE.ExtrudeGeometry(shape, {
    depth: t.grille.thick,
    bevelEnabled: false,
    curveSegments: SEG.small,
  })
    .rotateX(-Math.PI / 2)
    .translate(0, t.grille.y, 0)
  return merge([basin, grille])
}

// ---------------- the scene ----------------

export function buildDispenser(looks: LookSystem): DispenserScene {
  const geometries: THREE.BufferGeometry[] = []
  const g = <G extends THREE.BufferGeometry>(geo: G): G => (geometries.push(geo), geo)
  const parts: PartDef[] = []
  const waters: WaterLathe[] = []
  const instanced: THREE.InstancedMesh[] = []

  const mesh = (id: string, geo: THREE.BufferGeometry, role?: MaterialRole, tint?: number) => {
    const meta = partMeta(id)
    return looks.mesh(geo, role ?? meta.material, meta.group, tint ?? PART_TINT[id])
  }
  const def = (id: string, object: THREE.Object3D) => {
    const meta = partMeta(id)
    object.userData.partId = id
    parts.push({
      id,
      object,
      labelKey: meta.labelKey,
      group: meta.group,
      material: meta.material,
      flowId: meta.flowId,
      clip: meta.clip,
    })
    return object
  }
  /** a water volume: a mesh with its own material that the theme still repaints */
  const water = (id: string, profile: readonly P2[], tint: number) => {
    const meta = partMeta(id)
    const w = new WaterLathe(looks.material(meta.material, meta.group, tint), profile, SEG.round)
    waters.push(w)
    return w
  }
  const root = new THREE.Group()

  // ---------- cabinet ----------
  root.add(def('cabinet', mesh('cabinet', g(cabinetGeometry()))))
  root.add(def('chassis', mesh('chassis', g(chassisGeometry()))))

  // ---------- bottle, seat, bubbles ----------
  root.add(def('bottle-seat', mesh('bottle-seat', g(seatGeometry()))))
  const bottle = mesh(
    'bottle',
    g(lathe(shellOutline(bottleOuterPath(), BOTTLE_SHAPE.wall))),
    undefined,
    PAINT.bottle,
  )
  root.add(def('bottle', bottle))
  const bottleProfile = bottleWaterProfile()
  const bottleWater = water('bottle-water', bottleProfile, WATER_TINT.bottle)
  const bottleTable = volumeTable(bottleProfile)
  root.add(def('bottle-water', bottleWater.mesh))

  const bubbleGeo = g(new THREE.SphereGeometry(BUBBLES.r, SEG.small, SEG.small - 3))
  const bubbleMat = looks.material(
    partMeta('air-bubbles').material,
    partMeta('air-bubbles').group,
    0xffffff,
  )
  const bubbles = new THREE.InstancedMesh(bubbleGeo, bubbleMat, BUBBLES.count)
  bubbles.frustumCulled = false
  looks.adopt(bubbles)
  instanced.push(bubbles)
  root.add(def('air-bubbles', bubbles))

  // ---------- cold side ----------
  const coldAt = (o: THREE.Object3D) => o.position.set(COLD_SHAPE.axisX, 0, COLD_SHAPE.axisZ)
  const coldTank = mesh('cold-tank', g(tankShell(COLD_SHAPE.outer, COLD_SHAPE.fillet)))
  coldAt(coldTank)
  root.add(def('cold-tank', coldTank))
  const coldWater = water(
    'cold-water',
    waterProfile(COLD_SHAPE.water, COLD_SHAPE.waterFillet),
    WATER_TINT.coldLo,
  )
  coldAt(coldWater.mesh)
  root.add(def('cold-water', coldWater.mesh))

  const evap = mesh('evaporator', g(evaporatorGeometry()), undefined, WATER_TINT.copper)
  root.add(def('evaporator', evap))
  const cond = mesh('condenser', g(condenserGeometry()), undefined, WATER_TINT.copper)
  root.add(def('condenser', cond))
  root.add(
    def(
      'capillary-tube',
      mesh('capillary-tube', g(capillaryGeometry()), undefined, WATER_TINT.copper),
    ),
  )

  const compressor = mesh('compressor', g(compressorBodyGeometry()))
  compressor.position.set(COMP.x, 0, COMP.z)
  root.add(def('compressor', compressor))

  // ---------- hot side ----------
  const hotAt = (o: THREE.Object3D) => o.position.set(HOT_SHAPE.axisX, 0, HOT_SHAPE.axisZ)
  const hotTank = mesh('hot-tank', g(tankShell(HOT_SHAPE.outer, HOT_SHAPE.fillet)))
  hotAt(hotTank)
  root.add(def('hot-tank', hotTank))
  const hotWater = water(
    'hot-water',
    waterProfile(HOT_SHAPE.water, HOT_SHAPE.waterFillet),
    WATER_TINT.hotLo,
  )
  hotAt(hotWater.mesh)
  root.add(def('hot-water', hotWater.mesh))

  const element = mesh('heating-element', g(elementGeometry()))
  root.add(def('heating-element', element))

  const thermo = new THREE.Group()
  const thermoLen = THERMO.x[1] - THERMO.x[0]
  const can = mesh('thermostat', g(cylX(THERMO.r, thermoLen, SEG.small * 2)))
  can.position.set((THERMO.x[0] + THERMO.x[1]) / 2, THERMO.y, THERMO.z)
  const cap = mesh('thermostat', g(cylX(THERMO.r * 0.45, thermoLen * 0.3, SEG.small)), 'brass')
  cap.position.set(THERMO.x[1] + thermoLen * 0.12, THERMO.y, THERMO.z)
  thermo.add(can, cap)
  root.add(def('thermostat', thermo))

  const fuseLen = FUSE.x[1] - FUSE.x[0]
  const fuse = mesh(
    'thermal-fuse',
    g(cylX(FUSE.r, fuseLen, SEG.small * 2)),
    undefined,
    FUSE.okColor,
  )
  fuse.position.set((FUSE.x[0] + FUSE.x[1]) / 2, FUSE.y, FUSE.z)
  root.add(def('thermal-fuse', fuse))

  const floatArm = new THREE.Group()
  floatArm.position.set(...FLOAT.pivot)
  const arm = mesh('float-switch', g(cylX(FLOAT.armR, FLOAT.arm, SEG.small)))
  arm.position.x = FLOAT.arm / 2
  const ball = mesh(
    'float-switch',
    g(new THREE.SphereGeometry(FLOAT.ballR, SEG.small * 2, SEG.small)),
    'chrome',
  )
  ball.position.x = FLOAT.arm
  floatArm.add(arm, ball)
  root.add(def('float-switch', floatArm))

  root.add(def('water-pipes', mesh('water-pipes', g(pipesGeometry()))))

  // ---------- taps ----------
  const tap = (
    id: 'cold-tap' | 'hot-tap',
    where: { y: number; z: number },
    color: number,
  ): TapRig => {
    const grp = new THREE.Group()
    grp.position.set(0, where.y, where.z)
    const b = TAP.body
    const bossGeo = cylX(TAP.bossR, TAP.bossLen, SEG.round)
    bossGeo.translate(TAP.frontX + TAP.bossLen / 2, 0, 0)
    const nozzle = new THREE.CylinderGeometry(
      TAP.nozzle.r,
      TAP.nozzle.r * 0.8,
      TAP.nozzle.len,
      SEG.small,
    )
    nozzle.translate(TAP.nozzle.x, -b.halfY - TAP.nozzle.len / 2 + 0.03, 0)
    grp.add(
      mesh(
        id,
        g(
          merge([softBox(b.x, [-b.halfY, b.halfY], [-b.halfZ, b.halfZ], b.round), bossGeo, nozzle]),
        ),
      ),
    )
    const lever = new THREE.Group()
    lever.position.set(TAP.lever.x[0], TAP.lever.y, 0)
    const bar = mesh(
      id,
      g(
        softBox(
          [0, TAP.lever.x[1] - TAP.lever.x[0]],
          [-TAP.lever.halfY, TAP.lever.halfY],
          [-TAP.lever.halfZ, TAP.lever.halfZ],
          0.03,
        ),
      ),
      'paint',
      color,
    )
    lever.add(bar)
    grp.add(lever)
    // the stream hangs from the tip of the nozzle to the grille
    const tipY = where.y - b.halfY - TAP.nozzle.len + 0.03
    const streamLen = tipY - TAP.stream.trayTopY
    const streamGeo = g(new THREE.CylinderGeometry(TAP.stream.r, TAP.stream.r, 1, SEG.small))
    streamGeo.translate(0, -0.5, 0)
    const stream = mesh(id, streamGeo, 'glass', 0xcfefff)
    stream.position.set(TAP.nozzle.x, tipY - where.y, 0)
    stream.scale.y = streamLen
    stream.visible = false
    grp.add(stream)
    const rig: TapRig = { lever, stream, streamLen }
    if (id === 'hot-tap') {
      const steamGeo = g(new THREE.SphereGeometry(TAP.steam.r, SEG.small, SEG.small - 4))
      const steamMat = looks.material('glass', partMeta(id).group, 0xffffff)
      const steam = new THREE.InstancedMesh(steamGeo, steamMat, TAP.steam.count)
      steam.frustumCulled = false
      steam.visible = false
      looks.adopt(steam)
      instanced.push(steam)
      grp.add(steam)
      rig.steam = steam
    }
    root.add(def(id, grp))
    return rig
  }
  const coldTap = tap('cold-tap', TAP.cold, TAP.coldColor)
  const hotTap = tap('hot-tap', TAP.hot, TAP.hotColor)

  // the child lock: a pin through the tip of the hot lever
  const lock = new THREE.Group()
  lock.position.set(LOCK.x, TAP.hot.y + LOCK.y, TAP.hot.z)
  const pin = new THREE.CylinderGeometry(LOCK.r, LOCK.r, LOCK.len, SEG.small)
  const knob = new THREE.SphereGeometry(LOCK.knobR, SEG.small * 2, SEG.small)
  knob.translate(0, LOCK.len / 2, 0)
  lock.add(mesh('child-lock', g(merge([pin, knob])), undefined, LOCK.color))
  root.add(def('child-lock', lock))

  // ---------- indicator lights ----------
  const lamps = new THREE.Group()
  const lampGeo = g(new THREE.SphereGeometry(LAMP.r, SEG.small * 2, SEG.small))
  const lampHot = mesh('indicator-lights', lampGeo, undefined, LAMP.offColor)
  lampHot.position.set(LAMP.x, LAMP.y, LAMP.hotZ)
  const lampCold = mesh('indicator-lights', lampGeo, undefined, LAMP.offColor)
  lampCold.position.set(LAMP.x, LAMP.y, LAMP.coldZ)
  lamps.add(lampHot, lampCold)
  root.add(def('indicator-lights', lamps))

  // ---------- drip tray ----------
  root.add(def('drip-tray', mesh('drip-tray', g(trayGeometry()))))

  return {
    root,
    parts,
    looks,
    dispose() {
      for (const geo of geometries) geo.dispose()
      for (const w of waters) w.dispose()
      for (const im of instanced) im.dispose()
    },
    bottleWater,
    coldWater,
    hotWater,
    bottleTable,
    bottleObjects: [bottle, bottleWater.mesh, bubbles],
    bubbles,
    evapMaterial: evap.material as THREE.MeshPhysicalMaterial,
    condMaterial: cond.material as THREE.MeshPhysicalMaterial,
    compressorBody: compressor,
    elementMaterial: element.material as THREE.MeshPhysicalMaterial,
    fuseMaterial: fuse.material as THREE.MeshPhysicalMaterial,
    floatArm,
    coldTap,
    hotTap,
    lock,
    lampHot: lampHot.material as THREE.MeshPhysicalMaterial,
    lampCold: lampCold.material as THREE.MeshPhysicalMaterial,
  }
}
