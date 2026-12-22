// Builds the fan scene graph. All numbers come from spec.ts.
import * as THREE from 'three'
import { cylX, gearGeometry, latheX, ringX, roundedBox, roundedBoxBetween } from '@/kit'
import type { LookSystem, MaterialRole } from '@/stage/looks'
import type { PartDef } from '../../types'
import { PART_TINT, partMeta } from './parts'
import { DIMS, DOME, HEAD_Y, OSC, OUT_Z, PHYS, WHEEL_Z, domeX } from './spec'

const { segments: seg } = DIMS
const TAU = Math.PI * 2

export interface FanScene {
  root: THREE.Group
  parts: PartDef[]
  geometries: THREE.BufferGeometry[]
  /** materials that are not made by the look system (the air streaks) */
  extraMaterials: THREE.Material[]
  /** turns about the vertical swivel axis (oscillation) */
  swivel: THREE.Group
  /** turns about the tilt hinge, inside the swivel */
  tilt: THREE.Group
  /** spins about X: rotor, shaft, worm, hub and blades */
  spin: THREE.Group
  wormWheel: THREE.Mesh
  pinion: THREE.Mesh
  clutchKnob: THREE.Group
  outputGear: THREE.Group
  crankArm: THREE.Group
  rod: THREE.Mesh
  dial: THREE.Group
  /** the point of the crank pin where the rod is attached (follows the crank) */
  pinMarker: THREE.Object3D
  /** where the rod's far end is fixed to the stand, world space */
  anchorWorld: THREE.Vector3
  coilMaterial: THREE.MeshStandardMaterial
  streaks: { mesh: THREE.InstancedMesh; r: number[]; a: number[]; s: number[] }
}

/** Box from min/max corners. */
const box = (x: [number, number], y: [number, number], z: [number, number]) => {
  const geo = new THREE.BoxGeometry(x[1] - x[0], y[1] - y[0], z[1] - z[0])
  geo.translate((x[0] + x[1]) / 2, (y[0] + y[1]) / 2, (z[0] + z[1]) / 2)
  return geo
}
/** Cylinder along Y between two heights. */
const cylY = (r: number, y0: number, y1: number, s: number = seg.round) =>
  new THREE.CylinderGeometry(r, r, y1 - y0, s).translate(0, (y0 + y1) / 2, 0)
/** Torus whose axis is X. */
const torusX = (r: number, tube: number) =>
  new THREE.TorusGeometry(r, tube, seg.tube, seg.ring * 2).rotateY(Math.PI / 2)
/** Spur gear whose axis is Y, centred on the origin. Tooth 0 points to −Z. */
export const gearY = (teeth: number, width: number) =>
  gearGeometry({
    teeth,
    module: DIMS.gear.module,
    width,
    bore: DIMS.gear.bore,
  }).rotateZ(Math.PI / 2)

/** One blade, pointing along +Y, pitched so that spinning about +X pushes air towards +X. */
export function bladeGeometry(): THREE.BufferGeometry {
  const b = DIMS.blades
  const half = (t: number) => {
    const w = b.rootW + (b.maxW - b.rootW) * (1 - (1 - t) ** 2)
    const round = t > 0.8 ? Math.sqrt(Math.max(0, 1 - ((t - 0.8) / 0.2) ** 2)) : 1
    return (w / 2) * round
  }
  const radius = (t: number) => b.r0 + (b.R - b.r0) * t
  const pts: THREE.Vector2[] = []
  for (let i = 0; i <= b.samples; i++)
    pts.push(new THREE.Vector2(-half(i / b.samples), radius(i / b.samples)))
  for (let i = b.samples - 1; i >= 0; i--)
    pts.push(new THREE.Vector2(half(i / b.samples), radius(i / b.samples)))
  const geo = new THREE.ExtrudeGeometry(new THREE.Shape(pts), {
    depth: b.thick,
    bevelEnabled: true,
    bevelThickness: b.thick * 0.4,
    bevelSize: b.thick * 0.4,
    bevelOffset: -b.thick * 0.4,
    bevelSegments: 2,
    curveSegments: 8,
  })
  geo.translate(0, 0, -b.thick / 2)
  // chord → −Z, thickness → X; then lean the chord so the trailing edge (−Z) moves to +X
  geo.rotateY(Math.PI / 2)
  geo.rotateY(-(PHYS.bladePitchDeg * Math.PI) / 180)
  return geo
}

