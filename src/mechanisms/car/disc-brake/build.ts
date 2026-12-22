// Builds the brake scene graph. All numbers come from spec.ts.
import * as THREE from 'three'
import { Brush, Evaluator, SUBTRACTION } from 'three-bvh-csg'
import {
  bentPipe,
  bevelExtrude,
  cylX,
  filletPolyline,
  hexBolt,
  latheX,
  mergeGeometries,
  ringX,
  roundedBox,
  roundedBoxBetween,
  splineHose,
} from '@/kit'
import type { LookSystem, MaterialRole } from '@/stage/looks'
import type { PartDef } from '../../types'
import { partMeta } from './parts'
import { DIMS, DISC_HALF, FINISH, GAP, PAD_THICK } from './spec'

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

const v3 = (pts: readonly (readonly [number, number])[]) =>
  pts.map(([x, y]) => [x, y, 0] as [number, number, number])

export function buildBrake(looks: LookSystem): BrakeScene {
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
  // a thin machined ring on the outer edge of each cheek catches the light like a turned edge
  const rimGeo = g(ringX(disc.ro - 0.03, disc.ro, disc.w, segments.round))
  discPart.add(mesh('disc', rimGeo))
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
  // the hat is a lathe profile with softened corners
  const hatProfile = filletPolyline(disc.hat, 0.07, 4)
  discPart.add(vanes, mesh('disc', g(latheX(hatProfile, segments.round))))
  wheel.add(def('disc', discPart))

  const hubMesh = mesh('hub', g(latheX(filletPolyline(hub.profile, 0.06, 4), segments.round)))
  hubMesh.position.x = hub.x
  wheel.add(def('hub', hubMesh))

  // wheel studs: a shank with a hex nut, five instances
  const nut = new THREE.CylinderGeometry(studs.nutR, studs.nutR, studs.nutLen, 6).rotateZ(
    Math.PI / 2,
  )
  nut.translate(studs.len / 2 - studs.nutLen / 2, 0, 0)
  const shank = cylX(studs.r, studs.len, segments.small)
  const studGeo = g(mergeGeometries([shank, nut]))
  shank.dispose()
  nut.dispose()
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
  // side profile of the "C": housing, bridge over the disc, outboard finger
  const [hx0, hx1] = cal.housing.x
  const [hy0, hy1] = cal.housing.y
  const [fx0, fx1] = cal.finger.x
  const [fy0] = cal.finger.y
  const outline = filletPolyline(
    [
      [(hx0 + hx1) / 2, hy0],
      [hx1, hy0],
      [hx1, cal.bridgeY[0]],
      [fx0, cal.bridgeY[0]],
      [fx0, fy0],
      [fx1, fy0],
      [fx1, hy1],
      [hx0, hy1],
      [hx0, hy0],
      [(hx0 + hx1) / 2, hy0],
    ],
    FINISH.caliperRound,
    5,
  )
  const shape = new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y)))
  const body = new Brush(g(bevelExtrude(shape, cal.depth, FINISH.caliperBevel)))
  // the piston bore, drilled from the pad side with a closed back wall
  const boreLen = hx1 - hx0 - cal.cap.w
  const bore = new Brush(g(cylX(pis.bore, boreLen + 0.2, segments.round)))
  bore.position.set(hx1 - boreLen / 2 + 0.1, pis.y, 0)
  bore.updateMatrixWorld()
  body.updateMatrixWorld()
  const drilled = g(new Evaluator().evaluate(body, bore, SUBTRACTION).geometry)
  caliper.add(mesh('caliper-body', drilled))
  for (const sz of [-1, 1]) {
    const z: [number, number] = sz > 0 ? cal.ear.z : [-cal.ear.z[1], -cal.ear.z[0]]
    caliper.add(
      mesh('caliper-body', g(roundedBoxBetween(cal.housing.x, cal.ear.y, z, FINISH.earRound))),
    )
  }
  // two bolts and a bleed nipple on top of the bridge
  const boltGeo = g(hexBolt(0.17, 0.1, 0.07, 0.2))
  for (const bx of [-0.2, 0.35]) {
    const bolt = mesh('caliper-body', boltGeo, 'chrome')
    bolt.position.set(bx, cal.bridgeY[1], 0.45)
    caliper.add(bolt)
  }
  const nipple = mesh('caliper-body', g(hexBolt(0.1, 0.16, 0.05, 0.1)), 'brass')
  nipple.position.set((hx0 + hx1) / 2, hy1, -0.5)
  caliper.add(nipple)
  root.add(def('caliper-body', caliper))

  // ---------- pads ----------
  const padGroup = (id: string, side: 1 | -1) => {
    const grp = new THREE.Group()
    const t = PAD_THICK / 2
    const lining = mesh(id, g(roundedBox(PAD_THICK, pad.h, pad.depth, FINISH.padRound)))
    // the lining faces the disc; the steel backing plate is on the far side
    const back = mesh(
      id,
      g(
        roundedBoxBetween(
          side > 0 ? [t, t + pad.backing] : [-t - pad.backing, -t],
          [-pad.h / 2, pad.h / 2],
          [-pad.depth / 2, pad.depth / 2],
          0.02,
        ),
      ),
      'dark',
    )
    grp.add(lining, back)
    grp.position.y = pad.y
    return def(id, grp) as THREE.Group
  }
  const padInner = padGroup('pad-inner', -1)
  const padOuter = padGroup('pad-outer', 1)
  root.add(padInner, padOuter)

  // ---------- piston ----------
  const piston = mesh('piston', g(latheX(filletPolyline(pis.profile, 0.04, 3), segments.round)))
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
        g(
          roundedBoxBetween(
            br.arm.x,
            br.arm.y,
            [z0 - br.arm.thick / 2, z0 + br.arm.thick / 2],
            0.04,
          ),
        ),
      ),
    )
  }
  bracket.add(
    mesh(
      'caliper-bracket',
      g(
        roundedBoxBetween(
          br.cross.x,
          br.cross.y,
          [-br.arm.z - br.arm.thick / 2, br.arm.z + br.arm.thick / 2],
          0.05,
        ),
      ),
    ),
  )
  root.add(def('caliper-bracket', bracket))

  const pinGeo = g(cylX(DIMS.pins.r, DIMS.pins.len, segments.small))
  const bootGeo = g(
    latheX(
      [
        [DIMS.pins.r, 0],
        [DIMS.pins.r * 2.1, 0.04],
        [DIMS.pins.r * 1.5, 0.1],
        [DIMS.pins.r * 2.1, 0.16],
        [DIMS.pins.r * 1.5, 0.22],
        [DIMS.pins.r * 2.1, 0.28],
        [DIMS.pins.r, 0.32],
      ],
      segments.small,
    ),
  )
  const pins = new THREE.Group()
  for (const sz of [-1, 1]) {
    const p = mesh('slide-pins', pinGeo)
    p.position.set(DIMS.pins.cx, DIMS.pins.y, sz * DIMS.pins.z)
    pins.add(p)
    // a rubber bellows boot at the end of each pin
    const boot = mesh('slide-pins', bootGeo, 'rubber')
    boot.position.set(cal.housing.x[0] - 0.34, DIMS.pins.y, sz * DIMS.pins.z)
    pins.add(boot)
  }
  root.add(def('slide-pins', pins))

  // ---------- hydraulics ----------
  const { pedal, pushrod: rod, master, reservoir } = DIMS
  const pedalGroup = new THREE.Group()
  pedalGroup.position.set(pedal.pivot[0], pedal.pivot[1], 0)
  const arm = mesh('brake-pedal', g(roundedBox(pedal.w, pedal.len, pedal.d, 0.07)))
  arm.position.y = -pedal.len / 2
  const foot = mesh(
    'brake-pedal',
    g(roundedBox(pedal.pad.t, pedal.pad.h, pedal.pad.d, 0.05)),
    'rubber',
  )
  foot.position.set(-pedal.w / 2 - pedal.pad.t / 2, -pedal.len + pedal.pad.h / 2, 0)
  const pivotPin = mesh(
    'brake-pedal',
    g(new THREE.CylinderGeometry(0.2, 0.2, pedal.d + 0.3, segments.small).rotateX(Math.PI / 2)),
    'chrome',
  )
  pedalGroup.add(arm, foot, pivotPin)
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
  // cooling/strength ribs around the barrel
  const ribGeo = g(ringX(master.ro - 0.02, master.ro + 0.06, 0.1, segments.round))
  for (const rx of [-0.8, -0.3, 0.2, 0.7]) {
    const rib = mesh('master-cylinder', ribGeo)
    rib.position.x = rx
    masterGroup.add(rib)
  }
  masterGroup.add(wall, capFront, capBack)
  root.add(def('master-cylinder', masterGroup))

  const masterPiston = mesh(
    'master-piston',
    g(cylX(master.pistonR, master.pistonLen, segments.round)),
  )
  masterPiston.position.set(master.cx + master.pistonRest, master.y, 0)
  root.add(def('master-piston', masterPiston))

  // translucent reservoir with amber fluid inside and a black cap
  const tank = new THREE.Group()
  tank.add(
    mesh('fluid-reservoir', g(roundedBox(reservoir.w, reservoir.h, reservoir.d, 0.1)), 'glass'),
  )
  tank.add(
    mesh(
      'fluid-reservoir',
      g(roundedBox(reservoir.w - 0.1, reservoir.h * 0.55, reservoir.d - 0.1, 0.06)),
      'paint',
      0xd9951a,
    ),
  ).position.y = -reservoir.h * 0.2
  const lid = mesh(
    'fluid-reservoir',
    g(new THREE.CylinderGeometry(0.26, 0.26, 0.12, segments.small)),
    'rubber',
  )
  lid.position.y = reservoir.h / 2 + 0.05
  const neck = mesh(
    'fluid-reservoir',
    g(new THREE.CylinderGeometry(reservoir.neck, reservoir.neck, 0.5, segments.small)),
    'glass',
  )
  neck.position.y = -reservoir.h / 2 - 0.1
  tank.add(lid, neck)
  tank.position.set(reservoir.x, reservoir.y, 0)
  root.add(def('fluid-reservoir', tank))

  root.add(
    def(
      'brake-line',
      mesh('brake-line', g(bentPipe(v3(DIMS.line.points), DIMS.line.r, 0.3, segments.tube))),
    ),
  )
  root.add(
    def(
      'brake-hose',
      mesh('brake-hose', g(splineHose(v3(DIMS.hose.points), DIMS.hose.r, segments.tube))),
    ),
  )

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
