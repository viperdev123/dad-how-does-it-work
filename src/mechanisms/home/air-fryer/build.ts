// Builds the air fryer scene graph. All numbers come from spec.ts.
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { Brush, Evaluator, SUBTRACTION } from 'three-bvh-csg'
import {
  bevelExtrude,
  bladeGeometry,
  cylX,
  filletPolyline,
  latheX,
  roundedBox,
  roundedBoxBetween,
  roundedRectShape,
} from '@/kit'
import type { LookSystem, MaterialRole } from '@/stage/looks'
import type { PartDef } from '../../types'
import { FRONT_TINT, PART_TINT, partMeta } from './parts'
import { BASKET, COIL, DIAL, FAN, FOOD, HOUSE, SEG, SENSOR, SWITCH } from './spec'

export interface FryerScene {
  root: THREE.Group
  parts: PartDef[]
  geometries: THREE.BufferGeometry[]
  looks: LookSystem
  fan: THREE.Group
  basket: THREE.Group
  food: THREE.Group
  plunger: THREE.Mesh
  tempDial: THREE.Group
  timerDial: THREE.Group
  coilMaterial: THREE.MeshStandardMaterial
  foodMaterial: THREE.MeshStandardMaterial
}

type R2 = readonly [number, number]

/** Box from min/max corners, non-indexed so boxes can be merged with other geometry. */
const box = (x: R2, y: R2, z: R2) => {
  const geo = new THREE.BoxGeometry(x[1] - x[0], y[1] - y[0], z[1] - z[0])
  geo.translate((x[0] + x[1]) / 2, (y[0] + y[1]) / 2, (z[0] + z[1]) / 2)
  return geo.toNonIndexed()
}
const merge = (geos: THREE.BufferGeometry[]) => {
  const out = mergeGeometries(geos)
  for (const g of geos) g.dispose()
  if (!out) throw new Error('air-fryer: could not merge geometry')
  return out
}

/** A rounded box between corners, non-indexed so it can be merged with other geometry. */
const softBox = (x: R2, y: R2, z: R2, r: number) =>
  roundedBoxBetween([...x], [...y], [...z], r, 2).toNonIndexed()

const cut = (a: THREE.BufferGeometry, b: THREE.BufferGeometry) => {
  const A = new Brush(a)
  const B = new Brush(b)
  A.updateMatrixWorld()
  B.updateMatrixWorld()
  return new Evaluator().evaluate(A, B, SUBTRACTION).geometry
}

/**
 * The housing: a rounded body (side profile pushed across the width) with the basket bay and the
 * machinery cavity hollowed out, so it is a shell with walls, a floor and a top plate.
 */
function housingGeometry() {
  const {
    outerX: ox,
    outerZ: oz,
    wall,
    floor,
    bayTop,
    topPlate,
    round,
    bevel,
    cavityMarginZ,
  } = HOUSE
  const top = topPlate[1]
  const body = bevelExtrude(
    roundedRectShape(-ox, ox, 0, top, [round.bottom, round.bottom, round.top, round.top]),
    oz * 2,
    bevel,
    4,
  )
  // the bay is open at the front; the head cavity above it follows the rounded top
  const bay = box([-ox + wall, ox + 0.5], [floor, bayTop], [-oz + wall, oz - wall])
  const rTop = Math.max(0.05, round.top - wall)
  const headShape = roundedRectShape(-ox + wall, ox - wall, bayTop, topPlate[0], [0, 0, rTop, rTop])
  const head = bevelExtrude(headShape, (oz - cavityMarginZ) * 2, 0)
  const shell = cut(cut(body, bay), head)
  body.dispose()
  bay.dispose()
  head.dispose()
  return shell
}

/** The basket tray: rounded walls (a rounded outer box minus a rounded inner box, open top and bottom). */
function basketShellGeometry() {
  const { halfX: hx, halfZ: hz, floorY, wallThick: wt, wallTop, feet, arm, round } = BASKET
  const outer = roundedBoxBetween([-hx, hx], [floorY, wallTop], [-hz, hz], round, 3)
  const inner = roundedBoxBetween(
    [-hx + wt, hx - wt],
    [floorY - 0.2, wallTop + 0.2],
    [-hz + wt, hz - wt],
    round - wt,
    3,
  )
  const tray = cut(outer, inner)
  outer.dispose()
  inner.dispose()
  const parts = [tray]
  for (const sx of [-1, 1])
    for (const sz of [-1, 1])
      parts.push(
        softBox(
          [sx * feet.x - feet.half, sx * feet.x + feet.half],
          [HOUSE.floor, floorY],
          [sz * feet.z - feet.half, sz * feet.z + feet.half],
          0.03,
        ),
      )
  for (const sz of [-1, 1])
    parts.push(
      softBox(
        [hx, BASKET.panel.x[0]],
        arm.y,
        [sz * arm.z - arm.w / 2, sz * arm.z + arm.w / 2],
        0.03,
      ),
    )
  return merge(parts.map((p) => (p.index ? p.toNonIndexed() : p)).map(keepBasic))
}