class Helix extends THREE.Curve<THREE.Vector3> {
  constructor(
    private r: number,
    private len: number,
    private turns: number,
  ) {
    super()
  }
  getPoint(t: number, target = new THREE.Vector3()) {
    const a = t * this.turns * TAU
    return target.set(-this.len / 2 + t * this.len, this.r * Math.cos(a), this.r * Math.sin(a))
  }
}

export function buildFan(looks: LookSystem): FanScene {
  const geometries: THREE.BufferGeometry[] = []
  const g = <G extends THREE.BufferGeometry>(geo: G): G => (geometries.push(geo), geo)
  const parts: PartDef[] = []
  const extraMaterials: THREE.Material[] = []

  const mesh = (id: string, geo: THREE.BufferGeometry, role?: MaterialRole) => {
    const meta = partMeta(id)
    return looks.mesh(geo, role ?? meta.material, meta.group, PART_TINT[id])
  }
  /** an InstancedMesh with the part's material (or another role) */
  const instanced = (id: string, geo: THREE.BufferGeometry, count: number, role?: MaterialRole) => {
    const meta = partMeta(id)
    const mat = looks.material(role ?? meta.material, meta.group)
    const im = new THREE.InstancedMesh(geo, mat, count)
    looks.adopt(im)
    return im
  }
  const def = <O extends THREE.Object3D>(id: string, object: O) => {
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
  const d = new THREE.Object3D()
  /** place instance i around the X axis at radius rc, turned by angle a */
  const radial = (im: THREE.InstancedMesh, i: number, x: number, rc: number, a: number) => {
    d.position.set(x, rc * Math.cos(a), rc * Math.sin(a))
    d.rotation.set(a, 0, 0)
    d.updateMatrix()
    im.setMatrixAt(i, d.matrix)
  }

  const root = new THREE.Group()
  const swivel = new THREE.Group()
  swivel.position.y = HEAD_Y
  const tilt = new THREE.Group()
  tilt.position.y = DIMS.neck.hingeY
  // head coordinates are measured from the swivel axis and the motor axis, so lift them back up
  const head = new THREE.Group()
  head.position.y = -DIMS.neck.hingeY
  tilt.add(head)
  swivel.add(tilt)
  root.add(swivel)
  const spin = new THREE.Group()
  head.add(spin)

  // ---------- the stand ----------
  const { base, dial: dl, pole, anchor, neck } = DIMS
  const baseGroup = new THREE.Group()
  baseGroup.add(
    mesh(
      'base',
      g(
        new THREE.LatheGeometry(
          base.profile.map(([r, y]) => new THREE.Vector2(r, y)),
          seg.round,
        ),
      ),
    ),
  )
  root.add(def('base', baseGroup))

  const poleMesh = mesh('pole', g(cylY(pole.r, pole.y0, pole.top, seg.small * 2)))
  root.add(def('pole', poleMesh))

  const dial = new THREE.Group()
  dial.position.set(dl.x, dl.y, dl.z)
  dial.add(mesh('speed-switch', g(cylY(dl.r, -dl.h / 2, dl.h / 2, seg.round))))
  const pointer = mesh(
    'speed-switch',
    g(roundedBox(dl.pointer[0], dl.pointer[1], dl.pointer[2], 0.02, 2)),
    'dark',
  )
  pointer.position.set(0, dl.h / 2 + dl.pointer[1] / 2, dl.r - dl.pointer[2] / 2 - 0.04)
  dial.add(pointer)
  root.add(def('speed-switch', dial))

  const anchorGroup = new THREE.Group()
  const plate = mesh(
    'anchor-post',
    g(cylY(anchor.plateR, anchor.plateTopY - anchor.plateH, anchor.plateTopY)),
  )
  plate.position.y = HEAD_Y
  const post = mesh('anchor-post', g(cylY(anchor.postR, anchor.plateTopY, anchor.topY, seg.small)))
  post.position.set(OSC.ax, HEAD_Y, OSC.az)
  anchorGroup.add(plate, post)
  root.add(def('anchor-post', anchorGroup))
  const anchorWorld = new THREE.Vector3(OSC.ax, HEAD_Y + DIMS.crank.pinY, OSC.az)

  const neckGroup = new THREE.Group()
  neckGroup.add(
    mesh('neck-bracket', g(cylY(neck.sleeve.r, neck.sleeve.y[0], neck.sleeve.y[1], seg.round))),
    mesh(
      'neck-bracket',
      g(box([-neck.tongue.x, neck.tongue.x], neck.tongue.y, [-neck.tongue.z, neck.tongue.z])),
    ),
  )
  const barrel = mesh(
    'neck-bracket',
    g(
      new THREE.CylinderGeometry(neck.barrel.r, neck.barrel.r, neck.barrel.len, seg.small).rotateX(
        Math.PI / 2,
      ),
    ),
  )
  barrel.position.y = neck.hingeY
  neckGroup.add(barrel)
  swivel.add(def('neck-bracket', neckGroup))
  const tiltKnob = mesh(
    'tilt-knob',
    g(
      new THREE.CylinderGeometry(neck.knob.r, neck.knob.r, neck.knob.w, seg.small * 2).rotateX(
        Math.PI / 2,
      ),
    ),
  )
  tiltKnob.position.set(0, neck.hingeY, neck.knob.z + neck.knob.w / 2)
  swivel.add(def('tilt-knob', tiltKnob))

  // ---------- the motor (head frame) ----------
  const { motor, stator, coils, rotor, shaft } = DIMS
  const [mx0, mx1] = motor.x
  const hole = motor.hole
  const out = motor.ro
  const inn = motor.ro - motor.wall
  const bev = motor.bevel
  const can = latheX(
    [
      [hole, mx0],
      [out - bev, mx0],
      [out, mx0 + bev],
      [out, mx1 - bev],
      [out - bev, mx1],
      [hole, mx1],
      [hole, mx1 - motor.wall],
      [inn - bev, mx1 - motor.wall],
      [inn, mx1 - motor.wall - bev],
      [inn, mx0 + motor.wall + bev],
      [inn - bev, mx0 + motor.wall],
      [hole, mx0 + motor.wall],
      [hole, mx0],
    ],
    seg.round,
  )
  const housing = new THREE.Group()
  housing.add(mesh('motor-housing', g(can)))
  head.add(def('motor-housing', housing))

  const statorGroup = new THREE.Group()
  const ring = mesh('stator', g(ringX(stator.ri, stator.ro, stator.len, seg.round)))
  ring.position.x = stator.cx
  statorGroup.add(ring)
  head.add(def('stator', statorGroup))

  const coilMesh = instanced(
    'stator-coils',
    g(new THREE.BoxGeometry(coils.len, coils.rOut - coils.rIn, coils.wide)),
    coils.count,
  )
  for (let i = 0; i < coils.count; i++)
    radial(
      coilMesh,
      i,
      stator.cx,
      (coils.rIn + coils.rOut) / 2,
      coils.firstAngle + (i * TAU) / coils.count,
    )
  head.add(def('stator-coils', coilMesh))
  const coilMaterial = coilMesh.material as THREE.MeshStandardMaterial

  const rotorGroup = new THREE.Group()
  const core = mesh('rotor', g(cylX(rotor.r, rotor.len, seg.round)))
  core.position.x = rotor.cx
  const bars = instanced(
    'rotor',
    g(new THREE.BoxGeometry(rotor.len + 0.08, rotor.bar, rotor.bar)),
    rotor.bars,
    'brass',
  )
  for (let i = 0; i < rotor.bars; i++) radial(bars, i, rotor.cx, rotor.r, (i * TAU) / rotor.bars)
  rotorGroup.add(core, bars)
  spin.add(def('rotor', rotorGroup))

  const shaftMesh = mesh('motor-shaft', g(cylX(shaft.r, shaft.x[1] - shaft.x[0], seg.small)))
  shaftMesh.position.x = (shaft.x[0] + shaft.x[1]) / 2
  spin.add(def('motor-shaft', shaftMesh))

  // ---------- blades, hub, guard ----------
  const { hub, blades, guard } = DIMS
  const hubGroup = new THREE.Group()
  const hubBody = mesh('blade-hub', g(cylX(hub.r, hub.x[1] - hub.x[0], seg.round)))
  hubBody.position.x = (hub.x[0] + hub.x[1]) / 2
  const nose = mesh(
    'blade-hub',
    g(new THREE.ConeGeometry(hub.r, hub.noseLen, seg.round).rotateZ(-Math.PI / 2)),
  )
  nose.position.x = hub.x[1] + hub.noseLen / 2
  hubGroup.add(hubBody, nose)
  spin.add(def('blade-hub', hubGroup))

  const bladeGroup = new THREE.Group()
  const bladeGeo = g(bladeGeometry())
  // one material for the whole propeller, so the blades highlight together
  const bladeMat = looks.material(partMeta('fan-blades').material, partMeta('fan-blades').group)
  for (let i = 0; i < blades.count; i++) {
    const blade = new THREE.Mesh(bladeGeo, bladeMat)
    blade.position.x = blades.x
    blade.rotation.x = (i * TAU) / blades.count
    looks.adopt(blade)
    bladeGroup.add(blade)
  }
  spin.add(def('fan-blades', bladeGroup))

  // guard: a flat rear grille, a domed front grille and the shell between them (the dome is a sphere cap)
  const rearGuard = new THREE.Group()
  const frontGuard = new THREE.Group()
  const wireLen = guard.R - guard.bossR
  const spokes = instanced(
    'rear-guard',
    g(new THREE.CylinderGeometry(guard.wire, guard.wire, wireLen, 6)),
    guard.spokes,
  )
  for (let i = 0; i < guard.spokes; i++)
    radial(spokes, i, guard.rearX, guard.bossR + wireLen / 2, (i * TAU) / guard.spokes)
  rearGuard.add(spokes)
  for (const r of guard.rearRings) {
    const t = mesh('rear-guard', g(torusX(r, guard.wire)))
    t.position.x = guard.rearX
    rearGuard.add(t)
  }
  const rearRim = mesh('rear-guard', g(torusX(guard.R, guard.wire * 1.6)))
  rearRim.position.x = guard.rearX
  const boss = mesh('rear-guard', g(ringX(shaft.r + 0.04, guard.bossR, 0.1, seg.round)))
  boss.position.x = guard.rearX
  const collarLen = guard.rearX - motor.x[1]
  const collar = mesh(
    'rear-guard',
    g(ringX(guard.collarR - 0.04, guard.collarR, collarLen, seg.round)),
  )
  collar.position.x = motor.x[1] + collarLen / 2
  const shellLen = guard.rimX - guard.rearX
  const shell = mesh(
    'rear-guard',
    g(ringX(guard.R - guard.shellT, guard.R, shellLen, seg.ring * 2)),
  )
  shell.position.x = (guard.rimX + guard.rearX) / 2
  rearGuard.add(rearRim, boss, collar, shell)
  head.add(def('rear-guard', rearGuard))

  // front wire: follows the dome from the tip to the rim, in the XY plane
  const rTip = 0.12
  const wirePts: THREE.Vector3[] = []
  for (let i = 0; i <= guard.samples; i++) {
    const r = rTip + ((guard.R - rTip) * i) / guard.samples
    wirePts.push(new THREE.Vector3(domeX(r), r, 0))
  }
  const wireGeo = g(
    new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3(wirePts),
      guard.samples * 2,
      guard.wire,
      6,
      false,
    ),
  )
  const wires = instanced('front-guard', wireGeo, guard.wires)
  for (let i = 0; i < guard.wires; i++) {
    d.position.set(0, 0, 0)
    d.rotation.set((i * TAU) / guard.wires, 0, 0)
    d.updateMatrix()
    wires.setMatrixAt(i, d.matrix)
  }
  frontGuard.add(wires)
  for (const r of guard.frontRings) {
    const t = mesh('front-guard', g(torusX(r, guard.wire)))
    t.position.x = domeX(r)
    frontGuard.add(t)
  }
  const frontRim = mesh('front-guard', g(torusX(guard.R, guard.wire * 1.6)))
  frontRim.position.x = guard.rimX
  const tipCap = mesh('front-guard', g(cylX(rTip + 0.05, 0.06, seg.small)))
  tipCap.position.x = DOME.cx + DOME.rs - 0.02
  frontGuard.add(frontRim, tipCap)
  head.add(def('front-guard', frontGuard))

  // ---------- the oscillation gearbox ----------
  const { case: cs, worm, gear, clutch, crank, rod: rd } = DIMS
  const caseGroup = new THREE.Group()
  caseGroup.add(
    mesh('gearbox-case', g(roundedBoxBetween(cs.x, cs.y, cs.z, cs.round, 4))),
    mesh(
      'gearbox-case',
      g(roundedBoxBetween([-cs.lug.x, cs.lug.x], cs.lug.y, [-cs.lug.z, cs.lug.z], 0.06, 3)),
    ),
  )
  head.add(def('gearbox-case', caseGroup))

  const wormGroup = new THREE.Group()
  wormGroup.position.x = worm.cx
  wormGroup.add(
    mesh('worm', g(cylX(worm.coreR, worm.len, seg.small))),
    mesh(
      'worm',
      g(
        new THREE.TubeGeometry(
          new Helix(worm.threadR, worm.len, worm.turns),
          worm.turns * 16,
          worm.tubeR,
          6,
          false,
        ),
      ),
    ),
  )
  spin.add(def('worm', wormGroup))

  const wheel = mesh('worm-wheel', g(gearY(PHYS.wheelTeeth, gear.wheel.w)))
  wheel.position.set(gear.cx, gear.wheel.y, WHEEL_Z)
  head.add(def('worm-wheel', wheel))
  const pinion = mesh('pinion', g(gearY(PHYS.pinionTeeth, gear.pinion.w)))
  pinion.position.set(gear.cx, gear.pinion.y, WHEEL_Z)
  head.add(def('pinion', pinion))

  const knob = new THREE.Group()
  const stem = mesh(
    'clutch-knob',
    g(cylY(clutch.stemR, clutch.stemY[0], clutch.stemY[1], seg.small)),
  )
  const cap = mesh(
    'clutch-knob',
    g(new THREE.CylinderGeometry(clutch.knob.r * 0.8, clutch.knob.r, clutch.knob.h, seg.round)),
  )
  cap.position.y = clutch.knob.y
  knob.add(stem, cap)
  knob.position.set(gear.cx, 0, WHEEL_Z)
  head.add(def('clutch-knob', knob))

  const outGroup = new THREE.Group()
  outGroup.position.set(gear.cx, gear.out.y, OUT_Z)
  outGroup.add(mesh('output-gear', g(gearY(PHYS.outputTeeth, gear.out.w))))
  // the axle goes down through the case floor to the crank
  const axleTop = gear.out.y + gear.out.w / 2 + 0.02
  const axleBottom = crank.armY - 0.05
  const axle = mesh(
    'output-gear',
    g(cylY(gear.axleR, axleBottom - gear.out.y, axleTop - gear.out.y, seg.small)),
  )
  outGroup.add(axle)
  head.add(def('output-gear', outGroup))

  const crankArm = new THREE.Group()
  crankArm.position.set(gear.cx, crank.armY, OUT_Z)
  crankArm.add(
    mesh('crank-arm', g(cylY(crank.hubR, -crank.armT / 2, crank.armT / 2, seg.small * 2))),
    mesh(
      'crank-arm',
      g(box([0, OSC.crankR], [-crank.armT / 2, crank.armT / 2], [-crank.armW / 2, crank.armW / 2])),
    ),
  )
  const pin = mesh('crank-arm', g(cylY(crank.pinR, crank.pinY - crank.armY - 0.06, 0, seg.small)))
  pin.position.x = OSC.crankR
  crankArm.add(pin)
  const pinMarker = new THREE.Object3D()
  pinMarker.position.set(OSC.crankR, crank.pinY - crank.armY, 0)
  crankArm.add(pinMarker)
  head.add(def('crank-arm', crankArm))

  // the rod is a unit-length bar along Y, stretched and aimed every frame by pose.ts
  const rod = mesh('connecting-rod', g(roundedBox(rd.w, 1, rd.t, rd.t * 0.3, 2)))
  root.add(def('connecting-rod', rod))

  // ---------- air streaks (not a part: never picked) ----------
  const st = DIMS.streaks
  const streakMat = new THREE.MeshBasicMaterial({
    color: 0xcfe8ff,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  })
  extraMaterials.push(streakMat)
  const streakMesh = new THREE.InstancedMesh(
    g(new THREE.BoxGeometry(...st.size)),
    streakMat,
    st.count,
  )
  streakMesh.raycast = () => {}
  streakMesh.frustumCulled = false
  streakMesh.visible = false
  head.add(streakMesh)
  const sr: number[] = []
  const sa: number[] = []
  const ss: number[] = []
  for (let i = 0; i < st.count; i++) {
    // a deterministic scatter (golden angle): no Math.random, so the scene is reproducible
    sr.push(st.rMin + (st.rMax - st.rMin) * Math.sqrt((i + 0.5) / st.count))
    sa.push(i * 2.399963)
    ss.push((i * 0.618034) % 1)
  }

  head.updateMatrixWorld(true)
  return {
    root,
    parts,
    geometries,
    extraMaterials,
    swivel,
    tilt,
    spin,
    wormWheel: wheel,
    pinion,
    clutchKnob: knob,
    outputGear: outGroup,
    crankArm,
    rod,
    dial,
    pinMarker,
    anchorWorld,
    coilMaterial,
    streaks: { mesh: streakMesh, r: sr, a: sa, s: ss },
  }
}

/** Rest values that pose.ts adds the clutch lift to. */
export const REST = {
  wheelY: DIMS.gear.wheel.y,
  pinionY: DIMS.gear.pinion.y,
}
