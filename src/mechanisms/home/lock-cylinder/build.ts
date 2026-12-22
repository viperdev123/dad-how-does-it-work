// Builds the lock cylinder scene graph. All numbers come from spec.ts.
import * as THREE from 'three'
import { Brush, Evaluator, SUBTRACTION } from 'three-bvh-csg'
import {
  bevelExtrude,
  cylX,
  filletPolyline,
  latheX,
  mergeGeometries,
  roundedBoxBetween,
  roundedRectShape,
} from '@/kit'
import type { LookSystem, MaterialRole } from '@/stage/looks'
import type { PartDef } from '../../types'
import { keyProfile } from './model'
import { PART_TINT, partMeta } from './parts'
import {
  BLADE_TOP_Y,
  BOLT,
  CAM,
  HOUSING,
  KEY,
  KEYS,
  KEYWAY,
  KEY_IDS,
  LATCH,
  PICK,
  PINS,
  PLUG,
  REST_Y,
  SEG,
  SPRING,
  STRIKE,
  WRENCH,
  type KeyId,
} from './spec'

export interface LockScene {
  root: THREE.Group
  parts: PartDef[]
  geometries: THREE.BufferGeometry[]
  looks: LookSystem
  plug: THREE.Mesh
  keyPins: THREE.Mesh[]
  driverPins: THREE.Mesh[]
  springs: THREE.Mesh[]
  /** the key group moves along X, the three key meshes are shown one at a time */
  key: THREE.Group
  keyMeshes: Record<KeyId, THREE.Mesh>
  cam: THREE.Group
  bolt: THREE.Group
  wrench: THREE.Group
  pick: THREE.Group
  pickPost: THREE.Mesh
}

type R2 = [number, number]

const cut = (a: THREE.BufferGeometry, b: THREE.BufferGeometry) => {
  const A = new Brush(a)
  const B = new Brush(b)
  A.updateMatrixWorld()
  B.updateMatrixWorld()
  return new Evaluator().evaluate(A, B, SUBTRACTION).geometry
}

/** Keep only position, normal and uv so that different primitives can be merged or cut together. */
const basic = (geo: THREE.BufferGeometry) => {
  for (const name of Object.keys(geo.attributes))
    if (!['position', 'normal', 'uv'].includes(name)) geo.deleteAttribute(name)
  geo.clearGroups()
  return geo
}

const merge = (geos: THREE.BufferGeometry[]) => {
  const out = mergeGeometries(geos.map(basic))
  for (const g of geos) g.dispose()
  return out
}

/** Vertical cylinder from y0 to y1 at (x, z = 0). */
const post = (x: number, y0: number, y1: number, r: number, seg = SEG.small * 2) => {
  const geo = new THREE.CylinderGeometry(r, r, y1 - y0, seg)
  geo.translate(x, (y0 + y1) / 2, 0)
  return geo
}

/** Housing: a turned brass body with a collar, a bore for the plug and five closed pin chambers. */
function housingGeometry() {
  const { collar, r, xBack, fillet, chamberTop, chamberR } = HOUSING
  const profile = filletPolyline(
    [
      [PLUG.bore, PLUG.xFront],
      [collar.r, collar.x[0]],
      [collar.r, collar.x[1]],
      [r, collar.x[1]],
      [r, xBack],
      [PLUG.bore, xBack],
      [PLUG.bore, PLUG.xFront],
    ],
    fillet,
    5,
  )
  let body: THREE.BufferGeometry = latheX(profile, SEG.round)
  for (const x of PINS.x) {
    const hole = post(x, PLUG.bore - 0.1, chamberTop, chamberR)
    const next = cut(body, hole)
    body.dispose()
    hole.dispose()
    body = next
  }
  return body
}

