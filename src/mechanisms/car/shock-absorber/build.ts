// Builds the shock absorber scene graph. All numbers come from spec.ts.
// Two groups move with the model: `bodyGrp` (the sprung side: body, mount, rod, piston) and
// `wheelGrp` (the unsprung side: wheel, hub, outer tube and everything inside it).
import * as THREE from 'three'
import { Brush, Evaluator, SUBTRACTION } from 'three-bvh-csg'
import {
  filletPolyline,
  hexBolt,
  latheX,
  mergeGeometries,
  roundedBox,
  roundedBoxBetween,
} from '@/kit'
import type { LookSystem, MaterialRole } from '@/stage/looks'
import type { PartDef } from '../../types'
import { CoilSpring, FlexDisc } from './flex'
import { REST } from './model'
import { PART_TINT, partMeta } from './parts'
import {
  ARM,
  BASE_VALVE,
  BODY,
  BUMP_STOP,
  FLOW,
  GUIDE,
  HUB,
  INNER,
  KNUCKLE,
  MOUNT,
  OIL,
  PISTON,
  ROAD_SCENE,
  ROD,
  SEATS,
  SEG,
  SHIMS,
  TUBE,
  UNITS_PER_M,
  WHEEL,
} from './spec'

export interface ShockScene {
  root: THREE.Group
  parts: PartDef[]
  geometries: THREE.BufferGeometry[]
  instanced: THREE.InstancedMesh[]
  looks: LookSystem
  bodyGrp: THREE.Group
  wheelGrp: THREE.Group
  /** the outer tube's frame: y = 0 is the underside of the tube */
  tubeGrp: THREE.Group
  /** the heights where things were built, at the reference pose */
  ref: { mountY: number; pistonY: number }
  spring: CoilSpring
  springMesh: THREE.Mesh
  perch: THREE.Group
  tyre: THREE.Mesh
  spokes: THREE.Group
  roadBlock: THREE.Mesh
  /** the arm: the pieces are placed every frame from the two joints */
  arm: { bar: THREE.Mesh; bush: THREE.Group; joint: THREE.Mesh }
  bumpStop: THREE.Mesh
  topStack: FlexDisc[]
  bottomStack: FlexDisc[]
  baseCheck: FlexDisc
  baseLower: FlexDisc[]
  /** oil and gas volumes, resized every frame */
  oilUpper: THREE.Mesh
  oilLower: THREE.Mesh
  oilNut: THREE.Mesh
  oilReservoir: THREE.Mesh
  gasColumn: THREE.Mesh
  flow: THREE.InstancedMesh
  /** top of the gas space (under the top cap), tube-local */
  gasTopY: number
  pistonGrp: THREE.Group
}

type P2 = [number, number]

const lathe = (pts: P2[], seg: number = SEG.round) =>
  new THREE.LatheGeometry(
    pts.map(([r, y]) => new THREE.Vector2(r, y)),
    seg,
  )

/** Counter-clockwise ring profile (outer wall up, top in, inner wall down, bottom out), starting mid-wall. */
function ringPts(rIn: number, rOut: number, y0: number, y1: number): P2[] {
  const mid = (y0 + y1) / 2
  const solid = rIn <= 0
  return solid
    ? [
        [rOut, mid],
        [rOut, y1],
        [0, y1],
        [0, y0],
        [rOut, y0],
        [rOut, mid],
      ]
    : [
        [rOut, mid],
        [rOut, y1],
        [rIn, y1],
        [rIn, y0],
        [rOut, y0],
        [rOut, mid],
      ]
}

/** A solid or ring of revolution about Y with softened edges. */
const ringGeo = (
  rIn: number,
  rOut: number,
  y0: number,
  y1: number,
  soft = 0,
  seg: number = SEG.round,
) =>
  lathe(
    soft > 0 ? filletPolyline(ringPts(rIn, rOut, y0, y1), soft, 3) : ringPts(rIn, rOut, y0, y1),
    seg,
  )

/** a cylinder along Z (for bushings and pins) */
const cylZ = (r: number, halfLen: number, seg: number = SEG.round) =>
  new THREE.CylinderGeometry(r, r, halfLen * 2, seg).rotateX(Math.PI / 2)

const cut = (a: THREE.BufferGeometry, b: THREE.BufferGeometry) => {
  const A = new Brush(a)
  const B = new Brush(b)
  A.updateMatrixWorld()
  B.updateMatrixWorld()
  return new Evaluator().evaluate(A, B, SUBTRACTION).geometry
}

