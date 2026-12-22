// Builds the water-heater scene graph. All numbers come from spec.ts.
import * as THREE from 'three'
import {
  bentPipe,
  bevelExtrude,
  cylX,
  latheX,
  mergeGeometries,
  roundedBox,
  roundedBoxBetween,
  roundedRectShape,
  splineHose,
} from '@/kit'
import type { LookSystem } from '@/stage/looks'
import type { PartDef } from '../../types'
import type { HeatId } from './model'
import { PART_TINT, partMeta } from './parts'
import { DIMS, REED, WIRES } from './spec'

const { segments } = DIMS

export interface HeaterScene {
  root: THREE.Group
  parts: PartDef[]
  geometries: THREE.BufferGeometry[]
  /** rotates about Y: the tap lever */
  tapHandle: THREE.Group
  /** rises with the flow */
  piston: THREE.Group
  magnet: THREE.Group
  /** unit-height helix scaled in Y between the piston and the top of the sensor */
  spring: THREE.Group
  /** moves up to touch the upper lead when the reed switch closes */
  reedLower: THREE.Group
  /** rotates about Y */
  knob: THREE.Group
  /** flips inside out when the thermal cut-out opens (scale.x) */
  disc: THREE.Group
  /** lifts when the relief valve opens */
  poppet: THREE.Group
  /** tilts about X */
  lever: THREE.Group
  /** moves along Z when pressed */
  testButton: THREE.Group
  earthWire: THREE.Object3D
  drops: THREE.InstancedMesh
  /** materials that change colour with temperature */
  heat: Record<HeatId, THREE.MeshStandardMaterial>
  elementMat: THREE.MeshStandardMaterial
}

/** Closed outline of a thin shell: the outer profile followed by the same profile pushed in by `wall`. */
export function shellProfile(outer: [number, number][], wall: number): [number, number][] {
  const inner = outer.map((p, i) => {
    const a = outer[Math.max(0, i - 1)]
    const b = outer[Math.min(outer.length - 1, i + 1)]
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
    const tx = (b[0] - a[0]) / len
    const ty = (b[1] - a[1]) / len
    return [Math.max(0, p[0] - ty * wall), p[1] + tx * wall] as [number, number]
  })
  return [...outer, ...inner.reverse()]
}

const lathe = (profile: [number, number][], seg: number) =>
  new THREE.LatheGeometry(
    profile.map(([r, y]) => new THREE.Vector2(r, y)),
    seg,
  )

/** A helix of unit height along Y. */
class Helix extends THREE.Curve<THREE.Vector3> {
  constructor(
    private r: number,
    private turns: number,
  ) {
    super()
  }
  getPoint(t: number, target = new THREE.Vector3()) {
    const a = Math.PI * 2 * this.turns * t
    return target.set(this.r * Math.cos(a), t, this.r * Math.sin(a))
  }
}

