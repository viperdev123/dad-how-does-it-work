// Builds the brake scene graph. All numbers come from spec.ts.
import * as THREE from 'three'
import { cylX, latheX, ringX } from '@/kit'
import type { LookSystem, MaterialRole } from '@/stage/looks'
import type { PartDef } from '../../types'
import { partMeta } from './parts'
import { DIMS, DISC_HALF, GAP, PAD_THICK } from './spec'

const { segments } = DIMS

export interface BrakeScene {
  root: THREE.Group
  parts: PartDef[]
  geometries: THREE.BufferGeometry[]
  /** spins with the wheel: disc, hub, studs, axle */
  wheel: THREE.Group
  caliper: THREE.Group
  padInner: THREE.Group
  padOuter: THREE.Group
  piston: THREE.Mesh
  pedal: THREE.Group
  pushrod: THREE.Mesh
  masterPiston: THREE.Mesh
  /** every material of the disc: they glow together */
  discMaterials: THREE.MeshStandardMaterial[]
}

/** Box from min/max corners. */
const box = (x: [number, number], y: [number, number], z: [number, number]) => {
  const geo = new THREE.BoxGeometry(x[1] - x[0], y[1] - y[0], z[1] - z[0])
  geo.translate((x[0] + x[1]) / 2, (y[0] + y[1]) / 2, (z[0] + z[1]) / 2)
  return geo
}

/** Pipe through points in the XY plane. */
const pipe = (pts: [number, number][], r: number, smooth: boolean) => {
  const v = pts.map(([x, y]) => new THREE.Vector3(x, y, 0))
  const path = new THREE.CurvePath<THREE.Vector3>()
  if (smooth) path.add(new THREE.CatmullRomCurve3(v, false, 'centripetal') as never)
  else for (let i = 1; i < v.length; i++) path.add(new THREE.LineCurve3(v[i - 1], v[i]))
  return new THREE.TubeGeometry(path, v.length * 16, r, segments.tube, false)
}