/** keep only what merge and CSG need */
function basic(geo: THREE.BufferGeometry) {
  for (const name of Object.keys(geo.attributes))
    if (!['position', 'normal', 'uv'].includes(name)) geo.deleteAttribute(name)
  geo.clearGroups()
  return geo
}

const merge = (list: THREE.BufferGeometry[]) => {
  const out = mergeGeometries(list.map(basic))
  for (const g of list) g.dispose()
  return out
}

/** a block with a round hole through it along Z (the arm lug) or Y (the tube clamp) */
function blockWithHole(box: THREE.BufferGeometry, hole: THREE.BufferGeometry) {
  const out = cut(box, hole)
  box.dispose()
  hole.dispose()
  return out
}

/** radial positions of 6 ports in a ring, angle 0 on +X */
const portAngle = (k: number) => (k / 6) * Math.PI * 2

/** Plug with six vertical ports in a ring: ports at even k are the "compression" ports. */
function portedDisc(r: number, h: number, ringR: number, portR: number) {
  let geo: THREE.BufferGeometry = new THREE.CylinderGeometry(r, r, h, SEG.round)
  for (let k = 0; k < 6; k++) {
    const hole = new THREE.CylinderGeometry(portR, portR, h + 0.2, SEG.small)
    hole.translate(ringR * Math.cos(portAngle(k)), 0, ringR * Math.sin(portAngle(k)))
    const next = cut(geo, hole)
    geo.dispose()
    hole.dispose()
    geo = next
  }
  return geo
}