/** Plug: a turned round core with a keyway slot, five pin holes and a narrow tail. */
function plugGeometry() {
  const { r, xFront, xEnd, tailR, tailEnd, chamfer } = PLUG
  const profile = filletPolyline(
    [
      [0.001, xFront],
      [r - chamfer, xFront],
      [r, xFront + chamfer],
      [r, xEnd],
      [tailR, xEnd],
      [tailR, tailEnd],
      [0.001, tailEnd],
    ],
    0.03,
    4,
  )
  let body: THREE.BufferGeometry = latheX(profile, SEG.round)
  const slot = roundedBoxBetween(
    [...KEYWAY.x] as R2,
    [...KEYWAY.y] as R2,
    [-KEYWAY.halfW, KEYWAY.halfW],
    KEYWAY.round,
    2,
  )
  let next = cut(body, slot)
  body.dispose()
  slot.dispose()
  body = next
  for (const x of PINS.x) {
    const hole = post(x, KEYWAY.y[1] - 0.1, PLUG.r + 0.15, PINS.holeR)
    next = cut(body, hole)
    body.dispose()
    hole.dispose()
    body = next
  }
  return body
}

/** A pin along +Y starting at y = 0: a rounded cylinder, with a cone at the bottom for key pins. */
function pinGeometry(len: number, cone: boolean) {
  const r = PINS.r
  const bottom: [number, number][] = cone
    ? [
        [0.002, 0],
        [r * 0.45, PINS.tipLen * 0.4],
        [r, PINS.tipLen],
      ]
    : [
        [0.002, 0],
        [r - 0.025, 0],
        [r, 0.025],
      ]
  const profile = filletPolyline(
    [...bottom, [r, len - 0.025], [r - 0.025, len], [0.002, len]],
    0.03,
    3,
  )
  return new THREE.LatheGeometry(
    profile.map(([a, b]) => new THREE.Vector2(a, b)),
    SEG.small * 2,
  )
}

/** A coil spring along +Y, relaxed length SPRING.free, scaled in Y to compress. */
function springGeometry() {
  const n = SPRING.turns * 16
  const pts: THREE.Vector3[] = []
  for (let i = 0; i <= n; i++) {
    const k = i / n
    const a = k * SPRING.turns * Math.PI * 2
    pts.push(
      new THREE.Vector3(
        SPRING.r * Math.cos(a),
        SPRING.wire + k * (SPRING.free - 2 * SPRING.wire),
        SPRING.r * Math.sin(a),
      ),
    )
  }
  const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom')
  return new THREE.TubeGeometry(curve, n * 2, SPRING.wire, SEG.tube, false)
}

/** One key: blade with cuts (profile from the model), shoulder and a rounded bow with a hole. */
function keyGeometry(cuts: readonly number[]) {
  const top = keyProfile(cuts).map(([u, lift]): [number, number] => [-u, REST_Y + lift])
  const pts: [number, number][] = [
    [0, KEY.bottomY + 0.3],
    ...top,
    [-KEY.length, KEY.bottomY],
    [-0.5, KEY.bottomY],
  ]
  const soft = filletPolyline(pts, 0.035, 3)
  const shape = new THREE.Shape()
  shape.moveTo(soft[0][0], soft[0][1])
  for (let i = 1; i < soft.length; i++) shape.lineTo(soft[i][0], soft[i][1])
  shape.closePath()
  const blade = bevelExtrude(shape, KEY.thick, KEY.bevel, 2)

  const { shoulder, bow } = KEY
  const sx1 = -KEY.length
  const sx0 = sx1 - shoulder.len
  const cy = (KEY.bottomY + BLADE_TOP_Y) / 2
  const sh = roundedBoxBetween(
    [sx0, sx1 + 0.02],
    [cy - shoulder.halfH, cy + shoulder.halfH],
    [-bow.thick / 2, bow.thick / 2],
    0.04,
    2,
  )
  const bx1 = sx0 + 0.02
  const bx0 = bx1 - bow.len
  const bowShape = roundedRectShape(bx0, bx1, cy - bow.halfH, cy + bow.halfH, bow.round)
  const hole = new THREE.Path()
  hole.absarc(bx0 + bow.len * 0.55, cy, bow.hole, 0, Math.PI * 2, true)
  bowShape.holes.push(hole)
  const bowGeo = bevelExtrude(bowShape, bow.thick, bow.thick * 0.3, 3)
  return merge([blade, sh, bowGeo])
}

