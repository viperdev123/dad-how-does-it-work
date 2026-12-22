// Builds the scooter CVT scene graph. All numbers come from spec.ts (millimetres, scaled by S).
// Every rotating assembly is an "axis group": it sits at the pulley's (x, z), is turned so that its
// local X axis points up (world Y), and holds a `spin` child that is rotated about local X.
import * as THREE from 'three'
import { bevelExtrude, cylX, filletPolyline, gearGeometry, latheX, roundedBoxBetween } from '@/kit'
import type { LookSystem, MaterialRole } from '@/stage/looks'
import type { PartDef } from '../../types'
import {
  beltGeom,
  beltAt,
  driveSlideOffset,
  drivenSlideOffset,
  newBeltPoint,
  TAN_FACE,
} from './model'
import { partMeta } from './parts'
import { BELT, CLUTCH, DRIVEN, FACES, GEARS, LAYOUT, ROLLER, S } from './spec'

/** a curve given by a function of u in 0..1 */
class ParamCurve extends THREE.Curve<THREE.Vector3> {
  constructor(private f: (u: number, target: THREE.Vector3) => THREE.Vector3) {
    super()
  }
  getPoint(u: number, target = new THREE.Vector3()) {
    return this.f(u, target)
  }
}

const SEG = 64
const SMALL = 16
const W = BELT.width
const t = TAN_FACE
const rr = ROLLER.r
const cosRamp = 1 / Math.sqrt(1 + ROLLER.tanRamp ** 2)

/** numbers worked out from the spec that both the build and the pose need (mm) */
const d0 = driveSlideOffset(BELT.driveMin)
const backDriveLoc = t * FACES.driveOut + FACES.backThick
const yBack0 = d0 + backDriveLoc
const yRamp0 = yBack0 + rr * (1 + 1 / cosRamp)
const rampTop = yRamp0 + LAYOUT.ramp.topGap - 2
export const DERIVED = {
  /** drive sliding face offset at launch and the rollers' rest height */
  driveSlide0: d0,
  rollerY0: yBack0 + rr,
  rampY0: yRamp0,
  crankTop: rampTop + LAYOUT.nut.h + 6,
  drivenSlide0: drivenSlideOffset(BELT.drivenAtLaunch),
  backDriven: -t * FACES.drivenOut - FACES.backThick,
  camK: 0, // set below
  holeBore: LAYOUT.collarDrivenR + LAYOUT.boreClear,
}
/** mm of axial travel per radian of the cam sleeve: radius × ramp slope */
DERIVED.camK = DRIVEN.camR * 1000 * DRIVEN.camTan

export interface Axis {
  outer: THREE.Group
  spin: THREE.Group
}
export interface CvtScene {
  root: THREE.Group
  parts: PartDef[]
  geometries: THREE.BufferGeometry[]
  drive: Axis
  driven: Axis
  shaft: Axis
  counter: Axis
  wheel: Axis
  driveSliding: THREE.Group
  drivenSliding: THREE.Group
  sleeve: THREE.Group
  rollers: THREE.InstancedMesh
  spring: THREE.Mesh
  springBase: number
  shoes: THREE.Group[]
  shoeMeshes: THREE.Mesh[][]
  clutchSpring: THREE.Mesh
  belt: { mesh: THREE.Mesh; geo: THREE.BufferGeometry; cogs: THREE.InstancedMesh; samples: number }
  gearPos: { a: [number, number]; b: [number, number]; w: [number, number] }
}

const sc = (pts: readonly (readonly [number, number])[]) =>
  pts.map(([r, x]) => [r * S, x * S] as [number, number])

/** Re-orient a geometry built with extrude axis Z and radial +X so its axis is X and radial +Y. */
const alongX = (geo: THREE.BufferGeometry) =>
  geo.applyMatrix4(new THREE.Matrix4().set(0, 0, 1, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1))

