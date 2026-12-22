// Builds the washing machine scene graph. All numbers come from spec.ts.
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { Brush, Evaluator, SUBTRACTION } from 'three-bvh-csg'
import {
  bentPipe,
  bevelExtrude,
  cylX,
  filletPolyline,
  latheX,
  roundedBox,
  roundedBoxBetween,
  splineHose,
} from '@/kit'
import type { LookSystem, MaterialRole } from '@/stage/looks'
import type { PartDef } from '../../types'
import { GLASS_TINT, partMeta, PART_TINT } from './parts'
import {
  AXIS,
  BEARING_HOUSING,
  CLOTH,
  DAMPER,
  DIAL,
  DOOR,
  DRAWER,
  DRIVE,
  DRUM,
  HEATER,
  HOSE,
  HOUSE,
  LIFTER,
  MOTOR,
  PUMP,
  PULLEY,
  SEAL,
  SEG,
  SHAFT,
  SPRING,
  SWITCH,
  TUB,
  UNIT_MM,
  VALVE,
  WATER,
} from './spec'

/** the pump's front opening radius equals the outlet hose radius */
const HOSE_OUT_R = PUMP.outlet.r

type R2 = readonly [number, number]
type P2 = [number, number]

export interface LoopPoint {
  y: number
  z: number
  /** outward normal */
  ny: number
  nz: number
  /** distance travelled along the loop up to this point */
  at: number
}

export interface WasherScene {
  root: THREE.Group
  parts: PartDef[]
  geometries: THREE.BufferGeometry[]
  instanced: THREE.InstancedMesh[]
  looks: LookSystem
  /** everything that hangs on the springs moves with this group */
  swing: THREE.Group
  drum: THREE.Group
  lifters: THREE.Group
  shaft: THREE.Group
  drumPulley: THREE.Group
  motorPulley: THREE.Group
  dial: THREE.Group
  impeller: THREE.Group
  springs: THREE.Group[]
  rods: THREE.Mesh[]
  sump: THREE.Mesh
  clothes: THREE.InstancedMesh
  clothMaterial: THREE.MeshPhysicalMaterial
  clothColors: THREE.Color[]
  ribs: THREE.InstancedMesh
  beltLoop: LoopPoint[]
  beltLength: number
  /** the water lining: rebuilt when the level changes; `level` is what is built now (units from the axis) */
  water: THREE.Mesh
  waterBuilt: { level: number }
  rebuildWater(levelRel: number): void
  valveCoil: THREE.MeshPhysicalMaterial
  heaterMaterial: THREE.MeshPhysicalMaterial
}

/** Box from min/max corners, non-indexed so boxes can be merged with other geometry. */
const box = (x: R2, y: R2, z: R2) => {
  const geo = new THREE.BoxGeometry(x[1] - x[0], y[1] - y[0], z[1] - z[0])
  geo.translate((x[0] + x[1]) / 2, (y[0] + y[1]) / 2, (z[0] + z[1]) / 2)
  return geo.toNonIndexed()
}

/** merge needs the same attributes everywhere */
function keepBasic(geo: THREE.BufferGeometry) {
  const out = geo.index ? geo.toNonIndexed() : geo
  for (const name of Object.keys(out.attributes))
    if (!['position', 'normal', 'uv'].includes(name)) out.deleteAttribute(name)
  out.clearGroups()
  return out
}
const merge = (geos: THREE.BufferGeometry[]) => {
  const list = geos.map(keepBasic)
  const out = mergeGeometries(list)
  for (const g of geos) g.dispose()
  for (const g of list) g.dispose()
  if (!out) throw new Error('washing-machine: could not merge geometry')
  return out
}
const softBox = (x: R2, y: R2, z: R2, r: number) =>
  roundedBoxBetween([...x], [...y], [...z], r, 2).toNonIndexed()

const cut = (a: THREE.BufferGeometry, b: THREE.BufferGeometry) => {
  const A = new Brush(a)
  const B = new Brush(b)
  A.updateMatrixWorld()
  B.updateMatrixWorld()
  return new Evaluator().evaluate(A, B, SUBTRACTION).geometry
}

/** Lathe of a closed [radius, x] outline about the X axis, with soft corners. */
const loopLathe = (pts: P2[], fillet: number) => latheX(filletPolyline(pts, fillet, 4), SEG.round)

/** A thin shell [radius, x] outline from a centre line: out along it at r + half, back at r − half. */
const shellLoop = (line: P2[], half: number): P2[] => [
  ...line.map(([r, x]) => [r + half, x] as P2),
  ...line
    .slice()
    .reverse()
    .map(([r, x]) => [Math.max(0.001, r - half), x] as P2),
]

// ---------- the cabinet ----------

