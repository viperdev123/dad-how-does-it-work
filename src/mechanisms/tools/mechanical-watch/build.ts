// Builds the mechanical watch scene graph. All numbers come from spec.ts.
import * as THREE from 'three'
import {
  bevelExtrude,
  cylX,
  filletPolyline,
  gearGeometry,
  gearOutline,
  latheX,
  roundedBox,
} from '@/kit'
import type { LookSystem, MaterialRole } from '@/stage/looks'
import type { PartDef } from '../../types'
import {
  barXY,
  cylZ,
  discZ,
  fillRibbon,
  gearZ,
  hullShape,
  latheZ,
  merge,
  mid,
  ribbonGeometry,
  ringZ,
} from './geo'
import { escapeWheelOutline, stoneLocal } from './outline'
import { PART_TINT, partMeta } from './parts'
import {
  ARBOR,
  BALANCE_D,
  BARREL_D,
  BRIDGES,
  CASE,
  CROWN,
  CROWN_WHEEL,
  CRYSTAL,
  DIAL_D,
  ESC_D,
  FORK_D,
  HAIR,
  HANDS,
  JEWEL,
  LEVER,
  MODULE,
  MOTION,
  PLATE,
  POS,
  RATCHET,
  SCREW,
  SPRING,
  STEM,
  TEETH,
  TINT,
  Z,
  type V2,
} from './spec'

const TAU = Math.PI * 2

/** how many pictures of the mainspring there are (one per turn on the arbor) */
export const SPRING_LEVELS = SPRING.arborMax - SPRING.arborMin + 1