export function buildCvt(looks: LookSystem): CvtScene {
  const geometries: THREE.BufferGeometry[] = []
  const g = <G extends THREE.BufferGeometry>(geo: G): G => (geometries.push(geo), geo)
  const parts: PartDef[] = []

  const mesh = (id: string, geo: THREE.BufferGeometry, role?: MaterialRole, tint?: number) => {
    const meta = partMeta(id)
    return looks.mesh(geo, role ?? meta.material, meta.group, tint)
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
  const lathe = (pts: [number, number][], fillet = 1.2, seg = SEG) =>
    g(latheX(filletPolyline(sc(pts), fillet * S, 3), seg))
  const axis = (x: number, z: number): Axis => {
    const outer = new THREE.Group()
    outer.position.set(x * S, 0, z * S)
    outer.rotation.z = Math.PI / 2
    const spin = new THREE.Group()
    outer.add(spin)
    return { outer, spin }
  }
  /** radial ribs as one InstancedMesh: axial position x0..x1, radial rIn..rOut */
  const ribs = (
    id: string,
    count: number,
    rIn: number,
    rOut: number,
    width: number,
    x0: number,
    x1: number,
    role?: MaterialRole,
  ) => {
    const geo = g(new THREE.BoxGeometry(Math.abs(x1 - x0) * S, (rOut - rIn) * S, width * S))
    const meta = partMeta(id)
    const im = new THREE.InstancedMesh(
      geo,
      looks.material(role ?? meta.material, meta.group),
      count,
    )
    const o = new THREE.Object3D()
    for (let i = 0; i < count; i++) {
      const b = (i / count) * Math.PI * 2
      o.rotation.set(b, 0, 0)
      o.position.set(
        ((x0 + x1) / 2) * S,
        ((rIn + rOut) / 2) * S * Math.cos(b),
        ((rIn + rOut) / 2) * S * Math.sin(b),
      )
      o.updateMatrix()
      im.setMatrixAt(i, o.matrix)
    }
    looks.adopt(im)
    return im
  }

  const root = new THREE.Group()
  const C = BELT.centre
  const drive = axis(0, 0)
  const driven = axis(C, 0)
  const shaft = axis(C, 0)
  root.add(drive.outer, driven.outer, shaft.outer)

  // ---------------------------------------------------------------- drive pulley
  const crankR = LAYOUT.crank.r
  const crank = new THREE.Group()
  const crankLen = DERIVED.crankTop - LAYOUT.crank.bottom
  const crankMesh = mesh('crankshaft', g(cylX(crankR * S, crankLen * S, SMALL)))
  crankMesh.position.x = ((DERIVED.crankTop + LAYOUT.crank.bottom) / 2) * S
  const nutGeo = g(
    new THREE.CylinderGeometry(LAYOUT.nut.r * S, LAYOUT.nut.r * S, LAYOUT.nut.h * S, 6).rotateZ(
      Math.PI / 2,
    ),
  )
  const nut = mesh('crankshaft', nutGeo, 'chrome')
  nut.position.x = (rampTop + LAYOUT.nut.h / 2) * S
  const flange = mesh(
    'crankshaft',
    lathe(
      [
        [crankR, LAYOUT.crank.bottom],
        [crankR * 1.8, LAYOUT.crank.bottom],
        [crankR * 1.8, LAYOUT.crank.bottom + 6],
        [crankR, LAYOUT.crank.bottom + 6],
      ],
      0.8,
      SMALL * 2,
    ),
  )
  crank.add(crankMesh, nut, flange)
  drive.spin.add(def('crankshaft', crank))

  // fixed face: the solid below the cone surface, a tall collar for the sliding face and the ramp plate
  const fixSurf = (rho: number) => -W / 2 - t * (rho - FACES.driveRef)
  const fixBack = fixSurf(FACES.driveOut) - FACES.backThick
  const bore = crankR + 0.3
  const fixedFace = new THREE.Group()
  fixedFace.add(
    mesh(
      'drive-fixed-face',
      lathe([
        [bore, LAYOUT.driveHubBottom],
        [LAYOUT.driveHubR, LAYOUT.driveHubBottom],
        [LAYOUT.driveHubR, fixBack],
        [FACES.driveOut, fixBack],
        [FACES.driveOut, fixSurf(FACES.driveOut)],
        [FACES.driveIn, fixSurf(FACES.driveIn)],
        [LAYOUT.collarR, fixSurf(FACES.driveIn)],
        [LAYOUT.collarR, rampTop],
        [bore, rampTop],
        [bore, LAYOUT.driveHubBottom],
      ]),
    ),
  )
  const f = LAYOUT.fins
  fixedFace.add(
    ribs('drive-fixed-face', f.count, f.rIn, f.rOut, f.w, fixBack - f.h, fixBack, 'cast'),
  )
  drive.spin.add(def('drive-fixed-face', fixedFace))

  // sliding face: built with its surface at x = tan·ρ and moved by driveSlideOffset(r)
  const drvSlide = new THREE.Group()
  const slBore = LAYOUT.collarR + LAYOUT.boreClear
  drvSlide.add(
    mesh(
      'drive-sliding-face',
      lathe([
        [slBore, t * FACES.driveIn],
        [FACES.driveIn, t * FACES.driveIn],
        [FACES.driveOut, t * FACES.driveOut],
        [FACES.driveOut, backDriveLoc],
        [LAYOUT.boss.r, backDriveLoc],
        [LAYOUT.boss.r, backDriveLoc + LAYOUT.boss.len],
        [slBore, backDriveLoc + LAYOUT.boss.len],
        [slBore, t * FACES.driveIn],
      ]),
    ),
  )
  drvSlide.position.x = d0 * S
  drive.spin.add(def('drive-sliding-face', drvSlide))

  // ramp plate: a thin conical dish whose underside is the ramp the rollers climb
  const ramp = (rho: number) => yRamp0 - ROLLER.tanRamp * (rho - ROLLER.rho0)
  const rp = LAYOUT.ramp
  const rampPlate = mesh(
    'ramp-plate',
    lathe([
      [rp.bore, yRamp0 + ROLLER.tanRamp * (ROLLER.rho0 - rp.bore)],
      [ROLLER.rho0 - 4, ramp(ROLLER.rho0 - 4)],
      [rp.r, ramp(rp.r)],
      [rp.r, ramp(rp.r) + rp.topGap - 2],
      [ROLLER.rho0 - 4, ramp(ROLLER.rho0 - 4) + rp.topGap - 2],
      [rp.bore, rampTop],
      [rp.bore, yRamp0 + ROLLER.tanRamp * (ROLLER.rho0 - rp.bore)],
    ]),
  )
  drive.spin.add(def('ramp-plate', rampPlate))

  // centrifugal rollers (positions are set every frame)
  const rollerGeo = g(
    latheX(
      filletPolyline(
        sc([
          [0, -ROLLER.len / 2],
          [rr, -ROLLER.len / 2],
          [rr, ROLLER.len / 2],
          [0, ROLLER.len / 2],
        ]),
        1.4 * S,
        3,
      ),
      SMALL * 2,
    ).rotateY(Math.PI / 2),
  )
  const rollers = new THREE.InstancedMesh(
    rollerGeo,
    looks.material(partMeta('weight-rollers').material, partMeta('weight-rollers').group, 0xff7a1a),
    ROLLER.count,
  )
  looks.adopt(rollers)
  drive.spin.add(def('weight-rollers', rollers))

  // ---------------------------------------------------------------- driven pulley
  const dfSurf = (rho: number) => W / 2 + t * (rho - FACES.drivenRef)
  const dfBack = dfSurf(FACES.drivenOut) + FACES.backThick
  const hubTop = LAYOUT.carrier.y - LAYOUT.carrier.thick / 2
  const shR = LAYOUT.shaft.r
  const collarBottom = LAYOUT.retainerY - LAYOUT.retainerThick
  const dBore = shR + 1.2
  const drivenFixed = new THREE.Group()
  drivenFixed.add(
    mesh(
      'driven-fixed-face',
      lathe([
        [dBore, hubTop],
        [LAYOUT.driveHubR, hubTop],
        [LAYOUT.driveHubR, dfBack],
        [FACES.drivenOut, dfBack],
        [FACES.drivenOut, dfSurf(FACES.drivenOut)],
        [FACES.drivenIn, dfSurf(FACES.drivenIn)],
        [LAYOUT.collarDrivenR, dfSurf(FACES.drivenIn)],
        [LAYOUT.collarDrivenR, collarBottom],
        [dBore, collarBottom],
        [dBore, hubTop],
      ]),
    ),
  )
  drivenFixed.add(ribs('driven-fixed-face', 10, 28, 70, 2.4, dfBack, dfBack + 7, 'cast'))
  driven.spin.add(def('driven-fixed-face', drivenFixed))

  const drvnSlide = new THREE.Group()
  const dSurfLoc = (rho: number) => -t * rho
  const backV = DERIVED.backDriven
  const dsBore = DERIVED.holeBore
  drvnSlide.add(
    mesh(
      'driven-sliding-face',
      lathe([
        [dsBore, dSurfLoc(FACES.drivenIn)],
        [FACES.drivenIn, dSurfLoc(FACES.drivenIn)],
        [FACES.drivenOut, dSurfLoc(FACES.drivenOut)],
        [FACES.drivenOut, backV],
        [LAYOUT.boss.r, backV],
        [LAYOUT.boss.r, backV - LAYOUT.boss.len],
        [dsBore, backV - LAYOUT.boss.len],
        [dsBore, dSurfLoc(FACES.drivenIn)],
      ]),
    ),
  )
  drvnSlide.position.x = DERIVED.drivenSlide0 * S
  driven.spin.add(def('driven-sliding-face', drvnSlide))

  // torque spring: a helix of unit length along X, stretched to fit every frame
  const springBase = 100
  const helix = new ParamCurve((u, target) => {
    const a = u * Math.PI * 2 * LAYOUT.springTurns
    return target.set(
      u * springBase * S,
      Math.cos(a) * LAYOUT.springR * S,
      Math.sin(a) * LAYOUT.springR * S,
    )
  })
  const springGeo = g(
    new THREE.TubeGeometry(helix, LAYOUT.springTurns * 28, LAYOUT.springWire * S, 8),
  )
  const spring = new THREE.Mesh(springGeo, looks.material('steel', partMeta('torque-spring').group))
  driven.spin.add(def('torque-spring', spring))

  // helix cam: fixed retainer + pins, and the sleeve with its helical ribs that moves with the sliding face
  const cam = LAYOUT.cam
  const camGroup = new THREE.Group()
  const retainer = mesh(
    'helix-cam',
    lathe([
      [LAYOUT.collarDrivenR, LAYOUT.retainerY - LAYOUT.retainerThick],
      [LAYOUT.retainerR, LAYOUT.retainerY - LAYOUT.retainerThick],
      [LAYOUT.retainerR, LAYOUT.retainerY],
      [LAYOUT.collarDrivenR, LAYOUT.retainerY],
      [LAYOUT.collarDrivenR, LAYOUT.retainerY - LAYOUT.retainerThick],
    ]),
  )
  camGroup.add(retainer)
  const pinGeo = g(
    new THREE.CylinderGeometry(
      cam.pinR * S,
      cam.pinR * S,
      (cam.ribR + 2 - LAYOUT.collarDrivenR) * S,
      SMALL,
    ),
  )
  const sleeve = new THREE.Group()
  camGroup.add(sleeve)
  const sleeveLen = cam.sleeveLen
  const sleeveTop = backV - LAYOUT.boss.len
  const sleeveMesh = mesh(
    'helix-cam',
    lathe(
      [
        [dsBore, sleeveTop],
        [cam.sleeveR, sleeveTop],
        [cam.sleeveR, sleeveTop - sleeveLen],
        [dsBore, sleeveTop - sleeveLen],
        [dsBore, sleeveTop],
      ],
      0.6,
      SEG,
    ),
  )
  sleeve.add(sleeveMesh)
  const k = DERIVED.camK
  const xp = cam.pinY - DERIVED.drivenSlide0
  for (let j = 0; j < cam.pins; j++) {
    const phi = (j / cam.pins) * Math.PI * 2
    // pin on the hub, pointing out radially
    const pin = mesh('helix-cam', pinGeo, 'chrome')
    const rm = (LAYOUT.collarDrivenR + cam.ribR + 2) / 2
    pin.rotation.x = phi // the cylinder axis (Y) turns to the radial direction at azimuth phi
    pin.position.set(cam.pinY * S, rm * S * Math.cos(phi), rm * S * Math.sin(phi))
    camGroup.add(pin)
    // rib: x(φ) = xp + k (φ − phi), kept inside the sleeve
    const lo = (sleeveTop - sleeveLen + 4 - xp) / k
    const hi = (sleeveTop - 4 - xp) / k
    const curve = new ParamCurve((u, target) => {
      const dphi = lo + (hi - lo) * u
      const a = phi + dphi
      return target.set((xp + k * dphi) * S, Math.cos(a) * cam.ribR * S, Math.sin(a) * cam.ribR * S)
    })
    sleeve.add(mesh('helix-cam', g(new THREE.TubeGeometry(curve, 48, cam.ribWire * S, 8)), 'brass'))
  }
  driven.spin.add(def('helix-cam', camGroup))

  // clutch carrier, shoes, spring and drum
  const cr = LAYOUT.carrier
  const carrier = new THREE.Group()
  carrier.add(
    mesh(
      'clutch-carrier',
      lathe([
        [dBore, cr.y - cr.thick / 2],
        [cr.r, cr.y - cr.thick / 2],
        [cr.r, cr.y + cr.thick / 2],
        [dBore, cr.y + cr.thick / 2],
        [dBore, cr.y - cr.thick / 2],
      ]),
    ),
  )
  const pivTop = LAYOUT.shoeY + LAYOUT.shoeH / 2
  const pivBot = cr.y + cr.thick / 2
  const pivotGeo = g(cylX(3 * S, (pivTop - pivBot) * S, SMALL))
  for (let i = 0; i < CLUTCH.shoes; i++) {
    const b = (i / CLUTCH.shoes) * Math.PI * 2 + (LAYOUT.shoeSpanDeg * Math.PI) / 360 - 0.15
    const pv = mesh('clutch-carrier', pivotGeo, 'chrome')
    pv.position.set(
      ((pivTop + pivBot) / 2) * S,
      (LAYOUT.shoeIn + 3) * S * Math.cos(b),
      (LAYOUT.shoeIn + 3) * S * Math.sin(b),
    )
    carrier.add(pv)
  }
  driven.spin.add(def('clutch-carrier', carrier))

  const span = (LAYOUT.shoeSpanDeg * Math.PI) / 180
  const sector = (r1: number, r2: number, h: number) => {
    const s = new THREE.Shape()
    s.absarc(0, 0, r2 * S, -span / 2, span / 2, false)
    s.absarc(0, 0, r1 * S, span / 2, -span / 2, true)
    s.closePath()
    return g(alongX(bevelExtrude(s, h * S, 0.8 * S)))
  }
  const backingGeo = sector(LAYOUT.shoeIn, LAYOUT.liningIn, LAYOUT.shoeH)
  const liningGeo = sector(LAYOUT.liningIn, LAYOUT.shoeOut, LAYOUT.liningH)
  const shoesGroup = new THREE.Group()
  const shoes: THREE.Group[] = []
  const shoeMeshes: THREE.Mesh[][] = []
  for (let i = 0; i < CLUTCH.shoes; i++) {
    const grp = new THREE.Group()
    grp.rotation.x = (i / CLUTCH.shoes) * Math.PI * 2
    const back = mesh('clutch-shoes', backingGeo, 'dark')
    back.position.x = LAYOUT.shoeY * S
    const lin = mesh('clutch-shoes', liningGeo)
    lin.position.x = (LAYOUT.shoeY - (LAYOUT.shoeH - LAYOUT.liningH) / 2) * S
    grp.add(back, lin)
    shoesGroup.add(grp)
    shoes.push(grp)
    shoeMeshes.push([back, lin])
  }
  driven.spin.add(def('clutch-shoes', shoesGroup))

  const ringR = LAYOUT.liningIn + LAYOUT.springRing.wire + 0.3
  const clutchSpring = mesh(
    'clutch-spring',
    g(new THREE.TorusGeometry(ringR * S, LAYOUT.springRing.wire * S, 8, 64).rotateY(Math.PI / 2)),
  )
  clutchSpring.position.x =
    (LAYOUT.shoeY - LAYOUT.shoeH / 2 + LAYOUT.liningH + LAYOUT.springRing.wire) * S
  driven.spin.add(def('clutch-spring', clutchSpring))

  const dr = LAYOUT.drum
  const drumTop = dr.y1 + 6
  shaft.spin.add(
    def(
      'clutch-drum',
      mesh(
        'clutch-drum',
        lathe([
          [dr.rIn, dr.y0],
          [dr.rIn + dr.wall, dr.y0],
          [dr.rIn + dr.wall, dr.y1 - 2],
          [dr.rIn + dr.wall - 3, dr.y1],
          [22, dr.y1],
          [19, drumTop],
          [shR + 0.2, drumTop],
          [shR + 0.2, dr.y1 - dr.capThick],
          [dr.rIn, dr.y1 - dr.capThick],
          [dr.rIn, dr.y0],
        ]),
      ),
    ),
  )

  // ---------------------------------------------------------------- driven shaft and reduction gears
  const shaftLen = LAYOUT.shaft.top - LAYOUT.shaft.bottom
  const shaftMesh = mesh('driven-shaft', g(cylX(shR * S, shaftLen * S, SMALL)))
  shaftMesh.position.x = ((LAYOUT.shaft.top + LAYOUT.shaft.bottom) / 2) * S
  const topNut = mesh(
    'driven-shaft',
    g(new THREE.CylinderGeometry(15 * S, 15 * S, 8 * S, 6).rotateZ(Math.PI / 2)),
    'chrome',
  )
  topNut.position.x = (drumTop + 4) * S
  const shaftGroup = new THREE.Group()
  shaftGroup.add(shaftMesh, topNut)
  shaft.spin.add(def('driven-shaft', shaftGroup))

  const m = GEARS.module * S
  const gw = GEARS.width * S
  const gear = (z: number, boreMm: number) =>
    g(
      gearGeometry({
        teeth: z,
        module: m,
        width: gw,
        bore: boreMm * S,
        holes: z >= 30 ? 5 : 0,
      }),
    )
  const pinion1 = mesh('reduction-pinion', gear(GEARS.z1, shR))
  pinion1.position.x = GEARS.y1 * S
  shaft.spin.add(def('reduction-pinion', pinion1))

  const pitch = (z: number) => (z * GEARS.module) / 2
  const a1 = (GEARS.angle1Deg * Math.PI) / 180
  const a2 = (GEARS.angle2Deg * Math.PI) / 180
  const d1 = pitch(GEARS.z1) + pitch(GEARS.z2)
  const d2 = pitch(GEARS.z3) + pitch(GEARS.z4)
  const posB: [number, number] = [C + d1 * Math.cos(a1), d1 * Math.sin(a1)]
  const posW: [number, number] = [posB[0] + d2 * Math.cos(a2), posB[1] + d2 * Math.sin(a2)]
  const counter = axis(posB[0], posB[1])
  const wheel = axis(posW[0], posW[1])
  root.add(counter.outer, wheel.outer)

  const csR = 8
  const cs = mesh('countershaft', g(cylX(csR * S, (GEARS.y1 + 12 - (GEARS.y2 - 12)) * S, SMALL)))
  cs.position.x = ((GEARS.y1 + 12 + GEARS.y2 - 12) / 2) * S
  counter.spin.add(def('countershaft', cs))
  const gear2 = mesh('counter-gear', gear(GEARS.z2, csR))
  gear2.position.x = GEARS.y1 * S
  counter.spin.add(def('counter-gear', gear2))
  const gear3 = mesh('counter-pinion', gear(GEARS.z3, csR))
  gear3.position.x = GEARS.y2 * S
  counter.spin.add(def('counter-pinion', gear3))

  const axR = 9
  const hubY = LAYOUT.wheelHub.y
  const axTop = GEARS.y2 + 12
  const ax = mesh('wheel-axle', g(cylX(axR * S, (axTop - hubY) * S, SMALL)))
  ax.position.x = ((axTop + hubY) / 2) * S
  wheel.spin.add(def('wheel-axle', ax))
  const gear4 = mesh('wheel-gear', gear(GEARS.z4, axR))
  gear4.position.x = GEARS.y2 * S
  wheel.spin.add(def('wheel-gear', gear4))
  const wh = LAYOUT.wheelHub
  const hubGroup = new THREE.Group()
  hubGroup.add(
    mesh(
      'wheel-hub',
      lathe([
        [axR, hubY - wh.thick / 2],
        [wh.r, hubY - wh.thick / 2],
        [wh.r, hubY + wh.thick / 2 - 4],
        [wh.r - 8, hubY + wh.thick / 2],
        [axR + 6, hubY + wh.thick / 2],
        [axR, hubY + wh.thick / 2],
        [axR, hubY - wh.thick / 2],
      ]),
    ),
  )
  const studGeo = g(cylX(3 * S, 12 * S, SMALL))
  const studs = new THREE.InstancedMesh(
    studGeo,
    looks.material('shaft', partMeta('wheel-hub').group),
    wh.studs,
  )
  const o = new THREE.Object3D()
  for (let i = 0; i < wh.studs; i++) {
    const b = (i / wh.studs) * Math.PI * 2
    o.position.set(
      (hubY - wh.thick / 2 - 4) * S,
      wh.studR * S * Math.cos(b),
      wh.studR * S * Math.sin(b),
    )
    o.updateMatrix()
    studs.setMatrixAt(i, o.matrix)
  }
  looks.adopt(studs)
  hubGroup.add(studs)
  wheel.spin.add(def('wheel-hub', hubGroup))

  // ---------------------------------------------------------------- cases
  const rA = LAYOUT.coverRadiusDrive
  const rB = LAYOUT.coverRadiusDriven
  const outline = (ra: number, rb: number, n = 120) => {
    const gm = beltGeom(ra, rb)
    const p = newBeltPoint()
    const pts: THREE.Vector2[] = []
    for (let i = 0; i < n; i++) {
      beltAt(gm, (i / n) * gm.length, p)
      pts.push(new THREE.Vector2(p.x * S, p.z * S))
    }
    return pts
  }
  const flatY = (geo: THREE.BufferGeometry, y0: number, y1: number) => {
    // extrusion along Z → along Y, spanning y0..y1
    geo.rotateX(-Math.PI / 2)
    geo.translate(0, ((y0 + y1) / 2) * S, 0)
    return geo
  }
  const wallShape = new THREE.Shape(outline(rA, rB))
  wallShape.holes.push(
    new THREE.Path(outline(rA - LAYOUT.coverWall, rB - LAYOUT.coverWall).reverse()),
  )
  const lidT = LAYOUT.coverWall + 1
  const cover = new THREE.Group()
  cover.add(
    mesh(
      'cvt-cover',
      g(
        flatY(
          bevelExtrude(wallShape, (LAYOUT.coverTop - LAYOUT.floorTop - lidT) * S, 0.8 * S),
          LAYOUT.floorTop,
          LAYOUT.coverTop - lidT,
        ),
      ),
    ),
    mesh(
      'cvt-cover',
      g(
        flatY(
          bevelExtrude(new THREE.Shape(outline(rA, rB)), lidT * S, 0.8 * S),
          LAYOUT.coverTop - lidT,
          LAYOUT.coverTop,
        ),
      ),
    ),
  )
  root.add(def('cvt-cover', cover))

  const crankcase = new THREE.Group()
  crankcase.add(
    mesh(
      'crankcase',
      g(
        flatY(
          bevelExtrude(new THREE.Shape(outline(rA, rB)), LAYOUT.floorThick * S, 0.8 * S),
          LAYOUT.floorTop - LAYOUT.floorThick,
          LAYOUT.floorTop,
        ),
      ),
    ),
    mesh(
      'crankcase',
      g(
        roundedBoxBetween(
          [-LAYOUT.coverRadiusDrive * S, LAYOUT.coverRadiusDrive * S],
          [(LAYOUT.floorTop - 44) * S, LAYOUT.crankcaseTop * S],
          [-LAYOUT.coverRadiusDrive * S, LAYOUT.coverRadiusDrive * S],
          3 * S,
        ),
      ),
    ),
  )
  root.add(def('crankcase', crankcase))

  const pad = LAYOUT.gearCasePad
  const tip = (z: number) => (z * GEARS.module) / 2 + GEARS.module
  const xs = [
    C - tip(GEARS.z1),
    posB[0] - tip(GEARS.z2),
    posW[0] - tip(GEARS.z4),
    posW[0] + tip(GEARS.z4),
  ]
  const zs = [
    -tip(GEARS.z1),
    posB[1] - tip(GEARS.z2),
    posW[1] - tip(GEARS.z4),
    posW[1] + tip(GEARS.z4),
    tip(GEARS.z1),
  ]
  const gearCase = mesh(
    'gear-case',
    g(
      roundedBoxBetween(
        [(Math.min(...xs) - pad) * S, (Math.max(...xs) + pad) * S],
        [LAYOUT.gearCaseBottom * S, LAYOUT.gearCaseTop * S],
        [(Math.min(...zs) - pad) * S, (Math.max(...zs) + pad) * S],
        4 * S,
      ),
    ),
  )
  root.add(def('gear-case', gearCase))

  // ---------------------------------------------------------------- belt (vertices are rewritten every frame)
  const N = 144
  const geo = g(new THREE.BufferGeometry())
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 8 * 3), 3))
  geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(N * 8 * 3), 3))
  const idx: number[] = []
  for (let i = 0; i < N; i++) {
    const j = (i + 1) % N
    for (let fc = 0; fc < 4; fc++) {
      const a = 8 * i + 2 * fc
      const b = a + 1
      const c = 8 * j + 2 * fc + 1
      const d = 8 * j + 2 * fc
      idx.push(a, b, c, a, c, d)
    }
  }
  geo.setIndex(idx)
  const beltMat = looks.material('rubber', partMeta('drive-belt').group, 0x3b4149)
  const beltMesh = new THREE.Mesh(geo, beltMat)
  beltMesh.frustumCulled = false
  const cogGeo = g(
    new THREE.BoxGeometry(BELT.cogLen * S, (W - t * BELT.thick - 3) * S, BELT.cogH * S),
  )
  const cogs = new THREE.InstancedMesh(
    cogGeo,
    looks.material('rubber', partMeta('drive-belt').group, 0x2a2e34),
    BELT.cogs,
  )
  cogs.frustumCulled = false
  looks.adopt(cogs)
  const beltGroup = new THREE.Group()
  beltGroup.add(beltMesh, cogs)
  root.add(def('drive-belt', beltGroup))

  return {
    root,
    parts,
    geometries,
    drive,
    driven,
    shaft,
    counter,
    wheel,
    driveSliding: drvSlide,
    drivenSliding: drvnSlide,
    sleeve,
    rollers,
    spring,
    springBase,
    shoes,
    shoeMeshes,
    clutchSpring,
    belt: { mesh: beltMesh, geo, cogs, samples: N },
    gearPos: { a: [C, 0], b: posB, w: posW },
  }
}