/** merge needs the same attributes everywhere */
function keepBasic(geo: THREE.BufferGeometry) {
  for (const name of Object.keys(geo.attributes))
    if (!['position', 'normal', 'uv'].includes(name)) geo.deleteAttribute(name)
  geo.clearGroups()
  return geo
}

function basketFrontGeometry() {
  const { panel, handle } = BASKET
  const parts = [softBox(panel.x, panel.y, [-panel.halfZ, panel.halfZ], 0.07)]
  for (const sz of [-1, 1])
    parts.push(
      softBox(
        handle.stub.x,
        handle.stub.y,
        [sz * handle.stub.z - handle.stub.w / 2, sz * handle.stub.z + handle.stub.w / 2],
        0.04,
      ),
    )
  parts.push(softBox(handle.bar.x, handle.bar.y, [-handle.bar.halfZ, handle.bar.halfZ], 0.09))
  return merge(parts)
}

/** The perforated basket floor: a plate in XZ with a grid of round holes. */
function basketFloorGeometry() {
  const { halfX: hx, halfZ: hz, floorY, floorThick, holes } = BASKET
  const shape = roundedRectShape(-hx, hx, -hz, hz, BASKET.round)
  const mid = (holes.count - 1) / 2
  for (let i = 0; i < holes.count; i++)
    for (let j = 0; j < holes.count; j++) {
      const h = new THREE.Path()
      h.absarc((i - mid) * holes.step, (j - mid) * holes.step, holes.r, 0, Math.PI * 2, true)
      shape.holes.push(h)
    }
  // the shape's y becomes z and the extrusion goes down from the top face
  return new THREE.ExtrudeGeometry(shape, {
    depth: floorThick,
    bevelEnabled: false,
    curveSegments: SEG.small,
  })
    .rotateX(Math.PI / 2)
    .translate(0, floorY + floorThick, 0)
}

function coilGeometry() {
  const n = COIL.turns * COIL.segsPerTurn
  const pts: THREE.Vector3[] = []
  for (let i = 0; i <= n; i++) {
    const k = i / n
    const a = k * COIL.turns * Math.PI * 2
    const r = COIL.r0 + (COIL.r1 - COIL.r0) * k
    pts.push(new THREE.Vector3(r * Math.cos(a), COIL.y, r * Math.sin(a)))
  }
  pts.push(new THREE.Vector3(COIL.leadX, COIL.y, 0))
  const path = new THREE.CurvePath<THREE.Vector3>()
  for (let i = 1; i < pts.length; i++) path.add(new THREE.LineCurve3(pts[i - 1], pts[i]))
  return new THREE.TubeGeometry(path, pts.length * 2, COIL.tubeR, SEG.tube, false)
}

/** Chips: a seeded scatter, so every build looks the same. */
function foodMatrices(): THREE.Matrix4[] {
  let seed = FOOD.seed
  const rnd = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const out: THREE.Matrix4[] = []
  const d = new THREE.Object3D()
  for (let i = 0; i < FOOD.count; i++) {
    d.position.set(
      (rnd() * 2 - 1) * FOOD.spread,
      FOOD.yMin + rnd() * (FOOD.yMax - FOOD.yMin),
      (rnd() * 2 - 1) * FOOD.spread,
    )
    d.rotation.set(
      (rnd() * 2 - 1) * FOOD.tilt,
      rnd() * Math.PI * 2,
      (rnd() * 2 - 1) * FOOD.tilt,
      'YXZ',
    )
    d.updateMatrix()
    out.push(d.matrix.clone())
  }
  return out
}