export function buildBrake(looks: LookSystem): BrakeScene {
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
  const wheel = new THREE.Group()
  root.add(wheel)

  // ---------- disc (spins) ----------
  const { disc, hub, studs, axle } = DIMS
  const discPart = new THREE.Group()
  const cheekGeo = g(ringX(disc.ri, disc.ro, disc.cheek, segments.round))
  const off = disc.w / 2 - disc.cheek / 2
  for (const sx of [-1, 1]) {
    const c = mesh('disc', cheekGeo)
    c.position.x = sx * off
    discPart.add(c)
  }
  // cooling vanes between the two cheeks: one InstancedMesh (36 pieces)
  const vaneGeo = g(new THREE.BoxGeometry(disc.vanes.w, disc.vanes.len, disc.vanes.thick))
  const vaneMat = looks.material(partMeta('disc').material, partMeta('disc').group)
  const vanes = new THREE.InstancedMesh(vaneGeo, vaneMat, disc.vanes.count)
  const d = new THREE.Object3D()
  const rc = (disc.ri + disc.ro) / 2
  for (let i = 0; i < disc.vanes.count; i++) {
    const a = (i / disc.vanes.count) * Math.PI * 2
    d.position.set(0, rc * Math.cos(a), rc * Math.sin(a))
    d.rotation.set(a, 0, 0)
    d.updateMatrix()
    vanes.setMatrixAt(i, d.matrix)
  }
  looks.adopt(vanes)
  discPart.add(vanes, mesh('disc', g(latheX(disc.hat, segments.round))))
  wheel.add(def('disc', discPart))

  const hubMesh = mesh('hub', g(cylX(hub.r, hub.w, segments.round)))
  hubMesh.position.x = hub.x
  wheel.add(def('hub', hubMesh))

  const studGeo = g(cylX(studs.r, studs.len, segments.small))
  const studMat = looks.material(partMeta('wheel-studs').material, partMeta('wheel-studs').group)
  const studMesh = new THREE.InstancedMesh(studGeo, studMat, studs.count)
  for (let i = 0; i < studs.count; i++) {
    const a = (i / studs.count) * Math.PI * 2
    d.rotation.set(0, 0, 0)
    d.position.set(studs.x, studs.ringR * Math.cos(a), studs.ringR * Math.sin(a))
    d.updateMatrix()
    studMesh.setMatrixAt(i, d.matrix)
  }
  looks.adopt(studMesh)
  wheel.add(def('wheel-studs', studMesh))

  const axleMesh = mesh('axle', g(cylX(axle.r, axle.len, segments.round)))
  axleMesh.position.x = axle.cx
  wheel.add(def('axle', axleMesh))

  // ---------- caliper (floats along X) ----------
  const { caliper: cal, piston: pis, pad } = DIMS
  const caliper = new THREE.Group()
  const zHalf = cal.depth / 2
  // housing: a block with the piston bore running through it along X
  const shape = new THREE.Shape()
  shape.moveTo(-zHalf, cal.housing.y[0])
  shape.lineTo(zHalf, cal.housing.y[0])
  shape.lineTo(zHalf, cal.housing.y[1])
  shape.lineTo(-zHalf, cal.housing.y[1])
  shape.closePath()
  const hole = new THREE.Path()
  hole.absarc(0, pis.y, pis.bore, 0, Math.PI * 2, true)
  shape.holes.push(hole)
  const housingGeo = g(
    new THREE.ExtrudeGeometry(shape, {
      depth: cal.housing.x[1] - cal.housing.x[0],
      bevelEnabled: false,
      curveSegments: segments.round,
    })
      .rotateY(Math.PI / 2)
      .translate(cal.housing.x[0], 0, 0),
  )
  caliper.add(
    mesh('caliper-body', housingGeo),
    mesh('caliper-body', g(box([cal.housing.x[0], cal.finger.x[1]], cal.bridgeY, [-zHalf, zHalf]))),
    mesh('caliper-body', g(box(cal.finger.x, cal.finger.y, [-zHalf, zHalf]))),
  )
  for (const sz of [-1, 1]) {
    const z: [number, number] = sz > 0 ? cal.ear.z : [-cal.ear.z[1], -cal.ear.z[0]]
    caliper.add(mesh('caliper-body', g(box(cal.housing.x, cal.ear.y, z))))
  }
  const cap = mesh('caliper-body', g(cylX(cal.cap.r, cal.cap.w, segments.round)))
  cap.position.set(cal.housing.x[0] + cal.cap.w / 2, pis.y, 0)
  caliper.add(cap)
  def('caliper-body', caliper)

  // ---------- pads ----------
  const padGroup = (id: string, side: 1 | -1) => {
    const grp = new THREE.Group()
    const t = PAD_THICK / 2
    const lining = mesh(
      id,
      g(box([-t, t], [-pad.h / 2, pad.h / 2], [-pad.depth / 2, pad.depth / 2])),
    )
    // the lining faces the disc; the steel backing plate is on the far side
    const far: [number, number] = side > 0 ? [t, t + pad.backing] : [-t - pad.backing, -t]
    const back = mesh(
      id,
      g(box(far, [-pad.h / 2, pad.h / 2], [-pad.depth / 2, pad.depth / 2])),
      'dark',
    )
    grp.add(lining, back)
    grp.position.y = pad.y
    return def(id, grp) as THREE.Group
  }
  // inner pad: backing on the −X side; outer pad: backing on the +X side
  const padInner = padGroup('pad-inner', -1)
  const padOuter = padGroup('pad-outer', 1)
  root.add(padInner, padOuter)

  // ---------- piston ----------
  const piston = mesh('piston', g(cylX(pis.r, pis.len, segments.round)))
  piston.position.y = pis.y
  root.add(def('piston', piston))

  // ---------- bracket and slide pins (fixed) ----------
  const br = DIMS.bracket
  const bracket = new THREE.Group()
  for (const sz of [-1, 1]) {
    const z0 = sz * br.arm.z
    bracket.add(
      mesh(
        'caliper-bracket',
        g(box(br.arm.x, br.arm.y, [z0 - br.arm.thick / 2, z0 + br.arm.thick / 2])),
      ),
    )
  }
  bracket.add(
    mesh(
      'caliper-bracket',
      g(box(br.cross.x, br.cross.y, [-br.arm.z - br.arm.thick / 2, br.arm.z + br.arm.thick / 2])),
    ),
  )
  root.add(def('caliper-bracket', bracket))

  const pinGeo = g(cylX(DIMS.pins.r, DIMS.pins.len, segments.small))
  const pins = new THREE.Group()
  for (const sz of [-1, 1]) {
    const p = mesh('slide-pins', pinGeo)
    p.position.set(DIMS.pins.cx, DIMS.pins.y, sz * DIMS.pins.z)
    pins.add(p)
  }
  root.add(def('slide-pins', pins))

  // ---------- hydraulics ----------
  const { pedal, pushrod: rod, master, reservoir } = DIMS
  const pedalGroup = new THREE.Group()
  pedalGroup.position.set(pedal.pivot[0], pedal.pivot[1], 0)
  const arm = mesh('brake-pedal', g(new THREE.BoxGeometry(pedal.w, pedal.len, pedal.d)))
  arm.position.y = -pedal.len / 2
  const foot = mesh('brake-pedal', g(new THREE.BoxGeometry(pedal.pad.t, pedal.pad.h, pedal.pad.d)))
  foot.position.set(-pedal.w / 2 - pedal.pad.t / 2, -pedal.len + pedal.pad.h / 2, 0)
  pedalGroup.add(arm, foot)
  root.add(def('brake-pedal', pedalGroup))

  const pushrod = mesh('pushrod', g(cylX(rod.r, rod.len, segments.small)))
  pushrod.position.set(pedal.pivot[0] + rod.len / 2, rod.y, 0)
  root.add(def('pushrod', pushrod))

  const masterGroup = new THREE.Group()
  masterGroup.position.set(master.cx, master.y, 0)
  const wall = mesh('master-cylinder', g(ringX(master.ri, master.ro, master.len, segments.round)))
  const capFront = mesh('master-cylinder', g(cylX(master.ro, master.cap, segments.round)))
  capFront.position.x = master.len / 2 + master.cap / 2
  const capBack = mesh(
    'master-cylinder',
    g(ringX(master.rodHole, master.ro, master.cap, segments.round)),
  )
  capBack.position.x = -master.len / 2 - master.cap / 2
  masterGroup.add(wall, capFront, capBack)
  root.add(def('master-cylinder', masterGroup))

  const masterPiston = mesh(
    'master-piston',
    g(cylX(master.pistonR, master.pistonLen, segments.round)),
  )
  masterPiston.position.set(master.cx + master.pistonRest, master.y, 0)
  root.add(def('master-piston', masterPiston))

  const tank = new THREE.Group()
  const tankBody = mesh(
    'fluid-reservoir',
    g(new THREE.BoxGeometry(reservoir.w, reservoir.h, reservoir.d)),
  )
  const neck = mesh(
    'fluid-reservoir',
    g(new THREE.CylinderGeometry(reservoir.neck, reservoir.neck, 0.5, segments.small)),
  )
  neck.position.y = -reservoir.h / 2 - 0.1
  tank.add(tankBody, neck)
  tank.position.set(reservoir.x, reservoir.y, 0)
  root.add(def('fluid-reservoir', tank))

  root.add(def('brake-line', mesh('brake-line', g(pipe(DIMS.line.points, DIMS.line.r, false)))))
  root.add(def('brake-hose', mesh('brake-hose', g(pipe(DIMS.hose.points, DIMS.hose.r, true)))))

  const discMaterials: THREE.MeshStandardMaterial[] = []
  discPart.traverse((o) => {
    const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined
    if (m && !discMaterials.includes(m)) discMaterials.push(m)
  })

  return {
    root,
    parts,
    geometries,
    wheel,
    caliper,
    padInner,
    padOuter,
    piston,
    pedal: pedalGroup,
    pushrod,
    masterPiston,
    discMaterials,
  }
}

/** Rest positions the pose is computed from (docs §4). */
export const REST = {
  padInnerX: -(DISC_HALF + PAD_THICK / 2 + GAP),
  padOuterX: DISC_HALF + PAD_THICK / 2 + GAP,
  pistonX: -(DISC_HALF + PAD_THICK + DIMS.pad.backing + GAP + DIMS.piston.len / 2),
}