/** Cam: hub, arm and the pin that rides in the bolt's slot. Rest pose: the arm points to −Z. */
function camGeometry() {
  const [x0, x1] = CAM.x
  const hub = cylX(CAM.hubR, x1 - x0, SEG.round).translate((x0 + x1) / 2, 0, 0)
  const arm = bevelExtrude(
    roundedRectShape(-0.2, CAM.r + CAM.armHalfW, -CAM.armHalfW, CAM.armHalfW, CAM.round),
    x1 - x0,
    0.03,
    2,
  )
    .applyMatrix4(
      new THREE.Matrix4().makeBasis(
        new THREE.Vector3(0, 0, -1),
        new THREE.Vector3(0, 1, 0),
        new THREE.Vector3(1, 0, 0),
      ),
    )
    .translate((x0 + x1) / 2, 0, 0)
  const pin = cylX(CAM.pinR, CAM.pinX[1] - CAM.pinX[0], SEG.small * 2).translate(
    (CAM.pinX[0] + CAM.pinX[1]) / 2,
    0,
    -CAM.r,
  )
  return merge([hub, arm, pin])
}

/** Bolt: a flat plate with a horizontal slot. Rest pose = locked (extended). */
function boltGeometry() {
  const shape = roundedRectShape(BOLT.z[0], BOLT.z[1], BOLT.y[0], BOLT.y[1], BOLT.round)
  shape.holes.push(
    roundedRectShape(BOLT.slotZ[0], BOLT.slotZ[1], -BOLT.slotHalfH, BOLT.slotHalfH, BOLT.slotHalfH),
  )
  return bevelExtrude(shape, BOLT.x[1] - BOLT.x[0], 0.03, 2)
    .applyMatrix4(
      new THREE.Matrix4().makeBasis(
        new THREE.Vector3(0, 0, 1),
        new THREE.Vector3(0, 1, 0),
        new THREE.Vector3(-1, 0, 0),
      ),
    )
    .translate((BOLT.x[0] + BOLT.x[1]) / 2, 0, 0)
}

function latchCaseGeometry() {
  const { back, rail, z, round } = LATCH
  return merge([
    roundedBoxBetween([...back.x] as R2, [...back.y] as R2, [...z] as R2, round, 2),
    roundedBoxBetween([...rail.x] as R2, [...back.y] as R2, [...rail.zLeft] as R2, round, 2),
    roundedBoxBetween([...rail.x] as R2, [...back.y] as R2, [...rail.zRight] as R2, round, 2),
  ])
}

function strikeGeometry() {
  const block = roundedBoxBetween(
    [...STRIKE.x] as R2,
    [...STRIKE.y] as R2,
    [...STRIKE.z] as R2,
    STRIKE.round,
    2,
  )
  const p = STRIKE.pocket
  const pocket = roundedBoxBetween([...p.x] as R2, [...p.y] as R2, [...p.z] as R2, 0.03, 2)
  const out = cut(block, pocket)
  block.dispose()
  pocket.dispose()
  return out
}

/** Tension wrench: an L-shaped flat bar lying in the bottom of the keyway with a long handle. */
function wrenchGeometry() {
  const { x, y, handleW, handleTop, thick } = WRENCH
  const pts: [number, number][] = [
    [x[0], y[0]],
    [x[1], y[0]],
    [x[1], y[1]],
    [x[0] + handleW, y[1]],
    [x[0] + handleW, handleTop],
    [x[0], handleTop],
  ]
  const shape = new THREE.Shape()
  const soft = filletPolyline(pts, 0.05, 3)
  shape.moveTo(soft[0][0], soft[0][1])
  for (let i = 1; i < soft.length; i++) shape.lineTo(soft[i][0], soft[i][1])
  shape.closePath()
  return bevelExtrude(shape, thick, 0.025, 2)
}

