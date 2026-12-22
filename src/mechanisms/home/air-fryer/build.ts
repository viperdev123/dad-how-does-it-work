// Builds the air fryer scene graph. All numbers come from spec.ts.
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { cylX } from '@/kit'
import type { LookSystem, MaterialRole } from '@/stage/looks'
import type { PartDef } from '../../types'
import { partMeta } from './parts'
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

/** The right housing walls, floor and top plate as one geometry. */
function housingGeometry() {
  const { outerX: ox, outerZ: oz, wall, floor, bayTop, topPlate } = HOUSE
  const top = topPlate[0]
  return merge([
    box([-ox, ox], [0, floor], [-oz, oz]),
    box([-ox, ox], [floor, top], [oz - wall, oz]),
    box([-ox, ox], [floor, top], [-oz, -oz + wall]),
    box([-ox, -ox + wall], [floor, top], [-oz + wall, oz - wall]),
    box([ox - wall, ox], [bayTop, top], [-oz + wall, oz - wall]),
    box([-ox, ox], topPlate, [-oz, oz]),
  ])
}

function basketShellGeometry() {
  const { halfX: hx, halfZ: hz, floorY, wallThick: wt, wallTop, feet, arm, panel } = BASKET
  const parts = [
    box([-hx, -hx + wt], [floorY, wallTop], [-hz, hz]),
    box([hx - wt, hx], [floorY, wallTop], [-hz, hz]),
    box([-hx, hx], [floorY, wallTop], [hz - wt, hz]),
    box([-hx, hx], [floorY, wallTop], [-hz, -hz + wt]),
  ]
  for (const sx of [-1, 1])
    for (const sz of [-1, 1])
      parts.push(
        box(
          [sx * feet.x - feet.half, sx * feet.x + feet.half],
          [HOUSE.floor, floorY],
          [sz * feet.z - feet.half, sz * feet.z + feet.half],
        ),
      )
  for (const sz of [-1, 1])
    parts.push(box([hx, panel.x[0]], arm.y, [sz * arm.z - arm.w / 2, sz * arm.z + arm.w / 2]))
  return merge(parts)
}

function basketFrontGeometry() {
  const { panel, handle } = BASKET
  const parts = [box(panel.x, panel.y, [-panel.halfZ, panel.halfZ])]
  for (const sz of [-1, 1])
    parts.push(
      box(handle.stub.x, handle.stub.y, [
        sz * handle.stub.z - handle.stub.w / 2,
        sz * handle.stub.z + handle.stub.w / 2,
      ]),
    )
  parts.push(box(handle.bar.x, handle.bar.y, [-handle.bar.halfZ, handle.bar.halfZ]))
  return merge(parts)
}

/** The perforated basket floor: a plate in XZ with a grid of round holes. */
function basketFloorGeometry() {
  const { halfX: hx, halfZ: hz, floorY, floorThick, holes } = BASKET
  const shape = new THREE.Shape()
  shape.moveTo(-hx, -hz)
  shape.lineTo(hx, -hz)
  shape.lineTo(hx, hz)
  shape.lineTo(-hx, hz)
  shape.closePath()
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

  const mesh = (id: string, geo: THREE.BufferGeometry, role?: MaterialRole) => {
    const meta = partMeta(id)
    return looks.mesh(geo, role ?? meta.material, meta.group)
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
  const dialGeo = g(cylX(DIAL.r, DIAL.len, SEG.round))
  const pointerGeo = g(new THREE.BoxGeometry(DIAL.pointer.h, DIAL.pointer.len, DIAL.pointer.w))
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
  const bladeGeo = g(
    new THREE.BoxGeometry(b.len, b.thick, b.w).rotateX(b.pitch).translate(b.r0 + b.len / 2, 0, 0),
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
    mesh('basket', g(basketFrontGeometry()), 'case'),
  )
  root.add(def('basket', basket))

  // ---------- food: chips in an InstancedMesh, moves with the basket ----------
  const food = new THREE.Group()
  const foodGeo = g(new THREE.BoxGeometry(FOOD.len, FOOD.thick, FOOD.thick))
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