export function buildFryer(looks: LookSystem): FryerScene {
  const geometries: THREE.BufferGeometry[] = []
  const g = <G extends THREE.BufferGeometry>(geo: G): G => (geometries.push(geo), geo)
  const parts: PartDef[] = []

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

  const root = new THREE.Group()

  // ---------- housing ----------
  root.add(def('housing', mesh('housing', g(housingGeometry()))))

  // ---------- dials on the front panel ----------
  const dialGeo = g(
    latheX(
      filletPolyline(
        [
          [0.001, -DIAL.len / 2],
          [DIAL.r, -DIAL.len / 2],
          [DIAL.r, DIAL.len / 2],
          [0.001, DIAL.len / 2],
        ],
        0.07,
        4,
      ),
      SEG.round,
    ),
  )
  const pointerGeo = g(roundedBox(DIAL.pointer.h, DIAL.pointer.len, DIAL.pointer.w, 0.015, 2))
  const dial = (id: string, z: number) => {
    const grp = new THREE.Group()
    grp.position.set(DIAL.x, DIAL.y, z)
    const body = mesh(id, dialGeo)
    const pointer = mesh(id, pointerGeo, 'brass')
    pointer.position.set(DIAL.len / 2 + DIAL.pointer.h / 2, DIAL.r - DIAL.pointer.len / 2, 0)
    grp.add(body, pointer)
    root.add(def(id, grp))
    return grp
  }
  const tempDial = dial('temp-dial', DIAL.tempZ)
  const timerDial = dial('timer-dial', DIAL.timerZ)

  // ---------- heating element ----------
  const coil = mesh('heating-element', g(coilGeometry()))
  root.add(def('heating-element', coil))

  // ---------- fan ----------
  const fan = new THREE.Group()
  fan.position.y = FAN.y
  fan.add(mesh('fan', g(new THREE.CylinderGeometry(FAN.hub.r, FAN.hub.r, FAN.hub.h, SEG.round))))
  const b = FAN.blades
  // aerofoil blade: span +Y, chord X, thickness Z → turned so the span runs along +X and the chord along Z
  const bladeGeo = g(
    bladeGeometry({
      span: b.len,
      rootChord: b.w,
      tipChord: b.w * 0.7,
      rootTwist: b.pitch + 0.25,
      tipTwist: b.pitch - 0.1,
      rootThickness: (b.thick / b.w) * 1.6,
      tipThickness: (b.thick / b.w) * 1.1,
      camber: 0.08,
    })
      .applyMatrix4(
        new THREE.Matrix4().makeBasis(
          new THREE.Vector3(0, 0, 1),
          new THREE.Vector3(1, 0, 0),
          new THREE.Vector3(0, 1, 0),
        ),
      )
      .translate(b.r0, 0, 0),
  )
  const bladeMat = looks.material(partMeta('fan').material, partMeta('fan').group)
  const blades = new THREE.InstancedMesh(bladeGeo, bladeMat, b.count)
  const d = new THREE.Object3D()
  for (let i = 0; i < b.count; i++) {
    d.rotation.set(0, (i / b.count) * Math.PI * 2, 0)
    d.updateMatrix()
    blades.setMatrixAt(i, d.matrix)
  }
  looks.adopt(blades)
  fan.add(blades)
  root.add(def('fan', fan))

  const motorH = FAN.motor.y[1] - FAN.motor.y[0]
  const motor = mesh(
    'fan-motor',
    g(new THREE.CylinderGeometry(FAN.motor.r, FAN.motor.r, motorH, SEG.round)),
  )
  motor.position.y = (FAN.motor.y[0] + FAN.motor.y[1]) / 2
  root.add(def('fan-motor', motor))

  // ---------- thermostat sensor ----------
  const sensor = new THREE.Group()
  const stalkLen = SENSOR.stalk.x[1] - SENSOR.stalk.x[0]
  const stalk = mesh('temp-sensor', g(cylX(SENSOR.stalk.r, stalkLen, SEG.small)))
  stalk.position.set((SENSOR.stalk.x[0] + SENSOR.stalk.x[1]) / 2, SENSOR.stalk.y, SENSOR.stalk.z)
  const bulb = mesh('temp-sensor', g(new THREE.SphereGeometry(SENSOR.bulb.r, SEG.small, SEG.small)))
  bulb.position.set(SENSOR.bulb.x, SENSOR.stalk.y, SENSOR.stalk.z)
  sensor.add(stalk, bulb)
  root.add(def('temp-sensor', sensor))

  // ---------- safety switch ----------
  const sw = new THREE.Group()
  sw.add(
    mesh(
      'safety-switch',
      g(box(SWITCH.body.x, SWITCH.body.y, [-SWITCH.body.halfZ, SWITCH.body.halfZ])),
    ),
  )
  const plunger = mesh(
    'safety-switch',
    g(cylX(SWITCH.plunger.r, SWITCH.plunger.len, SEG.small)),
    'brass',
  )
  plunger.position.set(SWITCH.tipPressed - SWITCH.plunger.len / 2, SWITCH.plunger.y, 0)
  sw.add(plunger)
  root.add(def('safety-switch', sw))

  // ---------- basket (slides along +X) ----------
  const basket = new THREE.Group()
  basket.add(
    mesh('basket', g(basketShellGeometry())),
    mesh('basket', g(basketFloorGeometry())),
    mesh('basket', g(basketFrontGeometry()), 'paint', FRONT_TINT),
  )
  root.add(def('basket', basket))

  // ---------- food: chips in an InstancedMesh, moves with the basket ----------
  const food = new THREE.Group()
  const foodGeo = g(roundedBox(FOOD.len, FOOD.thick, FOOD.thick, FOOD.thick * 0.35, 2))
  const foodMat = looks.material(partMeta('food').material, partMeta('food').group)
  const chips = new THREE.InstancedMesh(foodGeo, foodMat, FOOD.count)
  foodMatrices().forEach((m, i) => chips.setMatrixAt(i, m))
  looks.adopt(chips)
  food.add(chips)
  root.add(def('food', food))

  return {
    root,
    parts,
    geometries,
    looks,
    fan,
    basket,
    food,
    plunger,
    tempDial,
    timerDial,
    coilMaterial: coil.material as THREE.MeshStandardMaterial,
    foodMaterial: foodMat,
  }
}
