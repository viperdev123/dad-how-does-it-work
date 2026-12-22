// Builds the rice cooker scene graph. All numbers come from spec.ts.
import * as THREE from 'three'
import { Brush, Evaluator, SUBTRACTION } from 'three-bvh-csg'
import { mergeGeometries, roundedBox, roundedBoxBetween } from '@/kit'
import type { LookSystem, MaterialRole } from '@/stage/looks'
import type { PartDef } from '../../types'
import { PART_TINT, partMeta } from './parts'
import {
  BIMETAL,
  BODY,
  CONTACTS,
  HEATER,
  LAMP,
  LEVER,
  LID,
  MAGNET_BODY,
  PLATE,
  POT,
  RELEASE_SPRING,
  RICE,
  SEG,
  SENSOR,
  STEAM,
  VENT,
  WATER,
} from './spec'

export interface RiceGrain {
  /** position in the bed: radius, angle, height share 0..1 */
  r: number
  a: number
  u: number
  /** tilt and yaw */
  rx: number
  ry: number
}

export interface CookerScene {
  root: THREE.Group
  parts: PartDef[]
  geometries: THREE.BufferGeometry[]
  looks: LookSystem
  lidPivot: THREE.Group
  ventCap: THREE.Mesh
  lever: THREE.Group
  magnet: THREE.Group
  leaf: THREE.Group
  releaseSpring: THREE.Group
  bimetal: THREE.Group
  water: THREE.Mesh
  riceBed: THREE.Mesh
  grains: THREE.InstancedMesh
  grainData: RiceGrain[]
  steam: THREE.InstancedMesh
  steamStart: { x: number; z: number; phase: number }[]
  heaterMaterial: THREE.MeshStandardMaterial
  ferriteMaterial: THREE.MeshStandardMaterial
  lampMaterial: THREE.MeshStandardMaterial
  riceMaterial: THREE.MeshStandardMaterial
}

type R2 = readonly [number, number]
type Pt = [number, number, number]

/** Seeded random numbers so every build looks the same. */
function seeded(seed: number) {
  let s = seed
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    return s / 4294967296
  }
}

/**
 * Round a profile: every vertex [x, y, radius] is replaced by a quadratic curve that starts and ends
 * `radius` away along the two edges (shortened if an edge is too short). Radius 0 keeps a sharp corner.
 */
export function roundedProfile(pts: readonly Pt[], seg = SEG.small): [number, number][] {
  const out: [number, number][] = []
  for (let i = 0; i < pts.length; i++) {
    const [x, y, r] = pts[i]
    if (i === 0 || i === pts.length - 1 || r <= 0) {
      out.push([x, y])
      continue
    }
    const [px, py] = pts[i - 1]
    const [nx, ny] = pts[i + 1]
    const lin = Math.hypot(x - px, y - py)
    const lout = Math.hypot(nx - x, ny - y)
    const ri = Math.min(r, lin / 2)
    const ro = Math.min(r, lout / 2)
    const ax = x + ((px - x) / lin) * ri
    const ay = y + ((py - y) / lin) * ri
    const bx = x + ((nx - x) / lout) * ro
    const by = y + ((ny - y) / lout) * ro
    for (let k = 0; k <= seg; k++) {
      const t = k / seg
      const m = 1 - t
      out.push([m * m * ax + 2 * m * t * x + t * t * bx, m * m * ay + 2 * m * t * y + t * t * by])
    }
  }
  return out
}

/** Revolve a (radius, height) profile about the Y axis. */
const latheY = (profile: readonly (readonly [number, number])[], seg = SEG.round) =>
  new THREE.LatheGeometry(
    profile.map(([r, y]) => new THREE.Vector2(r, y)),
    seg,
  )

const cut = (a: THREE.BufferGeometry, b: THREE.BufferGeometry) => {
  const A = new Brush(a)
  const B = new Brush(b)
  A.updateMatrixWorld()
  B.updateMatrixWorld()
  return new Evaluator().evaluate(A, B, SUBTRACTION).geometry
}