function cabinetGeometry() {
  const [x0, x1] = HOUSE.x
  const [y0, y1] = HOUSE.y
  const hz = HOUSE.halfZ
  const body = roundedBoxBetween([x0, x1], [y0, y1], [-hz, hz], HOUSE.round, 4)
  // hollow: open at the back (the cavity runs past the rear face), a front panel stays
  const cavity = roundedBoxBetween(
    [x0 - HOUSE.wall * 3, x1 - HOUSE.front],
    [HOUSE.floor, HOUSE.topInner],
    [-(hz - HOUSE.wall), hz - HOUSE.wall],
    HOUSE.round * 0.6,
    3,
  )
  const hole = cylX(HOUSE.holeR, HOUSE.front * 6, SEG.round).translate(x1 - HOUSE.front, AXIS.y, 0)
  const slot = box([x1 - HOUSE.front * 2, x1 + HOUSE.front], [...HOUSE.slot.y], [...HOUSE.slot.z])
  const a = cut(body, cavity)
  const b = cut(a, hole)
  const c = cut(b, slot)
  for (const g of [body, cavity, hole, slot, a, b]) g.dispose()
  return c
}

// ---------- the tubs and the drum ----------

/** Outer tub: a closed shell about the X axis, open at the front, with a hub hole at the back. */
function tubGeometry() {
  const { x, rOut: R, wall: t, hubR, lipR, fillet } = TUB
  const mid = (hubR + R) / 2
  const pts: P2[] = [
    [mid, x[0]],
    [R, x[0]],
    [R, x[1]],
    [lipR, x[1]],
    [lipR, x[1] - t],
    [R - t, x[1] - t],
    [R - t, x[0] + t],
    [hubR, x[0] + t],
    [hubR, x[0]],
    [mid, x[0]],
  ]
  return loopLathe(pts, fillet)
}

/** One curved patch of the drum wall: a plate with a column of holes in each row, wrapped onto the drum radius. */
function drumPatchGeometry() {
  const { rIn, thick, x, patches, rows, rowPitch, rowCenterX, holeR } = DRUM
  const w = (2 * Math.PI * rIn) / patches
  const shape = new THREE.Shape()
  shape.moveTo(-w / 2, x[0])
  shape.lineTo(w / 2, x[0])
  shape.lineTo(w / 2, x[1])
  shape.lineTo(-w / 2, x[1])
  shape.closePath()
  for (let r = 0; r < rows; r++) {
    const v = rowCenterX + (r - (rows - 1) / 2) * rowPitch
    const u = (r % 2 === 0 ? -1 : 1) * (w / 4)
    const h = new THREE.Path()
    h.absarc(u, v, holeR, 0, Math.PI * 2, true)
    shape.holes.push(h)
  }
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thick,
    bevelEnabled: false,
    curveSegments: SEG.patch,
  })
  const pos = geo.getAttribute('position')
  for (let i = 0; i < pos.count; i++) {
    const u = pos.getX(i)
    const v = pos.getY(i)
    const d = pos.getZ(i)
    const a = u / rIn
    const r = rIn + d
    pos.setXYZ(i, v, -r * Math.cos(a), r * Math.sin(a))
  }
  geo.computeVertexNormals()
  return geo
}

function drumPlateGeometry() {
  const { rIn, plateX, hubR, hubX, boreR, thick } = DRUM
  const r = rIn + thick
  const pts: P2[] = [
    [(boreR + hubR) / 2, hubX[0]],
    [hubR, hubX[0]],
    [hubR, plateX[0]],
    [r, plateX[0]],
    [r, plateX[1]],
    [hubR, plateX[1]],
    [hubR, hubX[1]],
    [boreR, hubX[1]],
    [boreR, hubX[0]],
    [(boreR + hubR) / 2, hubX[0]],
  ]
  return loopLathe(pts, thick * 2)
}

function drumLipGeometry() {
  const { x, rIn, thick, lipX, lipR } = DRUM
  const line: P2[] = [
    [rIn + thick / 2, x[1] - thick],
    [(rIn + lipR) / 2 + thick, (x[1] + lipX) / 2],
    [lipR, lipX],
  ]
  return latheX(filletPolyline(shellLoop(line, thick / 2), thick, 3), SEG.round)
}

function lifterGeometry() {
  const { len, baseHalf, topHalf, height, round } = LIFTER
  const poly: P2[] = [
    [0, 0],
    [baseHalf, 0],
    [topHalf, height],
    [-topHalf, height],
    [-baseHalf, 0],
    [0, 0],
  ]
  const pts = filletPolyline(poly, round * 2, 4)
  const shape = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)))
  const geo = bevelExtrude(shape, len, round, 2)
  // shape x → across the wall, shape y → towards the axis, extrusion → along X
  geo.rotateY(Math.PI / 2)
  geo.translate(LIFTER.x, -DRUM.rIn - round / 2, 0)
  return geo
}