export function buildLock(looks: LookSystem): LockScene {
  const geometries: THREE.BufferGeometry[] = []
  const g = <G extends THREE.BufferGeometry>(geo: G): G => (geometries.push(geo), geo)
  const parts: PartDef[] = []

  const mesh = (id: string, geo: THREE.BufferGeometry) => {
    const meta = partMeta(id)
    return looks.mesh(geo, meta.material as MaterialRole, meta.group, PART_TINT[id])
  }
  /** more meshes that share the part's single material */
  const sibling = (first: THREE.Mesh, geo: THREE.BufferGeometry) => {
    const m = new THREE.Mesh(geo, first.material)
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

  const root = new THREE.Group()

  // ---------- housing and plug ----------
  root.add(def('lock-housing', mesh('lock-housing', g(housingGeometry()))))
  const plug = mesh('plug', g(plugGeometry()))
  root.add(def('plug', plug))

  // ---------- pins: key pins ride in the plug, driver pins and springs stay in the housing ----------
  const keyPinGroup = new THREE.Group()
  const keyPins: THREE.Mesh[] = []
  for (let i = 0; i < PINS.count; i++) {
    const len = PINS.keyMin + PINS.code[i] * PINS.step
    const geo = g(pinGeometry(len, true))
    const m = i === 0 ? mesh('key-pins', geo) : sibling(keyPins[0], geo)
    m.position.x = PINS.x[i]
    keyPins.push(m)
    keyPinGroup.add(m)
  }
  root.add(def('key-pins', keyPinGroup))

  const driverGeo = g(pinGeometry(PINS.driverLen, false))
  const driverGroup = new THREE.Group()
  const driverPins: THREE.Mesh[] = []
  for (let i = 0; i < PINS.count; i++) {
    const m = i === 0 ? mesh('driver-pins', driverGeo) : sibling(driverPins[0], driverGeo)
    m.position.x = PINS.x[i]
    driverPins.push(m)
    driverGroup.add(m)
  }
  root.add(def('driver-pins', driverGroup))

  const springGeo = g(springGeometry())
  const springGroup = new THREE.Group()
  const springs: THREE.Mesh[] = []
  for (let i = 0; i < PINS.count; i++) {
    const m = i === 0 ? mesh('pin-springs', springGeo) : sibling(springs[0], springGeo)
    m.position.x = PINS.x[i]
    springs.push(m)
    springGroup.add(m)
  }
  root.add(def('pin-springs', springGroup))

  // ---------- keys: three bittings, one shown at a time ----------
  const key = new THREE.Group()
  const keyMeshes = {} as Record<KeyId, THREE.Mesh>
  KEY_IDS.forEach((id, n) => {
    const geo = g(keyGeometry(KEYS[id]))
    const m = n === 0 ? mesh('key', geo) : sibling(keyMeshes[KEY_IDS[0]], geo)
    keyMeshes[id] = m
    key.add(m)
  })
  root.add(def('key', key))

  // ---------- cam, bolt, case, strike ----------
  const cam = new THREE.Group()
  cam.add(mesh('cam', g(camGeometry())))
  root.add(def('cam', cam))

  const bolt = new THREE.Group()
  bolt.add(mesh('latch-bolt', g(boltGeometry())))
  root.add(def('latch-bolt', bolt))

  root.add(def('latch-case', mesh('latch-case', g(latchCaseGeometry()))))
  root.add(def('strike', mesh('strike', g(strikeGeometry()))))

  // ---------- picking tools ----------
  const wrench = new THREE.Group()
  wrench.add(mesh('tension-wrench', g(wrenchGeometry())))
  root.add(def('tension-wrench', wrench))

  const pick = new THREE.Group()
  const shaft = mesh('pick', g(cylX(PICK.r, PICK.len, SEG.small)))
  shaft.position.set(-PICK.len / 2, PICK.y, 0)
  const handle = sibling(shaft, g(cylX(PICK.handleR, PICK.handleLen, SEG.small * 2)))
  handle.position.set(-PICK.len + PICK.handleLen / 2, PICK.y, 0)
  // the tip: a post that stands on the shaft and pushes the pin; it is stretched to reach the pin
  const postGeo = new THREE.CylinderGeometry(PICK.r, PICK.r, 1, SEG.small)
  postGeo.translate(0, 0.5, 0)
  const pickPost = sibling(shaft, g(postGeo))
  pickPost.position.set(0, PICK.y + PICK.r, 0)
  pick.add(shaft, handle, pickPost)
  root.add(def('pick', pick))

  return {
    root,
    parts,
    geometries,
    looks,
    plug,
    keyPins,
    driverPins,
    springs,
    key,
    keyMeshes,
    cam,
    bolt,
    wrench,
    pick,
    pickPost,
  }
}