/** a spring coiled along −Y from y = 0 down to y = −height */
function helixGeometry(r: number, wire: number, turns: number, height: number) {
  const n = turns * SEG.arc
  const pts: THREE.Vector3[] = []
  for (let i = 0; i <= n; i++) {
    const k = i / n
    const a = k * turns * Math.PI * 2
    pts.push(new THREE.Vector3(r * Math.cos(a), -k * height, r * Math.sin(a)))
  }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n * 2, wire, SEG.tube / 2, false)
}

const boxBetween = (x: R2, y: R2, z: R2, r: number) =>
  roundedBoxBetween([...x], [...y], [...z], r, 2)

/** The dome of the lid at distance r from its axis (outer surface), for sitting things on it. */
export const domeY = (r: number) =>
  LID.lipH + (LID.dome - LID.lipH) * Math.sqrt(Math.max(0, 1 - (r / LID.rimR) ** 2))

function bodyGeometry() {
  const { outerR: R, innerR: Rin, height: H, floor, shelf, edgeR, rimR, cornerR } = BODY
  const shell = latheY(
    roundedProfile([
      [0, 0, 0],
      [R, 0, edgeR],
      [R, H, rimR],
      [Rin, H, rimR],
      [Rin, shelf.y, cornerR / 4],
      [shelf.r, shelf.y, cornerR / 4],
      [shelf.r, shelf.y - shelf.thick, cornerR / 4],
      [Rin, shelf.y - shelf.thick, cornerR / 4],
      [Rin, floor, cornerR],
      [0, floor, 0],
    ]),
  )
  const s = BODY.slot
  const slot = roundedBoxBetween(
    [...s.x],
    [...s.y],
    [-s.halfZ, s.halfZ],
    (s.y[1] - s.y[0]) / 2 - 1e-3,
    3,
  )
  const slotted = cut(shell, slot)
  shell.dispose()
  slot.dispose()
  const parts: THREE.BufferGeometry[] = [slotted]
  const b = BODY.bracket
  for (const sz of [-1, 1])
    parts.push(
      boxBetween(
        b.x,
        [floor, LEVER.pivot.y + LEVER.pin.r],
        [sz * b.z - b.thick / 2, sz * b.z + b.thick / 2],
        b.thick / 4,
      ),
    )
  const out = mergeGeometries(parts)
  for (const p of parts) p.dispose()
  return out
}

function potGeometry() {
  const { rBottom, rTop, wall, floorY, rimY, flangeR, flangeThick, fillet } = POT
  return latheY(
    roundedProfile([
      [0, floorY, 0],
      [rBottom, floorY, fillet],
      [rTop, rimY - flangeThick, 0],
      [flangeR, rimY - flangeThick, flangeThick / 3],
      [flangeR, rimY, flangeThick / 3],
      [rTop - wall, rimY, flangeThick / 4],
      [rBottom - wall, floorY + wall, fillet - wall],
      [0, floorY + wall, 0],
    ]),
  )
}