export function buildShock(looks: LookSystem): ShockScene {
  const geometries: THREE.BufferGeometry[] = []
  const instanced: THREE.InstancedMesh[] = []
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
  const bodyGrp = new THREE.Group()
  const wheelGrp = new THREE.Group()
  root.add(bodyGrp, wheelGrp)

  const cRef = REST.c * UNITS_PER_M
  const mountY = TUBE.y0 + TUBE.lFull - cRef
  const pistonY = TUBE.y0 + ROD.pistonY0 - cRef
  const halfP = PISTON.h / 2
  const stackH = SHIMS.count * SHIMS.t
  const gasTopY = TUBE.len - TUBE.topCap
  const eps = OIL.eps

  // ================= body: the plate over the strut, the wall and the lug that holds the arm =================
  const bodyMeshes = new THREE.Group()
  {
    const { plate, wall, lug, round } = BODY
    const pivotY = KNUCKLE.ballY
    const plateBox = roundedBoxBetween(
      plate.x as P2,
      [mountY, mountY + plate.t],
      [-plate.halfZ, plate.halfZ],
      round,
      3,
    )
    const wallBox = roundedBoxBetween(
      wall.x as P2,
      [pivotY - lug.below, mountY + plate.t],
      [-wall.halfZ, wall.halfZ],
      round,
      3,
    )
    const lugBox = roundedBoxBetween(
      lug.x as P2,
      [pivotY - lug.below, pivotY + lug.above],
      [-lug.halfZ, lug.halfZ],
      round,
      3,
    )
    const hole = cylZ(ARM.bushR + eps, lug.halfZ + 0.5).translate(ARM.pivotX, pivotY, 0)
    const lugWithHole = blockWithHole(lugBox, hole)
    bodyMeshes.add(mesh('body', g(merge([plateBox, wallBox, lugWithHole]))))
  }
  bodyGrp.add(def('body', bodyMeshes))

  // ================= top mount: rubber block, steel core, spring cup, nut =================
  const mountGrp = new THREE.Group()
  mountGrp.position.y = mountY
  {
    const rubber = ringGeo(0, MOUNT.r, -MOUNT.h, 0, 0.1)
    const core = ringGeo(0, MOUNT.coreR, -MOUNT.h + 0.06, -0.04, 0.03)
    const cup = ringGeo(
      ROD.r + eps,
      SEATS.upperR,
      -SEATS.upperDrop,
      -SEATS.upperDrop + SEATS.upperT,
      0.03,
    )
    const nut = hexBolt(MOUNT.boltR * 2.6, MOUNT.boltH * 0.5, MOUNT.boltR, MOUNT.boltH).translate(
      0,
      BODY.plate.t + MOUNT.boltH * 0.5,
      0,
    )
    mountGrp.add(
      mesh('top-mount', g(rubber)),
      mesh('top-mount', g(core), 'steel'),
      mesh('top-mount', g(cup), 'cast'),
      mesh('top-mount', g(nut), 'chrome'),
    )
  }
  bodyGrp.add(def('top-mount', mountGrp))

  // ================= piston rod, nut, piston, shim stacks (follow the body) =================
  const pistonGrp = new THREE.Group()
  pistonGrp.position.y = pistonY
  bodyGrp.add(pistonGrp)
  const nutBottom = -(halfP + stackH + ROD.nutH)
  {
    const rodTop = mountY - pistonY
    const rod = lathe(
      filletPolyline(
        [
          [0, nutBottom - 0.02],
          [ROD.threadR, nutBottom - 0.02],
          [ROD.threadR, halfP],
          [ROD.r, halfP],
          [ROD.r, rodTop],
          [0, rodTop],
          [0, nutBottom - 0.02],
        ],
        0.02,
        2,
      ),
    )
    const nut = new THREE.CylinderGeometry(ROD.nutR, ROD.nutR, ROD.nutH, 6).translate(
      0,
      nutBottom + ROD.nutH / 2,
      0,
    )
    const rodGrp = new THREE.Group()
    rodGrp.add(mesh('piston-rod', g(rod)), mesh('piston-rod', g(nut), 'steel'))
    pistonGrp.add(def('piston-rod', rodGrp))
  }
  {
    const body = portedDisc(PISTON.r, PISTON.h, PISTON.portRingR, PISTON.portR)
    const band = ringGeo(PISTON.r - 0.01, PISTON.bandR, -PISTON.bandH / 2, PISTON.bandH / 2, 0.01)
    const grp = new THREE.Group()
    grp.add(mesh('piston', g(body)), mesh('piston', g(band), 'rubber'))
    pistonGrp.add(def('piston', grp))
  }
  const makeStack = (count: number, rOuter: (i: number) => number, r0: number) => {
    const discs: FlexDisc[] = []
    for (let i = 0; i < count; i++) {
      const d = new FlexDisc(r0, rOuter(i), SHIMS.t, SHIMS.radial, SHIMS.seg)
      geometries.push(d.geo)
      discs.push(d)
    }
    return discs
  }
  const topStack = makeStack(SHIMS.count, (i) => SHIMS.radii[i], SHIMS.holeR)
  const bottomStack = makeStack(SHIMS.count, (i) => SHIMS.radii[i], ROD.threadR + eps)
  {
    const top = new THREE.Group()
    topStack.forEach((d, i) => {
      const m = mesh('compression-valve', d.geo)
      m.position.y = halfP + i * SHIMS.t
      top.add(m)
    })
    pistonGrp.add(def('compression-valve', top))
    const bottom = new THREE.Group()
    bottomStack.forEach((d, i) => {
      const m = mesh('rebound-valve', d.geo)
      m.position.y = -halfP - (i + 1) * SHIMS.t
      bottom.add(m)
    })
    pistonGrp.add(def('rebound-valve', bottom))
  }

  // ================= bump stop: a ribbed rubber sleeve under the mount =================
  const bumpStop = (() => {
    const { r, len, ribs, ribDepth } = BUMP_STOP
    // counter-clockwise: the bottom out, up the ribbed wall, the top in, down the bore
    const rIn = ROD.r + eps
    const pts: P2[] = [
      [rIn, -len],
      [r, -len],
    ]
    for (let i = ribs - 1; i >= 0; i--) {
      const y0 = (-len * i) / ribs
      const y1 = (-len * (i + 1)) / ribs
      pts.push([r, y1 + 0.02], [r + ribDepth, (y0 + y1) / 2], [r, y0 - 0.02])
    }
    pts.push([r, 0], [rIn, 0], [rIn, -len])
    const geo = g(lathe(filletPolyline(pts, 0.04, 3)))
    const m = mesh('bump-stop', geo)
    m.position.y = mountY - SEATS.upperDrop
    return m
  })()
  bodyGrp.add(def('bump-stop', bumpStop))

  // ================= the unsprung side: tube, knuckle, wheel =================
  const tubeGrp = new THREE.Group()
  tubeGrp.position.y = TUBE.y0
  wheelGrp.add(tubeGrp)

  // --- outer tube: a closed cup with a top cap that has a hole for the rod
  {
    const { outerR: R, outerWall: w, bottomCap, topCap, len, rodHoleR } = TUBE
    const mid = len / 2
    const pts = filletPolyline(
      [
        [R, mid],
        [R, len],
        [rodHoleR, len],
        [rodHoleR, len - topCap],
        [R - w, len - topCap],
        [R - w, bottomCap],
        [0, bottomCap],
        [0, 0],
        [R, 0],
        [R, mid],
      ],
      0.05,
      3,
    )
    tubeGrp.add(def('outer-tube', mesh('outer-tube', g(lathe(pts)))))
  }
  // --- inner (working) tube
  tubeGrp.add(
    def(
      'inner-tube',
      mesh('inner-tube', g(ringGeo(INNER.rIn, INNER.rOut, INNER.y0, INNER.y1, 0.01))),
    ),
  )
  // --- rod guide with its oil seal
  {
    const guide = ringGeo(ROD.r + eps, INNER.rIn - eps, GUIDE.y0, GUIDE.y1, 0.02)
    const seal = ringGeo(ROD.r - 0.005, ROD.r + 0.05, GUIDE.y1, GUIDE.y1 + GUIDE.lip, 0.01)
    const grp = new THREE.Group()
    grp.add(mesh('rod-guide', g(guide)), mesh('rod-guide', g(seal), 'rubber'))
    tubeGrp.add(def('rod-guide', grp))
  }
  // --- base valve: a plug with ports, a check disc on top, a flexing stack below, a post
  const baseCheck = new FlexDisc(
    BASE_VALVE.discHoleR,
    BASE_VALVE.discR,
    BASE_VALVE.discT,
    SHIMS.radial,
    SHIMS.seg,
  )
  const baseLower = Array.from(
    { length: BASE_VALVE.lowerDiscs },
    () =>
      new FlexDisc(
        BASE_VALVE.discHoleR,
        BASE_VALVE.discR,
        BASE_VALVE.discT,
        SHIMS.radial,
        SHIMS.seg,
      ),
  )
  geometries.push(baseCheck.geo, ...baseLower.map((d) => d.geo))
  {
    const { r, y0, y1, portRingR, portR, postR, postY0, discT } = BASE_VALVE
    const grp = new THREE.Group()
    const plug = portedDisc(r, y1 - y0, portRingR, portR).translate(0, (y0 + y1) / 2, 0)
    const postTop = y1 + discT
    const post = ringGeo(0, postR, postY0, postTop, 0.01, SEG.small)
    const head = new THREE.CylinderGeometry(postR * 2, postR * 2, BASE_VALVE.headH, 6).translate(
      0,
      postTop + BASE_VALVE.headH / 2,
      0,
    )
    const nutLow = new THREE.CylinderGeometry(postR * 2, postR * 2, 0.075, 6).translate(
      0,
      y0 - BASE_VALVE.lowerDiscs * discT - 0.0375,
      0,
    )
    grp.add(
      mesh('base-valve', g(plug)),
      mesh('base-valve', g(post), 'shaft'),
      mesh('base-valve', g(head), 'chrome'),
      mesh('base-valve', g(nutLow), 'chrome'),
    )
    const check = mesh('base-valve', baseCheck.geo, 'brass')
    check.position.y = y1
    grp.add(check)
    baseLower.forEach((d, i) => {
      const m = mesh('base-valve', d.geo, 'brass')
      m.position.y = y0 - (i + 1) * discT
      grp.add(m)
    })
    tubeGrp.add(def('base-valve', grp))
  }

  // --- oil: the volumes are unit-height shapes that get scaled every frame
  const oilGrp = new THREE.Group()
  const oilMesh = (geo: THREE.BufferGeometry) => {
    const m = mesh('oil', g(geo))
    oilGrp.add(m)
    return m
  }
  const rWall = TUBE.outerR - TUBE.outerWall - eps
  const rInnerOut = INNER.rOut + eps
  const oilUpper = oilMesh(ringGeo(ROD.r + eps, INNER.rIn - eps, 0, 1))
  const oilLower = oilMesh(ringGeo(0, INNER.rIn - eps, 0, 1))
  const oilNut = oilMesh(ringGeo(ROD.nutR + eps, INNER.rIn - eps, 0, ROD.nutH))
  const oilReservoir = oilMesh(ringGeo(rInnerOut, rWall, 0, 1))
  {
    // the pool under the base valve: an L-shaped section round the post, clear of the discs
    const { postR, y0, discT, lift, discR, lowerDiscs } = BASE_VALVE
    const yTop = INNER.y0 - eps
    const yLow = y0 - lowerDiscs * discT - lift - 0.005
    const pool = lathe([
      [rWall, TUBE.bottomCap + eps],
      [rWall, yTop],
      [discR + 0.01, yTop],
      [discR + 0.01, yLow],
      [postR + eps, yLow],
      [postR + eps, TUBE.bottomCap + eps],
      [rWall, TUBE.bottomCap + eps],
    ])
    oilMesh(pool)
  }
  tubeGrp.add(def('oil', oilGrp))

  // --- gas: the pocket above the oil, round the inner tube and over its top
  const gasGrp = new THREE.Group()
  const gasColumn = mesh('gas', g(ringGeo(rInnerOut, rWall, 0, 1)))
  const gasCap = mesh('gas', g(ringGeo(TUBE.rodHoleR + eps, rWall, INNER.y1, gasTopY - eps)))
  gasGrp.add(gasColumn, gasCap)
  tubeGrp.add(def('gas', gasGrp))

  // --- perch: the lower spring seat on a threaded sleeve, it moves up with preload
  const perch = new THREE.Group()
  {
    const { perchY, perchT, perchR, sleeveR, sleeveH } = SEATS
    const rIn = TUBE.outerR + eps
    const yTop = perchY + perchT
    const mid = perchY + perchT / 2
    const pts = filletPolyline(
      [
        [perchR, mid],
        [perchR, yTop],
        [rIn, yTop],
        [rIn, perchY - sleeveH],
        [sleeveR, perchY - sleeveH],
        [sleeveR, perchY],
        [perchR, perchY],
        [perchR, mid],
      ],
      0.04,
      3,
    )
    perch.add(mesh('spring-seat', g(lathe(pts))))
  }
  tubeGrp.add(def('spring-seat', perch))

  // --- oil dots that move through the ports (InstancedMesh)
  const lanes = 4
  const flow = (() => {
    const geo = g(new THREE.SphereGeometry(FLOW.r, SEG.small / 2, SEG.small / 2))
    const mat = looks.material(partMeta('oil-flow').material, partMeta('oil-flow').group, FLOW.tint)
    const inst = new THREE.InstancedMesh(geo, mat, lanes * FLOW.perLane)
    inst.frustumCulled = false
    looks.adopt(inst)
    instanced.push(inst)
    return inst
  })()
  tubeGrp.add(def('oil-flow', flow))

  // --- knuckle: tube clamp, web, ball joint, hub and flange with studs
  {
    const grp = new THREE.Group()
    const { clamp, web, ballX, ballY, ballR, hubR, hubX, flangeR, flangeX, round } = KNUCKLE
    const yClampLo = TUBE.y0 - clamp.below
    const yClampHi = TUBE.y0 + clamp.above
    const clampBox = roundedBoxBetween(
      clamp.x as P2,
      [yClampLo, yClampHi],
      [-clamp.halfZ, clamp.halfZ],
      round,
      3,
    )
    const bore = new THREE.CylinderGeometry(
      TUBE.outerR + eps,
      TUBE.outerR + eps,
      5,
      SEG.round,
    ).translate(0, TUBE.y0, 0)
    const clampRing = blockWithHole(clampBox, bore)
    const webBox = roundedBoxBetween(
      web.x as P2,
      [ballY, yClampHi - round],
      [-web.halfZ, web.halfZ],
      round,
      3,
    )
    const ball = new THREE.SphereGeometry(ballR, SEG.ball, SEG.ball).translate(ballX, ballY, 0)
    const hub = latheX(
      filletPolyline(
        [
          [0.001, hubX[0]],
          [hubR, hubX[0]],
          [hubR, flangeX[0]],
          [flangeR, flangeX[0]],
          [flangeR, flangeX[1]],
          [0.001, flangeX[1]],
        ],
        0.05,
        3,
      ),
      SEG.round,
    )
    hub.translate(0, HUB.y, 0)
    const studs: THREE.BufferGeometry[] = []
    for (let k = 0; k < KNUCKLE.bolts; k++) {
      const a = (k / KNUCKLE.bolts) * Math.PI * 2
      const stud = new THREE.CylinderGeometry(KNUCKLE.boltR, KNUCKLE.boltR, KNUCKLE.boltLen, 10)
        .rotateZ(Math.PI / 2)
        .translate(
          flangeX[1] + KNUCKLE.boltLen / 2,
          HUB.y + KNUCKLE.boltRing * Math.cos(a),
          KNUCKLE.boltRing * Math.sin(a),
        )
      studs.push(stud)
    }
    grp.add(mesh('knuckle', g(merge([clampRing, webBox, ball, hub]))))
    grp.add(mesh('knuckle', g(merge(studs)), 'chrome'))
    wheelGrp.add(def('knuckle', grp))
  }

  // --- wheel: tyre (squashed on the road), rim, spokes, cap
  const wheelGrpMeshes = new THREE.Group()
  wheelGrpMeshes.position.set(HUB.x, HUB.y, 0)
  const tyre = mesh(
    'wheel',
    g(
      latheX(
        filletPolyline(
          WHEEL.tyre.map(([r, x]) => [r, x] as P2),
          WHEEL.tyreFillet,
          4,
        ),
        WHEEL.seg,
      ),
    ),
  )
  const rim = mesh(
    'wheel',
    g(
      latheX(
        filletPolyline(
          WHEEL.rim.map(([r, x]) => [r, x] as P2),
          WHEEL.rimFillet,
          3,
        ),
        WHEEL.seg,
      ),
    ),
    'chrome',
  )
  const spokes = new THREE.Group()
  {
    const spokeGeo = g(
      roundedBox(WHEEL.spokeH, WHEEL.spokeLen, WHEEL.spokeW, WHEEL.spokeH * 0.4, 2).translate(
        0,
        WHEEL.spokeR0 + WHEEL.spokeLen / 2,
        0,
      ),
    )
    const faceX = WHEEL.rim[3][1] + WHEEL.spokeH / 2 - 0.02
    for (let k = 0; k < WHEEL.spokes; k++) {
      const m = mesh('wheel', spokeGeo, 'chrome')
      m.rotation.x = (k / WHEEL.spokes) * Math.PI * 2
      m.position.x = faceX
      spokes.add(m)
    }
    const cap = mesh(
      'wheel',
      g(
        new THREE.CylinderGeometry(WHEEL.capR, WHEEL.capR, WHEEL.capH, SEG.round).rotateZ(
          -Math.PI / 2,
        ),
      ),
      'dark',
    )
    cap.position.x = faceX + 0.02
    spokes.add(cap)
  }
  wheelGrpMeshes.add(tyre, rim, spokes)
  wheelGrp.add(def('wheel', wheelGrpMeshes))

  // ================= coil spring: a helix of tube, rebuilt each frame =================
  const spring = new CoilSpring()
  geometries.push(spring.geo)
  const springMesh = mesh('coil-spring', spring.geo)
  springMesh.frustumCulled = false
  root.add(def('coil-spring', springMesh))

  // ================= lower arm: bar, bushing at the body, housing at the ball joint =================
  const armGrp = new THREE.Group()
  const bar = mesh(
    'lower-arm',
    g(roundedBox(ARM.barLen, ARM.halfH * 2, ARM.halfZ * 2, ARM.round, 3)),
  )
  const bush = new THREE.Group()
  bush.add(
    mesh('lower-arm', g(cylZ(ARM.bushR, ARM.bushHalfZ)), 'rubber'),
    mesh('lower-arm', g(cylZ(ARM.sleeveR, ARM.sleeveHalfZ)), 'chrome'),
  )
  const joint = mesh(
    'lower-arm',
    g(
      new THREE.CylinderGeometry(
        ARM.housingR,
        ARM.housingR,
        ARM.housingHalfZ * 2,
        SEG.round,
      ).rotateX(Math.PI / 2),
    ),
  )
  armGrp.add(bar, bush, joint)
  root.add(def('lower-arm', armGrp))

  // ================= road: a block that rises and falls between fixed pavement =================
  const roadGrp = new THREE.Group()
  const { x: rx, halfZ, floorY, side, round: rr } = ROAD_SCENE
  const roadBlock = mesh(
    'road',
    g(roundedBoxBetween(rx as P2, [floorY, 0], [-halfZ, halfZ], rr, 2)),
  )
  roadGrp.add(roadBlock)
  for (const sx of side)
    roadGrp.add(
      mesh(
        'road',
        g(roundedBoxBetween(sx as P2, [floorY, 0], [-halfZ, halfZ], rr, 2)),
        undefined,
        ROAD_SCENE.sideTint,
      ),
    )
  root.add(def('road', roadGrp))

  return {
    root,
    parts,
    geometries,
    instanced,
    looks,
    bodyGrp,
    wheelGrp,
    tubeGrp,
    ref: { mountY, pistonY },
    spring,
    springMesh,
    perch,
    tyre,
    spokes,
    roadBlock,
    arm: { bar, bush, joint },
    bumpStop,
    topStack,
    bottomStack,
    baseCheck,
    baseLower,
    oilUpper,
    oilLower,
    oilNut,
    oilReservoir,
    gasColumn,
    flow,
    gasTopY,
    pistonGrp,
  }
}