// ---------- the drive ----------

/** Pulley: a disc with lightening holes between two flanges. */
function drumPulleyGeometry() {
  const R = PULLEY.drumMm / UNIT_MM
  const { disc, x, flange, flangeThick } = DRIVE
  const shape = new THREE.Shape()
  shape.absarc(0, 0, R - 0.05, 0, Math.PI * 2, false)
  const bore = new THREE.Path()
  bore.absarc(0, 0, SHAFT.r, 0, Math.PI * 2, true)
  shape.holes.push(bore)
  for (let i = 0; i < disc.holes; i++) {
    const a = (i / disc.holes) * Math.PI * 2
    const h = new THREE.Path()
    h.absarc(disc.holeAt * Math.cos(a), disc.holeAt * Math.sin(a), disc.holeR, 0, Math.PI * 2, true)
    shape.holes.push(h)
  }
  const plate = new THREE.ExtrudeGeometry(shape, {
    depth: disc.x[1] - disc.x[0],
    bevelEnabled: false,
    curveSegments: SEG.small,
  })
  plate.rotateY(Math.PI / 2)
  plate.translate(disc.x[0], 0, 0)
  const rim = latheX(
    [
      [R - 0.1, x[0]],
      [R + flange, x[0]],
      [R + flange, x[0] + flangeThick],
      [R, x[0] + flangeThick],
      [R, x[1] - flangeThick],
      [R + flange, x[1] - flangeThick],
      [R + flange, x[1]],
      [R - 0.1, x[1]],
      [R - 0.1, x[0]],
    ],
    SEG.round,
  )
  const hub = latheX(
    [
      [SHAFT.r, x[0]],
      [disc.hubR, x[0]],
      [disc.hubR, x[1]],
      [SHAFT.r, x[1]],
      [SHAFT.r, x[0]],
    ],
    SEG.small * 2,
  )
  return merge([plate, rim, hub])
}

function motorPulleyGeometry() {
  const r = PULLEY.motorMm / UNIT_MM
  const { x, flange, flangeThick, weight } = DRIVE
  const rim = latheX(
    [
      [MOTOR.shaftR, x[0]],
      [r + flange, x[0]],
      [r + flange, x[0] + flangeThick],
      [r, x[0] + flangeThick],
      [r, x[1] - flangeThick],
      [r + flange, x[1] - flangeThick],
      [r + flange, x[1]],
      [MOTOR.shaftR, x[1]],
      [MOTOR.shaftR, x[0]],
    ],
    SEG.small * 2,
  )
  const mark = new THREE.SphereGeometry(weight.r, SEG.small, SEG.small)
  mark.translate(x[0] - weight.r * 0.4, weight.at, 0)
  return merge([rim, mark])
}

/** Belt outline round two circles in the (sx, sy) plane, sampled with normals and tangents. */
function hullPoints(c1: P2, r1: number, c2: P2, r2: number, arcSteps: number, lineSteps: number) {
  const d = Math.hypot(c2[0] - c1[0], c2[1] - c1[1])
  const phi = Math.atan2(c2[1] - c1[1], c2[0] - c1[0])
  const beta = Math.acos((r1 - r2) / d)
  const out: { x: number; y: number; nx: number; ny: number }[] = []
  const arc = (c: P2, r: number, a0: number, a1: number) => {
    for (let k = 0; k <= arcSteps; k++) {
      const a = a0 + ((a1 - a0) * k) / arcSteps
      out.push({
        x: c[0] + r * Math.cos(a),
        y: c[1] + r * Math.sin(a),
        nx: Math.cos(a),
        ny: Math.sin(a),
      })
    }
  }
  const line = (c1p: P2, r1p: number, c2p: P2, r2p: number, a: number) => {
    for (let k = 1; k < lineSteps; k++) {
      const u = k / lineSteps
      out.push({
        x: (c1p[0] + r1p * Math.cos(a)) * (1 - u) + (c2p[0] + r2p * Math.cos(a)) * u,
        y: (c1p[1] + r1p * Math.sin(a)) * (1 - u) + (c2p[1] + r2p * Math.sin(a)) * u,
        nx: Math.cos(a),
        ny: Math.sin(a),
      })
    }
  }
  arc(c2, r2, phi + beta, phi - beta)
  line(c2, r2, c1, r1, phi - beta)
  arc(c1, r1, phi - beta, phi + beta - 2 * Math.PI)
  line(c1, r1, c2, r2, phi + beta)
  return out
}

// ---------- springs, hoses, helpers ----------