function lidGeometry() {
  const { rimR, lipH, dome, wall, centreX, barrel, handle } = LID
  const n = SEG.arc
  const pts: [number, number][] = [
    [rimR, 0],
    [rimR, lipH],
  ]
  for (let i = 1; i <= n; i++) {
    const a = (i / n) * (Math.PI / 2)
    pts.push([rimR * Math.cos(a), lipH + (dome - lipH) * Math.sin(a)])
  }
  for (let i = n; i >= 0; i--) {
    const a = (i / n) * (Math.PI / 2)
    pts.push([(rimR - wall) * Math.cos(a), lipH - wall + (dome - lipH) * Math.sin(a)])
  }
  pts.push([rimR - wall, 0], [rimR, 0])
  const shell = latheY(pts)
  const bore = new THREE.CylinderGeometry(VENT.boreR, VENT.boreR, dome, SEG.small).translate(
    VENT.x,
    dome / 2 + lipH,
    0,
  )
  const holed = cut(shell, bore)
  shell.dispose()
  bore.dispose()
  const parts: THREE.BufferGeometry[] = [holed]
  const hy = domeY(Math.abs(handle.x)) - handle.sink + handle.h / 2
  parts.push(roundedBox(handle.w, handle.h, handle.d, handle.h / 3, 3).translate(handle.x, hy, 0))
  parts.push(
    new THREE.CylinderGeometry(barrel.r, barrel.r, barrel.halfZ * 2, SEG.small)
      .rotateX(Math.PI / 2)
      .translate(-centreX, 0, 0),
  )
  const out = mergeGeometries(parts)
  for (const p of parts) p.dispose()
  return out
}