export function buildHeater(looks: LookSystem): HeaterScene {
  const geometries: THREE.BufferGeometry[] = []
  const g = <G extends THREE.BufferGeometry>(geo: G): G => (geometries.push(geo), geo)
  const parts: PartDef[] = []
  const mats = new Map<string, THREE.MeshStandardMaterial>()

  /** one material per part, shared by every mesh of the part */
  const mat = (id: string) => {
    let m = mats.get(id)
    if (!m) {
      const meta = partMeta(id)
      m = looks.material(meta.material, meta.group, PART_TINT[id])
      mats.set(id, m)
    }
    return m
  }
  const mesh = (id: string, geo: THREE.BufferGeometry) => {
    const m = new THREE.Mesh(geo, mat(id))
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
  const dummy = new THREE.Object3D()
  const root = new THREE.Group()

  // ---------- wall and socket ----------
  const w = DIMS.wall
  root.add(def('wall', mesh('wall', g(roundedBoxBetween(w.x, w.y, w.z, w.round)))))

  const so = DIMS.socket
  const socket = mesh('wall-socket', g(roundedBox(so.w, so.h, 0.08, so.round)))
  socket.position.set(so.x, so.y, DIMS.wall.z[1] + 0.04 - 0.002)
  root.add(def('wall-socket', socket))

  // ---------- housing: a soft white ring, a back plate and a front cover with openings ----------
  const H = DIMS.housing
  const [x0, x1] = H.x
  const [y0, y1] = H.y
  const ringZ0 = H.z[0] + H.backT
  const ringZ1 = H.z[1] - H.coverT
  const housing = new THREE.Group()
  const ringShape = roundedRectShape(x0, x1, y0, y1, H.corner)
  ringShape.holes.push(
    roundedRectShape(x0 + H.shell, x1 - H.shell, y0 + H.shell, y1 - H.shell, H.corner - H.shell),
  )
  const ring = mesh('housing', g(bevelExtrude(ringShape, ringZ1 - ringZ0, H.ringBevel)))
  ring.position.z = (ringZ0 + ringZ1) / 2
  const back = mesh(
    'housing',
    g(bevelExtrude(roundedRectShape(x0, x1, y0, y1, H.corner), H.backT, H.bevel)),
  )
  back.position.z = H.z[0] + H.backT / 2
  const coverShape = roundedRectShape(x0, x1, y0, y1, H.corner)
  const th = H.testHole
  coverShape.holes.push(new THREE.Path().absarc(th.x, th.y, th.r, 0, Math.PI * 2, true))
  const lh = H.leverHole
  coverShape.holes.push(
    roundedRectShape(lh.x - lh.w / 2, lh.x + lh.w / 2, lh.y - lh.h / 2, lh.y + lh.h / 2, lh.w / 2),
  )
  const cover = mesh('housing', g(bevelExtrude(coverShape, H.coverT, H.bevel)))
  cover.position.z = H.z[1] - H.coverT / 2
  housing.add(ring, back, cover)
  root.add(def('housing', housing))

  // ---------- temperature knob on top ----------
  const K = DIMS.knob
  const knob = new THREE.Group()
  knob.position.set(K.x, y1, K.z)
  const knobProfile: [number, number][] = [
    [0, 0],
    [K.r + 0.03, 0],
    [K.r + 0.03, K.skirt - 0.02],
    [K.r, K.skirt + 0.02],
    [K.r, K.h - 0.03],
    [K.r - 0.03, K.h],
    [0, K.h],
  ]
  knob.add(mesh('temp-knob', g(lathe(knobProfile, segments.round))))
  const pointer = mesh('temp-knob', g(roundedBox(K.pointerW, 0.03, K.pointerL, 0.012)))
  pointer.position.set(0, K.h, K.r - K.pointerL / 2 - 0.03)
  knob.add(pointer)
  root.add(def('temp-knob', knob))

  // ---------- tap: valve body in the supply pipe and a lever ----------
  const T = DIMS.tap
  const valve = new THREE.Group()
  valve.position.set(T.x, T.y, T.z)
  const half = T.bodyLen / 2
  valve.add(
    mesh(
      'tap-valve',
      g(
        latheX(
          [
            [T.bodyR * 0.7, -half],
            [T.bodyR * 1.1, -half + 0.04],
            [T.bodyR * 1.1, -half + 0.1],
            [T.bodyR, -half + 0.14],
            [T.bodyR, half - 0.14],
            [T.bodyR * 1.1, half - 0.1],
            [T.bodyR * 1.1, half - 0.04],
            [T.bodyR * 0.7, half],
          ],
          segments.round,
        ),
      ),
    ),
  )
  const stem = mesh(
    'tap-valve',
    g(new THREE.CylinderGeometry(T.stemR, T.stemR, T.stemH, segments.small)),
  )
  stem.position.y = T.bodyR + T.stemH / 2 - 0.02
  valve.add(stem)
  root.add(def('tap-valve', valve))

  const tapHandle = new THREE.Group()
  tapHandle.position.set(T.x, T.y + T.bodyR + T.stemH, T.z)
  const hub = mesh('tap-handle', g(new THREE.CylinderGeometry(0.09, 0.09, 0.07, segments.small)))
  const bar = mesh('tap-handle', g(roundedBox(T.leverLen, 0.045, 0.075, 0.02)))
  bar.position.set(-T.leverLen / 2 + 0.04, 0, 0)
  const grip = mesh('tap-handle', g(new THREE.SphereGeometry(T.leverGrip, segments.small, 10)))
  grip.position.set(-T.leverLen + 0.04, 0, 0)
  tapHandle.add(hub, bar, grip)
  root.add(def('tap-handle', tapHandle))

  // ---------- inlet pipe ----------
  root.add(
    def(
      'inlet-pipe',
      mesh('inlet-pipe', g(bentPipe(DIMS.inletPath, DIMS.pipe.r, DIMS.pipe.bend, segments.tube))),
    ),
  )

  // ---------- flow sensor: a cut tube, a piston with a magnet, a return spring, a reed switch ----------
  const S = DIMS.sensor
  const sensor = new THREE.Group()
  sensor.position.set(S.x, 0, 0)
  const [sy0, sy1] = S.y
  const sensorOuter: [number, number][] = [
    [S.nipple.r, sy0 - S.nipple.h],
    [S.nipple.r, sy0],
    [S.r, sy0 + 0.04],
    [S.r, sy1 - 0.04],
    [S.nipple.r, sy1],
    [S.nipple.r, sy1 + S.nipple.h],
  ]
  sensor.add(mesh('flow-sensor', g(lathe(shellProfile(sensorOuter, S.wall), segments.round))))
  root.add(def('flow-sensor', sensor))

  const P = S.piston
  const piston = new THREE.Group()
  piston.position.set(S.x, P.y, 0)
  piston.add(
    mesh(
      'flow-piston',
      g(
        lathe(
          [
            [0, 0],
            [P.r - 0.025, 0],
            [P.r, 0.025],
            [P.r, P.h - 0.025],
            [P.r - 0.025, P.h],
            [0, P.h],
          ],
          segments.round,
        ),
      ),
    ),
  )
  const rod = mesh(
    'flow-piston',
    g(new THREE.CylinderGeometry(P.rodR, P.rodR, P.rodH, segments.small)),
  )
  rod.position.y = P.h + P.rodH / 2
  piston.add(rod)
  root.add(def('flow-piston', piston))

  const magnet = new THREE.Group()
  magnet.position.set(S.x, P.y - S.magnet.h / 2, 0)
  magnet.add(
    mesh(
      'flow-magnet',
      g(new THREE.CylinderGeometry(S.magnet.r, S.magnet.r, S.magnet.h, segments.round)),
    ),
  )
  root.add(def('flow-magnet', magnet))

  const spring = new THREE.Group()
  spring.position.set(S.x, P.y + P.h, 0)
  spring.add(
    mesh(
      'flow-spring',
      g(
        new THREE.TubeGeometry(
          new Helix(S.spring.r, S.spring.turns),
          S.spring.turns * 16,
          S.spring.wire,
          segments.spring,
          false,
        ),
      ),
    ),
  )
  root.add(def('flow-spring', spring))

  const R = DIMS.reed
  const reed = new THREE.Group()
  reed.position.set(REED.x, 0, 0)
  const leadGeo = g(new THREE.CylinderGeometry(R.wire / 2, R.wire / 2, R.len, 8))
  const tipGeo = g(roundedBox(R.tip, 0.012, 0.03, 0.005))
  const upper = new THREE.Group()
  const upperLead = mesh('reed-switch', leadGeo)
  upperLead.position.y = REED.topY - R.len / 2
  const upperTip = mesh('reed-switch', tipGeo)
  upperTip.position.set(R.tip / 2 - R.wire / 2, REED.y + R.gap / 2 + 0.006, 0)
  upper.add(upperLead, upperTip)
  const reedLower = new THREE.Group()
  const lowerLead = mesh('reed-switch', leadGeo)
  lowerLead.position.y = REED.botY + R.len / 2
  const lowerTip = mesh('reed-switch', tipGeo)
  lowerTip.position.set(R.tip / 2 - R.wire / 2, REED.y - R.gap / 2 - 0.006, 0)
  reedLower.add(lowerLead, lowerTip)
  reed.add(upper, reedLower)
  root.add(def('reed-switch', reed))

  // ---------- connecting pipe ----------
  root.add(
    def(
      'connecting-pipe',
      mesh(
        'connecting-pipe',
        g(bentPipe(DIMS.connectPath, DIMS.pipe.r, DIMS.pipe.bend, segments.tube)),
      ),
    ),
  )

  // ---------- heating chamber (cut), water inside, element ----------
  const C = DIMS.chamber
  const [cy0, cy1] = C.y
  const chamber = new THREE.Group()
  chamber.position.set(C.x, 0, 0)
  const chamberOuter: [number, number][] = [
    [0, cy0],
    [C.r * 0.65, cy0],
    [C.r * 0.95, cy0 + 0.06],
    [C.r, cy0 + 0.16],
    [C.r, C.flangeY[0]],
    [C.flangeR, C.flangeY[0] + 0.03],
    [C.flangeR, cy1],
    [0, cy1],
  ]
  chamber.add(mesh('heating-chamber', g(lathe(shellProfile(chamberOuter, C.wall), segments.round))))
  const boss = mesh('heating-chamber', g(cylX(C.boss.r, C.boss.len, segments.small)))
  boss.position.set(-C.r - C.boss.len / 2 + 0.02, C.boss.y, 0)
  chamber.add(boss)
  root.add(def('heating-chamber', chamber))

  const Wt = DIMS.water
  const water = mesh(
    'chamber-water',
    g(
      lathe(
        [
          [0, Wt.y[0]],
          [Wt.r, Wt.y[0]],
          [Wt.r, Wt.y[1]],
          [0, Wt.y[1]],
        ],
        segments.round,
      ),
    ),
  )
  water.position.x = C.x
  root.add(def('chamber-water', water))

  const E = DIMS.element
  const angle0 = (3 * Math.PI) / 2
  const N = Math.round(E.turns * E.pointsPerTurn)
  const elementPts: THREE.Vector3[] = [
    new THREE.Vector3(0, E.postTop, 0),
    new THREE.Vector3(0, E.y[0] - 0.05, 0),
    new THREE.Vector3(
      0.5 * E.coilR * Math.cos(angle0),
      E.y[0] - 0.02,
      0.5 * E.coilR * Math.sin(angle0),
    ),
  ]
  for (let i = 0; i <= N; i++) {
    const a = angle0 + (Math.PI * 2 * E.turns * i) / N
    elementPts.push(
      new THREE.Vector3(
        E.coilR * Math.cos(a),
        E.y[0] + ((E.y[1] - E.y[0]) * i) / N,
        E.coilR * Math.sin(a),
      ),
    )
  }
  elementPts.push(
    new THREE.Vector3(0, (E.y[1] + E.postTop) / 2, E.rearZ),
    new THREE.Vector3(0, E.postTop, E.rearZ),
  )
  const element = mesh(
    'heating-element',
    g(
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3(elementPts, false, 'centripetal'),
        elementPts.length * 4,
        E.tubeR,
        segments.small,
        false,
      ),
    ),
  )
  element.position.x = C.x
  root.add(def('heating-element', element))

  // ---------- thermal cut-out: a cup on the side of the chamber with a snap-action bimetal disc ----------
  const U = DIMS.cutout
  const cutout = new THREE.Group()
  cutout.position.set(0, U.y, 0)
  const cutOuter: [number, number][] = [
    [0, U.x[0]],
    [U.r - 0.03, U.x[0]],
    [U.r, U.x[0] + 0.035],
    [U.r, U.x[1]],
  ]
  cutout.add(mesh('thermal-cutout', g(latheX(shellProfile(cutOuter, U.wall), segments.round))))
  root.add(def('thermal-cutout', cutout))

  const disc = new THREE.Group()
  disc.position.set(U.disc.x, U.y, 0)
  disc.add(
    mesh(
      'bimetal-disc',
      g(
        latheX(
          [
            [U.disc.r, 0],
            [U.disc.r * 0.72, U.disc.dome * 0.55],
            [U.disc.r * 0.32, U.disc.dome * 0.92],
            [0, U.disc.dome],
          ],
          segments.round,
        ),
      ),
    ),
  )
  root.add(def('bimetal-disc', disc))

  // ---------- pressure relief valve ----------
  const V = DIMS.relief
  const relief = new THREE.Group()
  relief.position.set(C.x + V.dx, cy1, V.dz)
  const nut = mesh('relief-valve', g(new THREE.CylinderGeometry(V.nutR, V.nutR, V.nutH, 6)))
  nut.position.y = V.nutH / 2
  const stemBody = mesh(
    'relief-valve',
    g(new THREE.CylinderGeometry(V.bodyR, V.bodyR, V.bodyH, segments.small)),
  )
  stemBody.position.y = V.nutH + V.bodyH / 2
  const poppet = new THREE.Group()
  poppet.position.y = V.nutH + V.bodyH
  const cap = mesh(
    'relief-valve',
    g(
      lathe(
        [
          [0, 0],
          [V.capR, 0],
          [V.capR, V.capH * 0.6],
          [V.capR * 0.6, V.capH],
          [0, V.capH],
        ],
        segments.small,
      ),
    ),
  )
  poppet.add(cap)
  relief.add(nut, stemBody, poppet)
  root.add(def('relief-valve', relief))

  // ---------- outlet pipe ----------
  root.add(
    def(
      'outlet-pipe',
      mesh('outlet-pipe', g(bentPipe(DIMS.outletPath, DIMS.pipe.r, DIMS.pipe.bend, segments.tube))),
    ),
  )

  // ---------- ELCB: body, test button, reset lever ----------
  const B = DIMS.elcb
  const elcb = mesh('elcb', g(roundedBoxBetween(B.x, B.y, B.z, B.round)))
  root.add(def('elcb', elcb))

  const testButton = new THREE.Group()
  testButton.position.set(H.testHole.x, H.testHole.y, 0)
  const btn = mesh(
    'test-button',
    g(
      new THREE.CylinderGeometry(B.button.r, B.button.r, B.button.len, segments.small).rotateX(
        Math.PI / 2,
      ),
    ),
  )
  btn.position.z = B.z[1] - 0.05 + B.button.len / 2
  testButton.add(btn)
  root.add(def('test-button', testButton))

  const lever = new THREE.Group()
  lever.position.set(H.leverHole.x, H.leverHole.y, B.z[1])
  const stick = mesh('reset-lever', g(roundedBox(B.lever.w, B.lever.d, B.lever.len, 0.03)))
  stick.position.z = B.lever.len / 2
  lever.add(stick)
  root.add(def('reset-lever', lever))

  // ---------- internal wiring: one merged mesh ----------
  const wireGeos = WIRES.map((p) => splineHose(p, DIMS.wiring.r, 6))
  const wiring = mesh('wiring', g(mergeGeometries(wireGeos)))
  for (const geo of wireGeos) geo.dispose()
  root.add(def('wiring', wiring))

  // ---------- earth wire: from the chamber to the cord ----------
  const EW = DIMS.earthWire
  const earthParts = [
    splineHose(EW.path, EW.r, 6),
    new THREE.SphereGeometry(EW.r * 2, 10, 8).translate(...EW.path[0]),
  ]
  const earth = mesh('earth-wire', g(mergeGeometries(earthParts)))
  for (const geo of earthParts) geo.dispose()
  root.add(def('earth-wire', earth))

  // ---------- cord and plug ----------
  root.add(
    def(
      'power-cord',
      mesh('power-cord', g(splineHose(DIMS.cord.path, DIMS.cord.r, segments.small))),
    ),
  )
  const pl = DIMS.plug
  const plug = mesh('plug', g(roundedBox(pl.w, pl.h, pl.d, pl.round)))
  plug.position.set(pl.x, pl.y, pl.z)
  root.add(def('plug', plug))

  // ---------- shower hose, head and nozzles ----------
  const hose = new THREE.Group()
  hose.add(mesh('shower-hose', g(splineHose(DIMS.hosePath, DIMS.hoseR, segments.small))))
  const nutMesh = mesh(
    'shower-hose',
    g(new THREE.CylinderGeometry(DIMS.hoseNut.r, DIMS.hoseNut.r, DIMS.hoseNut.h, 6)),
  )
  nutMesh.position.set(...DIMS.hosePath[0])
  hose.add(nutMesh)
  root.add(def('shower-hose', hose))

  const hd = DIMS.head
  const head = mesh('shower-head', g(lathe(hd.profile, segments.round)))
  head.position.set(hd.x, hd.y, hd.z)
  root.add(def('shower-head', head))

  const nz = hd.nozzle
  const count = nz.rings.reduce((n, [, c]) => n + c, 0)
  const nozzles = new THREE.InstancedMesh(
    g(new THREE.CylinderGeometry(nz.r, nz.r * 0.8, nz.h, 8)),
    mat('shower-nozzles'),
    count,
  )
  looks.adopt(nozzles)
  let k = 0
  for (const [radius, n] of nz.rings) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2
      dummy.position.set(
        hd.x + radius * Math.cos(a),
        hd.y + hd.faceY - nz.h / 2 + 0.004,
        hd.z + radius * Math.sin(a),
      )
      dummy.updateMatrix()
      nozzles.setMatrixAt(k++, dummy.matrix)
    }
  }
  root.add(def('shower-nozzles', nozzles))

  // ---------- water drops: instanced, positioned each frame ----------
  const dr = DIMS.drops
  const drops = new THREE.InstancedMesh(
    g(new THREE.SphereGeometry(dr.r, 8, 6)),
    mat('water-drops'),
    dr.count,
  )
  drops.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  drops.frustumCulled = false
  looks.adopt(drops)
  root.add(def('water-drops', drops))

  const heat: Record<HeatId, THREE.MeshStandardMaterial> = {
    'inlet-pipe': mat('inlet-pipe'),
    'connecting-pipe': mat('connecting-pipe'),
    'heating-chamber': mat('heating-chamber'),
    'chamber-water': mat('chamber-water'),
    'outlet-pipe': mat('outlet-pipe'),
    'water-drops': mat('water-drops'),
  }

  return {
    root,
    parts,
    geometries,
    tapHandle,
    piston,
    magnet,
    spring,
    reedLower,
    knob,
    disc,
    poppet,
    lever,
    testButton,
    earthWire: earth,
    drops,
    heat,
    elementMat: mat('heating-element'),
  }
}