export interface WatchScene {
  root: THREE.Group
  parts: PartDef[]
  geometries: THREE.BufferGeometry[]
  looks: LookSystem
  barrel: THREE.Group
  centre: THREE.Group
  third: THREE.Group
  fourth: THREE.Group
  escape: THREE.Group
  fork: THREE.Group
  balance: THREE.Group
  ratchet: THREE.Group
  crownWheel: THREE.Group
  stem: THREE.Group
  crown: THREE.Group
  cannon: THREE.Group
  minuteWheel: THREE.Group
  hourWheel: THREE.Group
  hourHand: THREE.Group
  minuteHand: THREE.Group
  secondsHand: THREE.Group
  spring: THREE.Mesh
  springLevels: THREE.BufferGeometry[]
  hairGeo: THREE.BufferGeometry
  /** rewrite the hairspring for a balance angle */
  writeHair: (theta: number) => void
  crystalMat: THREE.MeshPhysicalMaterial
  /** materials that fade to a blur at high speed, and the blur disc */
  blurMats: THREE.MeshPhysicalMaterial[]
  blurDisc: THREE.Mesh
  /** objects hidden with the bridges */
  bridgeObjects: THREE.Object3D[]
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const smooth = (t: number) => t * t * (3 - 2 * t)

// ---------- geometry of single parts ----------

function caseGeometry() {
  const { outerR, innerR, bottomZ, floorZ, topZ, seatZ, bezelR, round, lug } = CASE
  const profile: [number, number][] = [
    [0.001, bottomZ],
    [outerR - 0.12, bottomZ],
    [outerR, bottomZ + 0.12],
    [outerR, topZ - 0.08],
    [outerR - 0.08, topZ],
    [bezelR + 0.04, topZ],
    [bezelR, topZ - 0.04],
    [bezelR, seatZ],
    [innerR, seatZ],
    [innerR, floorZ],
    [0.001, floorZ],
    [0.001, bottomZ],
  ]
  const body = latheZ(filletPolyline(profile, round, 4), CASE.seg)
  const lugs: THREE.BufferGeometry[] = [body]
  for (const sx of [-1, 1])
    for (const sy of [-1, 1])
      lugs.push(
        roundedBox(lug.w, lug.len, lug.h, lug.r, 3).translate(sx * lug.x, sy * lug.y, lug.z),
      )
  return merge(lugs)
}

function crystalGeometry() {
  const { r, edgeZ, topZ, thick, rim } = CRYSTAL
  const N = 14
  const outer: V2[] = []
  for (let i = 0; i <= N; i++) {
    const rr = (r * i) / N
    outer.push([Math.max(0.001, rr), topZ - (topZ - edgeZ) * Math.pow(rr / r, 3)])
  }
  const inner = outer.map(([rr, z]) => [rr, z - thick] as V2).reverse()
  // the flat rim that sits in the case, then close the loop
  return latheZ(
    [
      ...outer,
      [r, edgeZ],
      [rim, edgeZ - thick * 1.4],
      [rim, edgeZ - thick * 1.4],
      ...inner.slice(0, -1),
      [0.001, topZ - thick],
      [0.001, topZ],
    ],
    CRYSTAL.seg,
  )
}

function handGeometry(
  h: { len: number; w: number; tail: number; hub: number },
  z: readonly [number, number],
) {
  const s = new THREE.Shape()
  const pts: V2[] = [
    [-0.3 * h.w, -h.tail],
    [0.3 * h.w, -h.tail],
    [0.5 * h.w, 0],
    [0.5 * h.w, 0.45 * h.len],
    [0, h.len],
    [-0.5 * h.w, 0.45 * h.len],
    [-0.5 * h.w, 0],
  ]
  s.moveTo(pts[0][0], pts[0][1])
  for (const p of pts.slice(1)) s.lineTo(p[0], p[1])
  s.closePath()
  const body = bevelExtrude(s, z[1] - z[0], HANDS.bevel, 2).translate(0, 0, mid(z))
  return merge([body, cylZ(h.hub, z[0], z[1], 24)])
}

/** The spiral of the mainspring with `nArbor` turns on the arbor and the rest against the wall. */
function springPoints(nArbor: number) {
  const { coreR, wallR, pitch, turns, perTurn, transition: T } = SPRING
  const nWall = turns - nArbor - T
  const r1 = coreR + pitch * nArbor
  const r2 = wallR - pitch * nWall
  const N = Math.round(turns * perTurn)
  const pts: { x: number; y: number; nx: number; ny: number }[] = []
  for (let i = 0; i <= N; i++) {
    const u = (turns * i) / N
    const r =
      u <= nArbor
        ? coreR + pitch * u
        : u <= nArbor + T
          ? lerp(r1, r2, smooth((u - nArbor) / T))
          : r2 + pitch * (u - nArbor - T)
    // the spring winds the other way round to the way the barrel turns
    const a = -u * TAU
    pts.push({ x: r * Math.cos(a), y: r * Math.sin(a), nx: Math.cos(a), ny: Math.sin(a) })
  }
  return pts
}

/** The ratchet wheel: a toothed rim with big windows, so the spring shows through. */
function ratchetGeometry() {
  const s = new THREE.Shape(
    gearOutline(TEETH.ratchet, MODULE.winding).map(([x, y]) => new THREE.Vector2(x, y)),
  )
  for (let i = 0; i < RATCHET.windows; i++) {
    const a = (i * TAU) / RATCHET.windows + Math.PI / RATCHET.windows
    const h = new THREE.Path()
    h.absarc(
      RATCHET.windowAt * Math.cos(a),
      RATCHET.windowAt * Math.sin(a),
      RATCHET.windowR,
      0,
      TAU,
      true,
    )
    s.holes.push(h)
  }
  const bore = new THREE.Path()
  bore.absarc(0, 0, RATCHET.bore, 0, TAU, true)
  s.holes.push(bore)
  return bevelExtrude(s, Z.ratchet[1] - Z.ratchet[0], 0.004, 2).translate(0, 0, mid(Z.ratchet))
}

function bridgeGeometry(id: string) {
  const def = BRIDGES[id]
  const [z0, z1] = Z.bridge
  const hulls = def.links.map(([i, j]) =>
    bevelExtrude(
      hullShape(def.nodes[i].p, def.nodes[i].r, def.nodes[j].p, def.nodes[j].r),
      z1 - z0,
      0.01,
      2,
    ).translate(0, 0, mid(Z.bridge)),
  )
  return merge(hulls)
}

function escapeWheelGeometry() {
  const s = new THREE.Shape(escapeWheelOutline().map(([x, y]) => new THREE.Vector2(x, y)))
  for (let i = 0; i < ESC_D.windows; i++) {
    const a = (i * TAU) / ESC_D.windows + Math.PI / ESC_D.windows
    const h = new THREE.Path()
    h.absarc(
      ESC_D.windowAt * Math.cos(a),
      ESC_D.windowAt * Math.sin(a),
      ESC_D.windowR,
      0,
      TAU,
      true,
    )
    s.holes.push(h)
  }
  const hole = new THREE.Path()
  hole.absarc(0, 0, ESC_D.bore, 0, TAU, true)
  s.holes.push(hole)
  const wheel = bevelExtrude(s, Z.escape[1] - Z.escape[0], 0.004, 2).translate(0, 0, mid(Z.escape))
  const pinion = gearZ(TEETH.escapePinion, MODULE.fourth, 0.012, Z.fourth[0], Z.fourth[1])
  return merge([wheel, pinion, cylZ(ARBOR.r, Z.pivotBottom, -0.02, ARBOR.seg)])
}

/** The fork in its own frame: pivot at the origin, +x towards the escape wheel. */
function forkGeometry() {
  const [z0, z1] = Z.escape
  const parts: THREE.BufferGeometry[] = []
  const centreOf = (side: 1 | -1) => {
    const poly = stoneLocal(side)
    return [
      poly.reduce((a, p) => a + p[0], 0) / poly.length,
      poly.reduce((a, p) => a + p[1], 0) / poly.length,
    ] as V2
  }
  for (const side of [1, -1] as const)
    parts.push(barXY([0, 0], centreOf(side), FORK_D.armW, z0, z1, 0.008))
  const lend = LEVER.leverLen + FORK_D.horn
  const bottom = LEVER.leverLen - 0.04
  const sl = FORK_D.slot / 2
  const lever = new THREE.Shape()
  lever.moveTo(0, -FORK_D.leverW0 / 2)
  lever.lineTo(-lend, -FORK_D.leverW1 / 2)
  lever.lineTo(-lend, -sl)
  lever.lineTo(-bottom, -sl)
  lever.lineTo(-bottom, sl)
  lever.lineTo(-lend, sl)
  lever.lineTo(-lend, FORK_D.leverW1 / 2)
  lever.lineTo(0, FORK_D.leverW0 / 2)
  lever.closePath()
  parts.push(bevelExtrude(lever, z1 - z0, 0.005, 2).translate(0, 0, mid(Z.escape)))
  parts.push(cylZ(FORK_D.hubR, z0, z1, 24))
  parts.push(cylZ(ARBOR.r, Z.pivotBottom, -0.02, ARBOR.seg))
  return merge(parts)
}

function stoneGeometry(side: 1 | -1) {
  const poly = stoneLocal(side)
  const s = new THREE.Shape(poly.map(([x, y]) => new THREE.Vector2(x, y)))
  return bevelExtrude(s, Z.escape[1] - Z.escape[0] + 0.006, 0.004, 2).translate(0, 0, mid(Z.escape))
}

function balanceGeometry() {
  const b = BALANCE_D
  const zr = Z.balanceRim
  const parts: THREE.BufferGeometry[] = []
  parts.push(new THREE.TorusGeometry(b.rimR, b.rimTube, 10, 96).translate(0, 0, mid(zr)))
  for (let i = 0; i < b.arms; i++) {
    const a = (i * TAU) / b.arms + Math.PI / 2
    parts.push(
      barXY([0, 0], [b.rimR * Math.cos(a), b.rimR * Math.sin(a)], b.armW, zr[0], zr[1], 0.01),
    )
  }
  parts.push(cylZ(b.hubR, zr[0], zr[1], 32))
  parts.push(cylZ(b.hubR * 0.6, zr[0] - 0.012, Z.hairspring[0], 24))
  parts.push(cylZ(b.rollerR, b.rollerZ[0], b.rollerZ[1], 48))
  parts.push(cylZ(b.staffR, Z.pivotBottom, -0.02, ARBOR.seg))
  return merge(parts)
}

// ---------- the scene ----------

export function buildWatch(looks: LookSystem): WatchScene {
  const geometries: THREE.BufferGeometry[] = []
  const g = <G extends THREE.BufferGeometry>(geo: G): G => (geometries.push(geo), geo)
  const parts: PartDef[] = []

  const mesh = (id: string, geo: THREE.BufferGeometry, role?: MaterialRole, tint?: number) => {
    const meta = partMeta(id)
    return looks.mesh(g(geo), role ?? meta.material, meta.group, tint ?? PART_TINT[id])
  }
  const instanced = (
    id: string,
    geo: THREE.BufferGeometry,
    matrices: THREE.Matrix4[],
    role?: MaterialRole,
    tint?: number,
    shared?: THREE.MeshPhysicalMaterial,
  ) => {
    const meta = partMeta(id)
    const mat = shared ?? looks.material(role ?? meta.material, meta.group, tint ?? PART_TINT[id])
    const im = new THREE.InstancedMesh(g(geo), mat, matrices.length)
    matrices.forEach((m, i) => im.setMatrixAt(i, m))
    im.instanceMatrix.needsUpdate = true
    looks.adopt(im)
    return im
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
  const at = (x: number, y: number, z = 0) => {
    const grp = new THREE.Group()
    grp.position.set(x, y, z)
    return grp
  }
  const place = (x: number, y: number, z: number, rz = 0, rx = 0) => {
    const o = new THREE.Object3D()
    o.position.set(x, y, z)
    o.rotation.set(rx, 0, rz)
    o.updateMatrix()
    return o.matrix.clone()
  }

  const root = new THREE.Group()
  const bridgeObjects: THREE.Object3D[] = []

  // ---------- case, crystal, dial ----------
  root.add(def('case', mesh('case', caseGeometry())))
  const crystal = mesh('crystal', crystalGeometry())
  // the glass is see-through and never in the way of picking what is behind it
  crystal.raycast = () => {}
  root.add(def('crystal', crystal))

  const dial = new THREE.Group()
  dial.add(mesh('dial', discZ(DIAL_D.hole, DIAL_D.r, Z.dial[0], Z.dial[1], DIAL_D.bevel, 120)))
  const sub = mesh(
    'dial',
    cylZ(DIAL_D.sub.r, Z.dial[1] - 0.002, Z.dial[1] + DIAL_D.sub.recess, 64),
    'paint',
    TINT.subdial,
  )
  sub.position.set(POS.fourth[0], POS.fourth[1], 0)
  dial.add(sub)
  const zTop = Z.dial[1]
  const mk = DIAL_D.marker
  const markers: THREE.Matrix4[] = []
  for (let i = 0; i < mk.count; i++) {
    const a = (i * TAU) / mk.count
    markers.push(place(mk.r * Math.sin(a), mk.r * Math.cos(a), zTop + mk.h / 2, -a))
  }
  dial.add(instanced('dial', roundedBox(mk.w, mk.len, mk.h, mk.h * 0.4, 2), markers, 'brass'))
  const tk = DIAL_D.tick
  const ticks: THREE.Matrix4[] = []
  for (let i = 0; i < tk.count; i++) {
    const a = (i * TAU) / tk.count
    ticks.push(place(tk.r * Math.sin(a), tk.r * Math.cos(a), zTop + tk.h / 2, -a))
  }
  dial.add(instanced('dial', new THREE.BoxGeometry(tk.w, tk.len, tk.h), ticks, 'chrome'))
  const st = DIAL_D.sub
  const subTicks: THREE.Matrix4[] = []
  for (let i = 0; i < st.count; i++) {
    const a = (i * TAU) / st.count
    subTicks.push(
      place(
        POS.fourth[0] + st.tickR * Math.sin(a),
        POS.fourth[1] + st.tickR * Math.cos(a),
        zTop + st.recess + 0.003,
        -a,
      ),
    )
  }
  dial.add(
    instanced('dial', new THREE.BoxGeometry(st.tickW, st.tickLen, 0.006), subTicks, 'chrome'),
  )
  root.add(def('dial', dial))

  // ---------- hands ----------
  const hand = (id: string, h: typeof HANDS.hour, z: readonly [number, number], pos: V2) => {
    const grp = at(pos[0], pos[1])
    grp.add(mesh(id, handGeometry(h, z)))
    root.add(def(id, grp))
    return grp
  }
  const hourHand = hand('hour-hand', HANDS.hour, Z.hourHand, POS.centre)
  const minuteHand = hand('minute-hand', HANDS.minute, Z.minuteHand, POS.centre)
  const secondsHand = hand('seconds-hand', HANDS.seconds, Z.secondsHand, POS.fourth)

  // ---------- main plate ----------
  root.add(
    def(
      'main-plate',
      mesh('main-plate', discZ(0.001, PLATE.r, Z.plate[0], Z.plate[1], PLATE.bevel, 120)),
    ),
  )

  // ---------- barrel and spring ----------
  const barrel = at(POS.barrel[0], POS.barrel[1])
  const bd = BARREL_D
  barrel.add(
    mesh(
      'barrel',
      merge([
        gearZ(
          TEETH.barrel,
          MODULE.barrel,
          bd.teethBore,
          Z.barrelTeeth[0],
          Z.barrelTeeth[1],
          0,
          bd.bevel,
        ),
        ringZ(bd.wallIn, bd.wallOut, Z.barrelDrum[0], Z.barrelDrum[1], 96),
        discZ(bd.hubR, bd.wallOut, Z.barrelDrum[0], Z.barrelDrum[0] + bd.floor, 0.004, 96),
        ringZ(0.03, bd.hubR, Z.barrelDrum[0], Z.barrelDrum[1], 32),
      ]),
    ),
  )
  root.add(def('barrel', barrel))

  const springLevels: THREE.BufferGeometry[] = []
  for (let k = 0; k < SPRING_LEVELS; k++)
    springLevels.push(
      g(
        ribbonGeometry(
          springPoints(SPRING.arborMin + k),
          SPRING.thick / 2,
          SPRING.z[0],
          SPRING.z[1],
        ),
      ),
    )
  const spring = looks.mesh(
    springLevels[SPRING_LEVELS >> 1],
    partMeta('mainspring').material,
    partMeta('mainspring').group,
  )
  const springGrp = at(POS.barrel[0], POS.barrel[1])
  springGrp.add(spring)
  root.add(def('mainspring', springGrp))

  // ---------- gear train ----------
  const arbor = (top: number) => cylZ(ARBOR.r, Z.pivotBottom, top, ARBOR.seg)

  const centre = at(POS.centre[0], POS.centre[1])
  centre.add(
    mesh(
      'centre-wheel',
      merge([
        gearZ(TEETH.centre, MODULE.centre, 0.012, Z.centre[0], Z.centre[1], 5),
        gearZ(TEETH.centrePinion, MODULE.barrel, 0.012, Z.barrelTeeth[0], Z.barrelTeeth[1]),
        arbor(0.03),
      ]),
    ),
  )
  root.add(def('centre-wheel', centre))

  const third = at(POS.third[0], POS.third[1])
  third.add(
    mesh(
      'third-wheel',
      merge([
        gearZ(TEETH.third, MODULE.third, 0.012, Z.third[0], Z.third[1], 5),
        gearZ(TEETH.thirdPinion, MODULE.centre, 0.012, Z.centre[0], Z.centre[1]),
        arbor(-0.02),
      ]),
    ),
  )
  root.add(def('third-wheel', third))

  const fourth = at(POS.fourth[0], POS.fourth[1])
  fourth.add(
    mesh(
      'fourth-wheel',
      merge([
        gearZ(TEETH.fourth, MODULE.fourth, 0.012, Z.fourth[0], Z.fourth[1], 5),
        gearZ(TEETH.fourthPinion, MODULE.third, 0.012, Z.third[0], Z.third[1]),
        cylZ(ARBOR.r, Z.pivotBottom, Z.secondsHand[1] + 0.006, ARBOR.seg),
      ]),
    ),
  )
  root.add(def('fourth-wheel', fourth))

  // ---------- escapement ----------
  const escape = at(POS.escape[0], POS.escape[1])
  escape.add(mesh('escape-wheel', escapeWheelGeometry()))
  root.add(def('escape-wheel', escape))

  const fork = at(POS.fork[0], POS.fork[1])
  fork.add(mesh('pallet-fork', forkGeometry()))
  for (const side of [1, -1] as const)
    fork.add(mesh('pallet-fork', stoneGeometry(side), 'paint', TINT.ruby))
  root.add(def('pallet-fork', fork))

  // ---------- balance and hairspring ----------
  const balance = at(POS.balance[0], POS.balance[1])
  const balanceMesh = mesh('balance-wheel', balanceGeometry())
  balance.add(balanceMesh)
  const bj = BALANCE_D
  const jewelPin = mesh(
    'balance-wheel',
    cylZ(bj.jewelHalfW, bj.jewelZ[0], bj.jewelZ[1], 16),
    'paint',
    TINT.ruby,
  )
  jewelPin.position.set(
    LEVER.jewelR * Math.cos(bj.restAngle),
    LEVER.jewelR * Math.sin(bj.restAngle),
    0,
  )
  balance.add(jewelPin)
  const timing: THREE.Matrix4[] = []
  for (let i = 0; i < bj.screws; i++) {
    const a = (i * TAU) / bj.screws
    timing.push(
      place((bj.rimR + 0.012) * Math.cos(a), (bj.rimR + 0.012) * Math.sin(a), mid(Z.balanceRim), a),
    )
  }
  const timingMesh = instanced(
    'balance-wheel',
    new THREE.CylinderGeometry(bj.screwR, bj.screwR, bj.screwH, 12).rotateZ(Math.PI / 2),
    timing,
    'steel',
  )
  balance.add(timingMesh)
  const blurDisc = mesh(
    'balance-wheel',
    cylZ(bj.rimR + bj.rimTube, Z.balanceRim[0] + 0.004, Z.balanceRim[0] + 0.01, 64),
    'glass',
  )
  blurDisc.visible = false
  blurDisc.raycast = () => {}
  balance.add(blurDisc)
  root.add(def('balance-wheel', balance))

  // hairspring: a ribbon whose points are rewritten for every balance angle
  const h = HAIR
  const hN = Math.round(h.turns * h.perTurn)
  const hairPts = Array.from({ length: hN + 1 }, () => ({ x: 0, y: 0, nx: 0, ny: 0 }))
  const writeSpiral = (theta: number) => {
    const phi = h.turns * TAU
    for (let i = 0; i <= hN; i++) {
      const u = i / hN
      const r = lerp(h.r0, h.r1, u)
      const a = h.stud - phi + phi * u + theta * (1 - u)
      const p = hairPts[i]
      p.x = r * Math.cos(a)
      p.y = r * Math.sin(a)
      p.nx = Math.cos(a)
      p.ny = Math.sin(a)
    }
  }
  writeSpiral(0)
  const hairGeo = g(ribbonGeometry(hairPts, h.halfW, Z.hairspring[0], Z.hairspring[1]))
  const writeHair = (theta: number) => {
    writeSpiral(theta)
    const pos = hairGeo.getAttribute('position') as THREE.BufferAttribute
    fillRibbon(pos.array as Float32Array, hairPts, h.halfW, Z.hairspring[0], Z.hairspring[1])
    pos.needsUpdate = true
  }
  const hair = new THREE.Group()
  hair.position.set(POS.balance[0], POS.balance[1], 0)
  const hairMesh = looks.mesh(
    hairGeo,
    partMeta('hairspring').material,
    partMeta('hairspring').group,
  )
  hairMesh.frustumCulled = false
  const stud = mesh('hairspring', cylZ(0.016, Z.hairspring[0] - 0.004, Z.bridge[0], 16))
  stud.position.set(h.r1 * Math.cos(h.stud), h.r1 * Math.sin(h.stud), 0)
  hair.add(hairMesh, stud)
  root.add(def('hairspring', hair))

  // ---------- bridges, jewels, screws ----------
  for (const id of Object.keys(BRIDGES)) {
    const m = mesh(id, bridgeGeometry(id))
    root.add(def(id, m))
    bridgeObjects.push(m)
  }
  const jewelGeo = latheZ(
    (() => {
      const { r, hole, h: hh } = JEWEL
      return [
        [hole, -hh / 2],
        [r - 0.01, -hh / 2],
        [r, -hh / 2 + 0.006],
        [r, hh / 2 - 0.008],
        [r - 0.012, hh / 2],
        [hole + 0.008, hh / 2],
        [hole, hh / 2 - 0.006],
        [hole, -hh / 2],
      ] as V2[]
    })(),
    JEWEL.seg,
  )
  const pivots = [POS.centre, POS.barrel, POS.third, POS.fourth, POS.escape, POS.fork, POS.balance]
  const jewelMat = looks.material(
    partMeta('jewels').material,
    partMeta('jewels').group,
    PART_TINT.jewels,
  )
  const jewelsTop = instanced(
    'jewels',
    jewelGeo,
    pivots.map((p) => place(p[0], p[1], Z.bridge[1] + 0.002)),
    undefined,
    undefined,
    jewelMat,
  )
  const jewelsBottom = new THREE.InstancedMesh(jewelGeo, jewelMat, pivots.length)
  pivots.forEach((p, i) => jewelsBottom.setMatrixAt(i, place(p[0], p[1], Z.plate[1] - 0.004)))
  looks.adopt(jewelsBottom)
  const jewels = new THREE.Group()
  jewels.add(jewelsTop, jewelsBottom)
  root.add(def('jewels', jewels))
  bridgeObjects.push(jewelsTop)

  const slotGap = 0.009
  const halfHead = (flip: boolean) => {
    const a0 = Math.asin(slotGap / 2 / SCREW.r)
    const s = new THREE.Shape()
    s.moveTo(SCREW.r * Math.cos(a0), slotGap / 2)
    s.absarc(0, 0, SCREW.r, a0, Math.PI - a0, false)
    s.closePath()
    const geo = bevelExtrude(s, SCREW.h, 0.003, 2)
    if (flip) geo.rotateZ(Math.PI)
    return geo.translate(0, 0, SCREW.h / 2)
  }
  const screwPos: V2[] = Object.values(BRIDGES).flatMap((b) =>
    b.nodes.filter((n) => n.screw).map((n) => n.p),
  )
  const screws = instanced(
    'screws',
    merge([halfHead(false), halfHead(true)]),
    screwPos.map((p, i) => place(p[0], p[1], Z.bridge[1], i * 0.9)),
  )
  root.add(def('screws', screws))
  bridgeObjects.push(screws)

  // ---------- winding: ratchet, crown wheel, stem, crown ----------
  const ratchet = at(POS.barrel[0], POS.barrel[1])
  ratchet.add(
    mesh(
      'ratchet-wheel',
      merge([
        ratchetGeometry(),
        cylZ(RATCHET.arborR, Z.pivotBottom, RATCHET.arborTop, 20),
        cylZ(SPRING.coreR, SPRING.z[0], SPRING.z[1], 32),
      ]),
    ),
  )
  root.add(def('ratchet-wheel', ratchet))

  const crownWheel = at(POS.crownWheel[0], POS.crownWheel[1])
  const cw = CROWN_WHEEL
  crownWheel.add(
    mesh(
      'crown-wheel',
      merge([
        gearZ(TEETH.crownWheel, MODULE.winding, cw.bore, Z.ratchet[0], Z.ratchet[1]),
        cylZ(0.02, Z.plate[1], Z.ratchet[1] + 0.012, 16),
      ]),
    ),
  )
  const faceTeeth: THREE.Matrix4[] = []
  for (let i = 0; i < cw.faceTeeth; i++) {
    const a = (i * TAU) / cw.faceTeeth
    faceTeeth.push(
      place(cw.faceR * Math.cos(a), cw.faceR * Math.sin(a), Z.ratchet[1] + cw.faceH / 2, a),
    )
  }
  crownWheel.add(
    instanced('crown-wheel', roundedBox(0.03, cw.faceW, cw.faceH, 0.004, 2), faceTeeth),
  )
  root.add(def('crown-wheel', crownWheel))

  const pinionX = POS.crownWheel[0] + cw.faceR
  const stem = at(0, 0, Z.stem)
  const pinionGeo = gearGeometry({
    teeth: TEETH.windingPinion,
    module: MODULE.face,
    width: STEM.pinionLen,
    bore: 0.012,
  })
  pinionGeo.translate(pinionX, 0, 0)
  const rod = cylX(STEM.r, STEM.x[1] - STEM.x[0], 20)
  rod.translate((STEM.x[0] + STEM.x[1]) / 2, 0, 0)
  stem.add(mesh('stem', merge([pinionGeo, rod])))
  root.add(def('stem', stem))

  const crown = at(0, 0, Z.stem)
  const cr = CROWN
  const [x0, x1] = cr.x
  crown.add(
    mesh(
      'crown',
      latheX(
        filletPolyline(
          [
            [0.001, x0],
            [cr.r * 0.78, x0],
            [cr.r, x0 + 0.05],
            [cr.r, x1 - 0.06],
            [cr.r * 0.86, x1],
            [0.001, x1],
          ],
          0.035,
          5,
        ),
        64,
      ),
    ),
  )
  const flutes: THREE.Matrix4[] = []
  for (let i = 0; i < cr.flutes; i++) {
    const a = (i * TAU) / cr.flutes
    flutes.push(place((x0 + x1) / 2 + 0.01, cr.r * Math.cos(a), cr.r * Math.sin(a), 0, a))
  }
  crown.add(instanced('crown', roundedBox(x1 - x0 - 0.14, cr.fluteH, cr.fluteW, 0.008, 2), flutes))
  root.add(def('crown', crown))

  // ---------- motion works ----------
  const mo = MOTION
  const cannon = at(POS.centre[0], POS.centre[1])
  cannon.add(
    mesh(
      'cannon-pinion',
      merge([
        gearZ(TEETH.cannon, MODULE.cannon, 0.012, Z.minuteWheel[0], Z.minuteWheel[1]),
        cylZ(mo.cannonTubeR, mo.cannonTube[0], mo.cannonTube[1], 24),
      ]),
    ),
  )
  root.add(def('cannon-pinion', cannon))

  const minuteWheel = at(POS.minuteWheel[0], POS.minuteWheel[1])
  minuteWheel.add(
    mesh(
      'minute-wheel',
      merge([
        gearZ(TEETH.minuteWheel, MODULE.cannon, 0.012, Z.minuteWheel[0], Z.minuteWheel[1], 4),
        gearZ(TEETH.minutePinion, MODULE.hour, 0.012, Z.hourWheel[0], Z.hourWheel[1]),
        cylZ(mo.studR, mo.stud[0], mo.stud[1], 12),
      ]),
    ),
  )
  root.add(def('minute-wheel', minuteWheel))

  const hourWheel = at(POS.centre[0], POS.centre[1])
  hourWheel.add(
    mesh(
      'hour-wheel',
      merge([
        gearZ(TEETH.hourWheel, MODULE.hour, mo.boreHour, Z.hourWheel[0], Z.hourWheel[1], 4),
        ringZ(mo.boreHour, mo.pipeR, mo.pipe[0], mo.pipe[1], 32),
      ]),
    ),
  )
  root.add(def('hour-wheel', hourWheel))

  const blurMats = [balanceMesh, timingMesh, hairMesh, stud].map(
    (m) => m.material as THREE.MeshPhysicalMaterial,
  )

  return {
    root,
    parts,
    geometries,
    looks,
    barrel,
    centre,
    third,
    fourth,
    escape,
    fork,
    balance,
    ratchet,
    crownWheel,
    stem,
    crown,
    cannon,
    minuteWheel,
    hourWheel,
    hourHand,
    minuteHand,
    secondsHand,
    spring,
    springLevels,
    hairGeo,
    writeHair,
    crystalMat: crystal.material as THREE.MeshPhysicalMaterial,
    blurMats,
    blurDisc,
    bridgeObjects,
  }
}