export function buildCooker(looks: LookSystem): CookerScene {
  const geometries: THREE.BufferGeometry[] = []
  const g = <G extends THREE.BufferGeometry>(geo: G): G => (geometries.push(geo), geo)
  const parts: PartDef[] = []

  const mesh = (id: string, geo: THREE.BufferGeometry, role?: MaterialRole, tint?: number) => {
    const meta = partMeta(id)
    return looks.mesh(geo, role ?? meta.material, meta.group, tint ?? PART_TINT[id])
  }
  /** several meshes of one part share one material */
  const shared = (id: string, tint?: number) => {
    const meta = partMeta(id)
    const mat = looks.material(meta.material, meta.group, tint ?? PART_TINT[id])
    return (geo: THREE.BufferGeometry) => {
      const m = new THREE.Mesh(geo, mat)
      looks.adopt(m)
      return m
    }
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
  const std = (m: THREE.Mesh) => m.material as THREE.MeshStandardMaterial

  const root = new THREE.Group()

  // ---------- body, pot ----------
  root.add(def('body', mesh('body', g(bodyGeometry()))))
  root.add(def('inner-pot', mesh('inner-pot', g(potGeometry()))))

  // ---------- lid (hinged at the back) and the steam vent ----------
  const lidPivot = new THREE.Group()
  lidPivot.position.set(LID.hinge.x, LID.hinge.y, 0)
  root.add(lidPivot)
  const lid = mesh('lid', g(lidGeometry()))
  lid.position.x = LID.centreX
  lidPivot.add(def('lid', lid))

  const ventMat = shared('steam-vent')
  const vent = new THREE.Group()
  vent.position.set(LID.centreX + VENT.x, 0, 0)
  vent.add(
    ventMat(
      g(
        latheY(
          roundedProfile(
            [
              [VENT.boreR, VENT.y[0], 0],
              [VENT.tubeR, VENT.y[0], 0],
              [VENT.tubeR, VENT.y[1], VENT.boreR / 3],
              [VENT.boreR, VENT.y[1], VENT.boreR / 3],
              [VENT.boreR, VENT.y[0], 0],
            ],
            SEG.tube / 2,
          ),
          SEG.small * 2,
        ),
      ),
    ),
  )
  const capY = VENT.y[1] + VENT.cap.gap
  const ventCap = ventMat(
    g(
      latheY(
        roundedProfile(
          [
            [0, capY, 0],
            [VENT.cap.r, capY, VENT.cap.h / 2],
            [VENT.cap.r, capY + VENT.cap.h, VENT.cap.h / 2],
            [0, capY + VENT.cap.h, 0],
          ],
          SEG.tube / 2,
        ),
        SEG.small * 2,
      ),
    ),
  )
  vent.add(ventCap)
  lidPivot.add(def('steam-vent', vent))

  // ---------- water, rice, steam ----------
  const water = mesh(
    'water',
    g(new THREE.CylinderGeometry(WATER.r, WATER.r, 1, SEG.round).translate(0, 0.5, 0)),
  )
  water.position.y = WATER.floorY
  root.add(def('water', water))

  const riceMat = shared('rice')
  const rice = new THREE.Group()
  const riceBed = riceMat(
    g(new THREE.CylinderGeometry(WATER.r, WATER.r, 1, SEG.round).translate(0, 0.5, 0)),
  )
  riceBed.position.y = WATER.floorY
  rice.add(riceBed)
  const grainGeo = g(new THREE.SphereGeometry(0.5, SEG.small / 2, SEG.small / 2))
  const grains = new THREE.InstancedMesh(grainGeo, riceBed.material, RICE.count)
  grains.frustumCulled = false
  looks.adopt(grains)
  const rnd = seeded(RICE.seed)
  const grainData: RiceGrain[] = []
  for (let i = 0; i < RICE.count; i++)
    grainData.push({
      r: RICE.spread * Math.sqrt(rnd()),
      a: rnd() * Math.PI * 2,
      u: rnd(),
      rx: (rnd() * 2 - 1) * RICE.tilt,
      ry: rnd() * Math.PI * 2,
    })
  rice.add(grains)
  root.add(def('rice', rice))

  const steamGeo = g(new THREE.SphereGeometry(STEAM.r, SEG.small / 2, SEG.small / 2))
  const steam = new THREE.InstancedMesh(
    steamGeo,
    looks.material(partMeta('steam').material, partMeta('steam').group),
    STEAM.count,
  )
  steam.frustumCulled = false
  looks.adopt(steam)
  const rs = seeded(STEAM.seed)
  const steamStart = Array.from({ length: STEAM.count }, (_, i) => {
    const a = rs() * Math.PI * 2
    const r = STEAM.spread * Math.sqrt(rs())
    return { x: r * Math.cos(a), z: r * Math.sin(a), phase: (i + rs()) / STEAM.count }
  })
  root.add(def('steam', steam))

  // ---------- heating plate and element ----------
  root.add(
    def(
      'heating-plate',
      mesh(
        'heating-plate',
        g(
          latheY(
            roundedProfile([
              [PLATE.holeR, PLATE.y[0], PLATE.edgeR / 2],
              [PLATE.r, PLATE.y[0], PLATE.edgeR],
              [PLATE.r, PLATE.y[1], PLATE.edgeR],
              [PLATE.holeR, PLATE.y[1], PLATE.edgeR / 2],
              [PLATE.holeR, PLATE.y[0], 0],
            ]),
          ),
        ),
      ),
    ),
  )
  const rings = HEATER.radii.map((r) =>
    new THREE.TorusGeometry(r, HEATER.tubeR, SEG.tube, SEG.ring)
      .rotateX(Math.PI / 2)
      .translate(0, HEATER.y, 0),
  )
  const heater = mesh('heater-element', g(mergeGeometries(rings)))
  for (const r of rings) r.dispose()
  root.add(def('heater-element', heater))

  // ---------- thermal sensor: spring-loaded cap, ferrite disc, magnet ----------
  const capProfile = roundedProfile(
    [
      [0, SENSOR.capY[0], 0],
      [SENSOR.collar.r, SENSOR.collar.y[0], SENSOR.collar.r / 10],
      [SENSOR.collar.r, SENSOR.collar.y[1], SENSOR.collar.r / 10],
      [SENSOR.capR, SENSOR.collar.y[1], 0],
      [SENSOR.capR, SENSOR.capY[1], SENSOR.capR / 3],
      [0, SENSOR.capY[1], 0],
    ],
    SEG.tube / 2,
  )
  root.add(def('thermal-sensor', mesh('thermal-sensor', g(latheY(capProfile, SEG.round)))))

  const sensorSpring = mesh(
    'sensor-spring',
    g(
      helixGeometry(
        SENSOR.spring.r,
        SENSOR.spring.wire,
        SENSOR.spring.turns,
        SENSOR.spring.y[1] - SENSOR.spring.y[0],
      ),
    ),
  )
  sensorSpring.position.y = SENSOR.spring.y[1]
  root.add(def('sensor-spring', sensorSpring))

  const ferriteH = SENSOR.ferrite.y[1] - SENSOR.ferrite.y[0]
  const ferrite = mesh(
    'ferrite-disc',
    g(new THREE.CylinderGeometry(SENSOR.ferrite.r, SENSOR.ferrite.r, ferriteH, SEG.round)),
  )
  ferrite.position.y = (SENSOR.ferrite.y[0] + SENSOR.ferrite.y[1]) / 2
  root.add(def('ferrite-disc', ferrite))

  // the magnet group is built in its latched position; the pose lowers it
  const magnetMat = shared('magnet')
  const magnet = new THREE.Group()
  const mTop = MAGNET_BODY.topLatched
  const mBottom = mTop - MAGNET_BODY.h
  const carrierTop = mBottom
  magnet.add(
    magnetMat(
      g(
        new THREE.CylinderGeometry(
          MAGNET_BODY.r,
          MAGNET_BODY.r,
          MAGNET_BODY.h,
          SEG.round,
        ).translate(0, (mTop + mBottom) / 2, 0),
      ),
    ),
    magnetMat(
      g(
        boxBetween(
          MAGNET_BODY.carrier.x,
          [carrierTop - MAGNET_BODY.carrier.thick, carrierTop],
          [-MAGNET_BODY.carrier.halfZ, MAGNET_BODY.carrier.halfZ],
          MAGNET_BODY.carrier.thick / 3,
        ),
      ),
    ),
  )
  root.add(def('magnet', magnet))

  const releaseSpring = new THREE.Group()
  releaseSpring.position.set(RELEASE_SPRING.x, RELEASE_SPRING.topY, 0)
  releaseSpring.add(
    mesh(
      'release-spring',
      g(
        helixGeometry(
          RELEASE_SPRING.r,
          RELEASE_SPRING.wire,
          RELEASE_SPRING.turns,
          RELEASE_SPRING.free,
        ),
      ),
    ),
  )
  root.add(def('release-spring', releaseSpring))

  // ---------- cook lever (pivots; the inner arm lifts the magnet) ----------
  const lever = new THREE.Group()
  lever.position.set(LEVER.pivot.x, LEVER.pivot.y, 0)
  const lp = [
    boxBetween(
      [-LEVER.inner, LEVER.outer],
      [-LEVER.thick / 2, LEVER.thick / 2],
      [-LEVER.halfZ, LEVER.halfZ],
      LEVER.thick / 3,
    ),
    boxBetween(
      LEVER.handle.x,
      [-LEVER.handle.thick / 2, LEVER.handle.thick / 2],
      [-LEVER.handle.halfZ, LEVER.handle.halfZ],
      LEVER.handle.thick / 2.5,
    ),
    new THREE.CylinderGeometry(LEVER.pin.r, LEVER.pin.r, LEVER.pin.halfZ * 2, SEG.small).rotateX(
      Math.PI / 2,
    ),
  ]
  lever.add(mesh('cook-lever', g(mergeGeometries(lp))))
  for (const p of lp) p.dispose()
  root.add(def('cook-lever', lever))

  // ---------- power contacts: fixed parts and a leaf that rides the magnet carrier ----------
  const contactMesh = shared('power-contacts')
  const contacts = new THREE.Group()
  const cb = CONTACTS.base
  const headGeo = (y: number) =>
    new THREE.CylinderGeometry(
      CONTACTS.head.r,
      CONTACTS.head.r,
      CONTACTS.head.h,
      SEG.small,
    ).translate(0, y, 0)
  const fixedTop = PLATE.y[0]
  const fixedParts = [
    boxBetween(cb.x, cb.y, [-cb.halfZ, cb.halfZ], cb.halfZ / 4),
    boxBetween(
      [CONTACTS.fixed.x - CONTACTS.bracketHalf, CONTACTS.fixed.x + CONTACTS.bracketHalf],
      [CONTACTS.fixed.headY + CONTACTS.head.h / 2, fixedTop],
      [-CONTACTS.bracketHalf, CONTACTS.bracketHalf],
      CONTACTS.bracketHalf / 4,
    ),
    headGeo(CONTACTS.fixed.headY).translate(CONTACTS.fixed.x, 0, 0),
  ]
  contacts.add(contactMesh(g(mergeGeometries(fixedParts))))
  for (const p of fixedParts) p.dispose()
  const leaf = new THREE.Group()
  leaf.position.set(CONTACTS.anchor.x, CONTACTS.anchor.y, 0)
  // leaf length: from the anchor to the contact x when the carrier is latched
  const leafTipY = carrierTop + CONTACTS.leafLift
  const leafLen = Math.hypot(CONTACTS.fixed.x - CONTACTS.anchor.x, leafTipY - CONTACTS.anchor.y)
  const leafParts = [
    boxBetween(
      [0, leafLen],
      [-CONTACTS.leaf.thick / 2, CONTACTS.leaf.thick / 2],
      [-CONTACTS.leaf.halfZ, CONTACTS.leaf.halfZ],
      CONTACTS.leaf.thick / 4,
    ),
    headGeo(CONTACTS.leaf.thick / 2 + CONTACTS.head.h / 2).translate(leafLen, 0, 0),
  ]
  leaf.add(contactMesh(g(mergeGeometries(leafParts))))
  for (const p of leafParts) p.dispose()
  contacts.add(leaf)
  root.add(def('power-contacts', contacts))

  // ---------- keep-warm bimetal (behind the plane) ----------
  const bimetal = new THREE.Group()
  bimetal.position.z = BIMETAL.z
  const bm = shared('warm-thermostat')
  const bb = BIMETAL.base
  const bp = BIMETAL.post
  const stripX = (bb.x[0] + bb.x[1]) / 2
  const bimParts = [
    boxBetween(bb.x, bb.y, [-bb.halfZ, bb.halfZ], bb.halfZ / 4),
    new THREE.CylinderGeometry(bp.r, bp.r, bp.y[1] - bp.y[0], SEG.small).translate(
      bp.x,
      (bp.y[0] + bp.y[1]) / 2,
      0,
    ),
  ]
  bimetal.add(bm(g(mergeGeometries(bimParts))))
  for (const p of bimParts) p.dispose()
  const strip = new THREE.Group()
  strip.position.set(stripX, bb.y[1], 0)
  strip.add(
    bm(
      g(
        boxBetween(
          [0, bp.x - stripX + bp.r],
          [0, BIMETAL.strip.thick],
          [-BIMETAL.strip.halfZ, BIMETAL.strip.halfZ],
          BIMETAL.strip.thick / 3,
        ),
      ),
    ),
  )
  bimetal.add(strip)
  root.add(def('warm-thermostat', bimetal))

  // ---------- lamp on the front wall ----------
  const lampGeo = g(new THREE.SphereGeometry(LAMP.r, SEG.small, SEG.small))
  lampGeo.scale(LAMP.squash, 1, 1)
  lampGeo.translate(BODY.outerR + LAMP.stick - LAMP.r * LAMP.squash, LAMP.y, 0)
  const lamp = mesh('warm-lamp', lampGeo)
  root.add(def('warm-lamp', lamp))

  return {
    root,
    parts,
    geometries,
    looks,
    lidPivot,
    ventCap,
    lever,
    magnet,
    leaf,
    releaseSpring,
    bimetal: strip,
    water,
    riceBed,
    grains,
    grainData,
    steam,
    steamStart,
    heaterMaterial: std(heater),
    ferriteMaterial: std(ferrite),
    lampMaterial: std(lamp),
    riceMaterial: riceBed.material as THREE.MeshStandardMaterial,
  }
}