function springGeometry() {
  const { len, r, wire, turns, segs } = SPRING
  const n = turns * segs
  const pts: THREE.Vector3[] = []
  for (let i = 0; i <= n; i++) {
    const k = i / n
    const a = k * turns * Math.PI * 2
    pts.push(new THREE.Vector3(r * Math.cos(a), -len * k, r * Math.sin(a)))
  }
  const curve = new THREE.CatmullRomCurve3(pts)
  return new THREE.TubeGeometry(curve, n * 2, wire, SEG.tube, false)
}

function heaterGeometry() {
  const { y, legZ, x, tubeR, bendSegs } = HEATER
  const path = new THREE.CurvePath<THREE.Vector3>()
  const v = (px: number, pz: number) => new THREE.Vector3(px, y, pz)
  path.add(new THREE.LineCurve3(v(x[0], -legZ), v(x[1], -legZ)))
  let last = v(x[1], -legZ)
  for (let i = 1; i <= bendSegs; i++) {
    const a = -Math.PI / 2 + (i / bendSegs) * Math.PI
    const p = v(x[1] + legZ * Math.cos(a), legZ * Math.sin(a))
    path.add(new THREE.LineCurve3(last, p))
    last = p
  }
  path.add(new THREE.LineCurve3(last, v(x[0], legZ)))
  return new THREE.TubeGeometry(path, 160, tubeR, SEG.tube, false)
}

function waterSegment(levelRel: number) {
  const R = DRUM.rIn - WATER.inset
  const [x0, x1] = WATER.x
  const cosu = THREE.MathUtils.clamp(-levelRel / R, -1, 1)
  const u0 = Math.acos(cosu)
  const shape = new THREE.Shape()
  for (let i = 0; i <= WATER.segs; i++) {
    const u = -u0 + (2 * u0 * i) / WATER.segs
    const sx = R * Math.sin(u)
    const sy = -R * Math.cos(u)
    if (i === 0) shape.moveTo(sx, sy)
    else shape.lineTo(sx, sy)
  }
  shape.closePath()
  const geo = new THREE.ExtrudeGeometry(shape, { depth: x1 - x0, bevelEnabled: false })
  geo.rotateY(Math.PI / 2)
  geo.translate(x0, 0, 0)
  return geo
}

export function buildWasher(looks: LookSystem): WasherScene {
  const geometries: THREE.BufferGeometry[] = []
  const instanced: THREE.InstancedMesh[] = []
  const g = <G extends THREE.BufferGeometry>(geo: G): G => (geometries.push(geo), geo)
  const parts: PartDef[] = []

  const mesh = (id: string, geo: THREE.BufferGeometry, role?: MaterialRole, tint?: number) => {
    const meta = partMeta(id)
    return looks.mesh(geo, role ?? meta.material, meta.group, tint ?? PART_TINT[id])
  }
  /** more meshes of one part share its material */
  const sharing = (geo: THREE.BufferGeometry, like: THREE.Mesh | THREE.Material) => {
    const m = new THREE.Mesh(
      geo,
      (like as THREE.Mesh).isMesh ? (like as THREE.Mesh).material : (like as THREE.Material),
    )
    looks.adopt(m)
    return m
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
  const atAxis = () => {
    const grp = new THREE.Group()
    grp.position.y = AXIS.y
    return grp
  }

  const root = new THREE.Group()
  const swing = new THREE.Group()
  root.add(swing)

  // ---------- cabinet, door, seal ----------
  root.add(def('cabinet', mesh('cabinet', g(cabinetGeometry()))))

  const door = atAxis()
  const ringPts: P2[] = [
    [(DOOR.rIn + DOOR.rOut) / 2, DOOR.x[0]],
    [DOOR.rOut, DOOR.x[0]],
    [DOOR.rOut, DOOR.x[1]],
    [DOOR.rIn, DOOR.x[1]],
    [DOOR.rIn, DOOR.x[0]],
    [(DOOR.rIn + DOOR.rOut) / 2, DOOR.x[0]],
  ]
  door.add(mesh('door', g(loopLathe(ringPts, DOOR.fillet))))
  {
    const outer: P2[] = []
    const inner: P2[] = []
    for (let i = 0; i <= DOOR.glassSteps; i++) {
      const t = (i / DOOR.glassSteps) * (Math.PI / 2)
      const x = DOOR.glassRimX - (DOOR.glassRimX - DOOR.glassApexX) * Math.sin(t)
      outer.push([Math.max(0.001, DOOR.glassR * Math.cos(t)), x])
      inner.push([
        Math.max(0.001, (DOOR.glassR - DOOR.glassThick) * Math.cos(t)),
        x + DOOR.glassThick,
      ])
    }
    door.add(
      mesh('door', g(latheX([...outer, ...inner.reverse()], SEG.round)), 'glass', GLASS_TINT),
    )
  }
  root.add(def('door', door))

  const seal = atAxis()
  {
    const center = filletPolyline(SEAL.line, SEAL.fillet, 6)
    seal.add(mesh('door-seal', g(latheX(shellLoop(center, SEAL.half), SEG.round))))
  }
  root.add(def('door-seal', seal))

  // ---------- outer tub ----------
  const tub = atAxis()
  tub.add(mesh('outer-tub', g(tubGeometry())))
  swing.add(def('outer-tub', tub))

  // ---------- drum, lifters, shaft ----------
  const drum = atAxis()
  {
    const patchGeo = g(drumPatchGeometry())
    const wallMat = looks.material(partMeta('drum').material, partMeta('drum').group)
    const patches = new THREE.InstancedMesh(patchGeo, wallMat, DRUM.patches)
    const d = new THREE.Object3D()
    for (let i = 0; i < DRUM.patches; i++) {
      d.rotation.set((i / DRUM.patches) * Math.PI * 2, 0, 0)
      d.updateMatrix()
      patches.setMatrixAt(i, d.matrix)
    }
    looks.adopt(patches)
    instanced.push(patches)
    drum.add(patches)
    drum.add(sharing(g(drumPlateGeometry()), wallMat), sharing(g(drumLipGeometry()), wallMat))
  }
  swing.add(def('drum', drum))

  const lifters = atAxis()
  {
    const geo = g(lifterGeometry())
    const first = mesh('lifters', geo)
    first.rotation.x = 0
    lifters.add(first)
    for (let k = 1; k < LIFTER.count; k++) {
      const m = sharing(geo, first)
      m.rotation.x = (k / LIFTER.count) * Math.PI * 2
      lifters.add(m)
    }
  }
  swing.add(def('lifters', lifters))

  const shaft = atAxis()
  {
    const len = SHAFT.x[1] - SHAFT.x[0]
    const rod = mesh('drum-shaft', g(cylX(SHAFT.r, len, SEG.small * 2)))
    rod.position.x = (SHAFT.x[0] + SHAFT.x[1]) / 2
    const nut = sharing(
      g(
        new THREE.CylinderGeometry(SHAFT.nut.r, SHAFT.nut.r, SHAFT.nut.len, 6).rotateZ(Math.PI / 2),
      ),
      rod,
    )
    nut.position.x = SHAFT.x[0] + SHAFT.nut.len / 2
    shaft.add(rod, nut)
  }
  swing.add(def('drum-shaft', shaft))

  // ---------- bearing housing ----------
  const housing = atAxis()
  {
    const { bore, neck, flange, x, flangeX } = BEARING_HOUSING
    const pts: P2[] = [
      [(bore + neck) / 2, x[0]],
      [neck, x[0]],
      [neck, flangeX[0]],
      [flange, flangeX[0]],
      [flange, flangeX[1]],
      [bore, flangeX[1]],
      [bore, x[0]],
      [(bore + neck) / 2, x[0]],
    ]
    housing.add(mesh('bearing-housing', g(loopLathe(pts, 0.05))))
  }
  swing.add(def('bearing-housing', housing))

  // ---------- pulleys, belt, motor ----------
  const drumPulley = atAxis()
  drumPulley.add(mesh('drum-pulley', g(drumPulleyGeometry())))
  swing.add(def('drum-pulley', drumPulley))

  const motorPulley = new THREE.Group()
  motorPulley.position.set(0, DRIVE.motor.y, DRIVE.motor.z)
  motorPulley.add(mesh('motor-pulley', g(motorPulleyGeometry())))
  swing.add(def('motor-pulley', motorPulley))

  const R1 = PULLEY.drumMm / UNIT_MM
  const R2 = PULLEY.motorMm / UNIT_MM
  const c1: P2 = [0, AXIS.y]
  const c2: P2 = [-DRIVE.motor.z, DRIVE.motor.y]
  const beltWidth = DRIVE.beltX[1] - DRIVE.beltX[0]
  const beltGroup = new THREE.Group()
  {
    const outer = hullPoints(c1, R1 + DRIVE.beltThick, c2, R2 + DRIVE.beltThick, 24, 2)
    const inner = hullPoints(c1, R1, c2, R2, 24, 2)
    const shape = new THREE.Shape(outer.map((p) => new THREE.Vector2(p.x, p.y)))
    shape.holes.push(new THREE.Path(inner.map((p) => new THREE.Vector2(p.x, p.y))))
    const geo = new THREE.ExtrudeGeometry(shape, { depth: beltWidth, bevelEnabled: false })
    geo.rotateY(Math.PI / 2)
    geo.translate(DRIVE.beltX[0], 0, 0)
    beltGroup.add(mesh('drive-belt', g(geo)))
  }
  // marks on the belt so its speed shows
  const loop = hullPoints(c1, R1 + DRIVE.beltThick, c2, R2 + DRIVE.beltThick, 40, 40)
  const beltLoop: LoopPoint[] = []
  let beltLength = 0
  for (let i = 0; i < loop.length; i++) {
    const a = loop[i]
    const b = loop[(i + 1) % loop.length]
    const l = Math.hypot(b.y - a.y, b.x - a.x) || 1
    beltLength += l
    beltLoop.push({ y: a.y, z: -a.x, ny: a.ny, nz: -a.nx, at: beltLength - l })
  }
  const ribGeo = g(roundedBox(DRIVE.rib.w, DRIVE.rib.h, DRIVE.rib.len, DRIVE.rib.h * 0.3, 2))
  const ribMat = looks.material('brass', partMeta('drive-belt').group)
  const ribs = new THREE.InstancedMesh(ribGeo, ribMat, DRIVE.ribs)
  looks.adopt(ribs)
  instanced.push(ribs)
  beltGroup.add(ribs)
  swing.add(def('drive-belt', beltGroup))

  const motor = new THREE.Group()
  motor.position.set(0, DRIVE.motor.y, DRIVE.motor.z)
  {
    const [x0, x1] = MOTOR.x
    const cap = (x1 - x0) * 0.08
    const pts: P2[] = [
      [MOTOR.shaftR, x0],
      [MOTOR.capR, x0],
      [MOTOR.capR, x0 + cap],
      [MOTOR.r, x0 + cap],
      [MOTOR.r, x1 - cap],
      [MOTOR.capR, x1 - cap],
      [MOTOR.capR, x1],
      [MOTOR.shaftR, x1],
      [MOTOR.shaftR, x0],
    ]
    const body = latheX(filletPolyline(pts, 0.06, 3), SEG.round)
    const shaftGeo = cylX(MOTOR.shaftR, MOTOR.x[0] - DRIVE.x[0], SEG.small).translate(
      (MOTOR.x[0] + DRIVE.x[0]) / 2,
      0,
      0,
    )
    const b = MOTOR.bracket
    const bracket = softBox(
      [...b.x],
      [b.y[0] - DRIVE.motor.y, b.y[1] - DRIVE.motor.y],
      [b.z[0] - DRIVE.motor.z, b.z[1] - DRIVE.motor.z],
      0.05,
    )
    motor.add(mesh('drive-motor', g(merge([body, shaftGeo, bracket]))))
  }
  swing.add(def('drive-motor', motor))

  // ---------- heater ----------
  const heaterMesh = mesh('heater', g(heaterGeometry()))
  swing.add(def('heater', heaterMesh))

  // ---------- water (rebuilt as the level moves) ----------
  const waterMat = looks.material('paint', partMeta('water').group, PART_TINT.water)
  const waterBuilt = { level: -DRUM.rIn }
  const water = new THREE.Mesh(waterSegment(waterBuilt.level), waterMat)
  water.position.y = AXIS.y
  looks.adopt(water)
  water.visible = false
  swing.add(def('water', water))
  const rebuildWater = (levelRel: number) => {
    water.geometry.dispose()
    water.geometry = waterSegment(levelRel)
    waterBuilt.level = levelRel
  }

  // ---------- clothes ----------
  const clothes = atAxis()
  const clothGeo = g(roundedBox(CLOTH.size.len, CLOTH.size.thick, CLOTH.size.width, CLOTH.round, 3))
  const clothMat = looks.material('friction', partMeta('clothes').group, PART_TINT.clothes)
  const clothMesh = new THREE.InstancedMesh(clothGeo, clothMat, CLOTH.max)
  clothMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  const clothColors: THREE.Color[] = []
  for (let i = 0; i < CLOTH.max; i++) {
    const c = new THREE.Color(CLOTH.colors[i % CLOTH.colors.length])
    clothColors.push(c)
    clothMesh.setColorAt(i, c)
  }
  clothMesh.frustumCulled = false
  looks.adopt(clothMesh)
  instanced.push(clothMesh)
  clothes.add(clothMesh)
  swing.add(def('clothes', clothes))

  // ---------- springs and dampers ----------
  const springs = new THREE.Group()
  const springGeo = g(springGeometry())
  const springGroups: THREE.Group[] = []
  {
    let first: THREE.Mesh | null = null
    for (const x of SPRING.x) {
      const grp = new THREE.Group()
      grp.position.set(x, SPRING.top, SPRING.z)
      const m: THREE.Mesh = first ? sharing(springGeo, first) : mesh('springs', springGeo)
      first ??= m
      grp.add(m)
      springs.add(grp)
      springGroups.push(grp)
    }
  }
  root.add(def('springs', springs))

  const dampers = new THREE.Group()
  const rods: THREE.Mesh[] = []
  {
    const bodyGeo = g(
      new THREE.CylinderGeometry(DAMPER.bodyR, DAMPER.bodyR, DAMPER.bodyLen, SEG.small * 2),
    )
    const rodGeo = g(new THREE.CylinderGeometry(DAMPER.rodR, DAMPER.rodR, DAMPER.rodLen, SEG.small))
    let firstBody: THREE.Mesh | null = null
    let firstRod: THREE.Mesh | null = null
    for (const x of DAMPER.x) {
      const body: THREE.Mesh = firstBody ? sharing(bodyGeo, firstBody) : mesh('dampers', bodyGeo)
      firstBody ??= body
      body.position.set(x, DAMPER.baseY + DAMPER.bodyLen / 2, DAMPER.z)
      const rod: THREE.Mesh = firstRod
        ? sharing(rodGeo, firstRod)
        : mesh('dampers', rodGeo, 'chrome')
      firstRod ??= rod
      rod.position.set(x, DAMPER.rodTopY - DAMPER.rodLen / 2, DAMPER.z)
      dampers.add(body, rod)
      rods.push(rod)
    }
  }
  root.add(def('dampers', dampers))

  // ---------- water in: valve, hoses, drawer ----------
  const valve = new THREE.Group()
  let valveCoilMat: THREE.MeshPhysicalMaterial
  {
    const b = VALVE.body
    const zMid = (b.z[0] + b.z[1]) / 2
    const bodyGeo = merge([
      softBox([...b.x], [...b.y], [...b.z], 0.08),
      cylX(VALVE.nipple.r, VALVE.nipple.len * 2, SEG.small)
        .translate(b.x[0], (b.y[0] + b.y[1]) / 2, zMid)
        .toNonIndexed(),
      cylX(VALVE.nipple.r, VALVE.nipple.len * 2, SEG.small)
        .translate(b.x[1], (b.y[0] + b.y[1]) / 2, zMid)
        .toNonIndexed(),
    ])
    valve.add(mesh('inlet-valve', g(bodyGeo)))
    const coilGeo = g(
      new THREE.CylinderGeometry(VALVE.coil.r, VALVE.coil.r, VALVE.coil.len, SEG.round).rotateX(
        Math.PI / 2,
      ),
    )
    const coil = mesh('inlet-valve', coilGeo, 'brass')
    coil.position.set(VALVE.coil.x, VALVE.coil.y, VALVE.coil.z)
    valve.add(coil)
    valveCoilMat = coil.material as THREE.MeshPhysicalMaterial
  }
  root.add(def('inlet-valve', valve))

  const fillHose = new THREE.Group()
  {
    const a = mesh('fill-hose', g(splineHose(HOSE.toDrawer, HOSE.r, SEG.tube)))
    fillHose.add(a, sharing(g(splineHose(HOSE.toTub, HOSE.r, SEG.tube)), a))
  }
  root.add(def('fill-hose', fillHose))

  const drawer = new THREE.Group()
  {
    const D = DRAWER
    const w = D.wall
    const floorY: R2 = [D.y[0], D.y[0] + w]
    const parts3 = [
      softBox([...D.x], floorY, [...D.z], D.round),
      softBox([...D.x], [...D.y], [D.z[0], D.z[0] + w], D.round),
      softBox([...D.x], [...D.y], [D.z[1] - w, D.z[1]], D.round),
      softBox([D.x[0], D.x[0] + w], [...D.y], [...D.z], D.round),
      softBox([...D.frontX], [...D.frontY], [...D.frontZ], D.round),
      softBox([...D.handle.x], [...D.handle.y], [...D.handle.z], D.round),
      new THREE.CylinderGeometry(D.siphon.r, D.siphon.r, D.siphon.h, SEG.small)
        .translate(D.siphon.x, D.y[0] + w + D.siphon.h / 2, D.siphon.z)
        .toNonIndexed(),
    ]
    for (const z of D.dividers)
      parts3.push(softBox([D.x[0], D.frontX[0]], [...D.y], [z - w / 2, z + w / 2], D.round))
    drawer.add(mesh('detergent-drawer', g(merge(parts3))))
  }
  root.add(def('detergent-drawer', drawer))

  // ---------- pressure switch ----------
  const sw = new THREE.Group()
  {
    const S = SWITCH
    const body = mesh('pressure-switch', g(roundedBox(S.body.w, S.body.h, S.body.d, S.round, 2)))
    body.position.set(S.body.x, S.body.y, S.body.z)
    const cap = sharing(g(cylX(S.cap.r, S.cap.len, SEG.small * 2)), body)
    cap.position.set(S.body.x + S.body.w / 2 + S.cap.len / 2, S.body.y, S.body.z)
    const tube = mesh(
      'pressure-switch',
      g(splineHose(HOSE.air.pts, HOSE.air.r, SEG.tube)),
      'rubber',
    )
    sw.add(body, cap, tube)
  }
  root.add(def('pressure-switch', sw))

  // ---------- drain pump and hose ----------
  const pump = new THREE.Group()
  pump.position.set(0, PUMP.y, PUMP.z)
  const impeller = new THREE.Group()
  let sump: THREE.Mesh
  {
    const [x0, x1] = PUMP.x
    const t = PUMP.wall
    const pts: P2[] = [
      [PUMP.impeller.hubR, x0],
      [PUMP.r, x0],
      [PUMP.r, x1],
      [HOSE_OUT_R, x1],
      [HOSE_OUT_R, x1 - t],
      [PUMP.r - t, x1 - t],
      [PUMP.r - t, x0 + t],
      [PUMP.impeller.hubR, x0 + t],
      [PUMP.impeller.hubR, x0],
    ]
    const housingMesh = mesh('drain-pump', g(latheX(filletPolyline(pts, 0.05, 3), SEG.round)))
    pump.add(housingMesh)
    const motorGeo = cylX(PUMP.motorR, PUMP.motorX[1] - PUMP.motorX[0], SEG.round).translate(
      (PUMP.motorX[0] + PUMP.motorX[1]) / 2,
      0,
      0,
    )
    pump.add(sharing(g(motorGeo), housingMesh))
    // impeller: a disc with curved-looking vanes, turning about the pump axis
    const { r, vanes, vaneW, hubR } = PUMP.impeller
    const cx = (x0 + x1) / 2
    const disc = cylX(r, vaneW, SEG.round).translate(x0 + t + vaneW, 0, 0)
    const hub = cylX(hubR, x1 - x0 - 4 * t, SEG.small).translate(cx, 0, 0)
    const bits: THREE.BufferGeometry[] = [disc, hub]
    for (let k = 0; k < vanes; k++) {
      const vane = roundedBox(x1 - x0 - 6 * t, r - hubR, vaneW, vaneW * 0.3, 2)
      vane.translate(0, (r + hubR) / 2, 0)
      vane.rotateX((k / vanes) * Math.PI * 2)
      vane.translate(cx, 0, 0)
      bits.push(vane)
    }
    const imp = sharing(g(merge(bits)), housingMesh)
    impeller.add(imp)
    pump.add(impeller)
    // flexible sump hose to the tub; its length follows the tub
    const sumpGeo = g(
      new THREE.CylinderGeometry(
        PUMP.sump.r,
        PUMP.sump.r,
        PUMP.sump.y[1] - PUMP.sump.y[0],
        SEG.small * 2,
        1,
        true,
      ),
    )
    sumpGeo.translate(0, (PUMP.sump.y[1] - PUMP.sump.y[0]) / 2, 0)
    sump = mesh('drain-pump', sumpGeo, 'rubber')
    sump.position.set(PUMP.sump.x, PUMP.sump.y[0] - PUMP.y, 0)
    pump.add(sump)
  }
  root.add(def('drain-pump', pump))

  root.add(
    def(
      'drain-hose',
      mesh('drain-hose', g(bentPipe(PUMP.outlet.pts, PUMP.outlet.r, PUMP.outlet.bend, SEG.tube))),
    ),
  )

  // ---------- program dial ----------
  const dial = new THREE.Group()
  dial.position.set(DIAL.x + DIAL.len / 2, DIAL.y, DIAL.z)
  {
    const body = latheX(
      filletPolyline(
        [
          [0.001, -DIAL.len / 2],
          [DIAL.r, -DIAL.len / 2],
          [DIAL.r, DIAL.len / 2],
          [0.001, DIAL.len / 2],
        ],
        DIAL.fillet,
        4,
      ),
      SEG.round,
    )
    const knob = mesh('program-dial', g(body))
    const pointer = sharing(
      g(roundedBox(DIAL.pointer.h, DIAL.pointer.len, DIAL.pointer.w, 0.015, 2)),
      knob,
    )
    pointer.position.set(DIAL.len / 2 + DIAL.pointer.h / 2, DIAL.r - DIAL.pointer.len / 2, 0)
    dial.add(knob, pointer)
  }
  root.add(def('program-dial', dial))

  return {
    root,
    parts,
    geometries,
    instanced,
    looks,
    swing,
    drum,
    lifters,
    shaft,
    drumPulley,
    motorPulley,
    dial,
    impeller,
    springs: springGroups,
    rods,
    sump,
    clothes: clothMesh,
    clothMaterial: clothMat,
    clothColors,
    ribs,
    beltLoop,
    beltLength,
    water,
    waterBuilt,
    rebuildWater,
    valveCoil: valveCoilMat,
    heaterMaterial: heaterMesh.material as THREE.MeshPhysicalMaterial,
  }
}
