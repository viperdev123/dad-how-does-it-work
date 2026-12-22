// Builds the LED bulb, the dimmer and the waveform ribbons. All numbers come from spec.ts.
import * as THREE from 'three'
import { cylX, filletPolyline, latheX, mergeGeometries, roundedBox, roundedBoxBetween } from '@/kit'
import type { LookSystem, MaterialRole } from '@/stage/looks'
import type { PartDef } from '../../types'
import { partMeta } from './parts'
import { makeRibbon, type Ribbon } from './ribbon'
import {
  BASE,
  CAP,
  CHIPS,
  DIFFUSER,
  DIMMER,
  FACE_Z,
  IC,
  LEDBOARD,
  LED_LEADS,
  MAINS_WIRES,
  NECK,
  PCB,
  RECT,
  RES,
  SEG,
  SINK,
  SUPPLY_WIRES,
  WAVES,
  WIRE,
  WIRE_TINT,
} from './spec'

export interface LampScene {
  root: THREE.Group
  parts: PartDef[]
  geometries: THREE.BufferGeometry[]
  looks: LookSystem
  knob: THREE.Group
  chipsMaterial: THREE.MeshPhysicalMaterial
  domeMaterial: THREE.MeshPhysicalMaterial
  mainsMaterial: THREE.MeshPhysicalMaterial
  currentMaterial: THREE.MeshPhysicalMaterial
  mainsRibbon: Ribbon
  ghostRibbon: Ribbon
  currentRibbon: Ribbon
}

type RZ = [number, number]

/** lathe about the Y axis from [radius, y] pairs */
const latheY = (pts: readonly RZ[], seg: number = SEG.round) =>
  new THREE.LatheGeometry(
    pts.map(([r, y]) => new THREE.Vector2(Math.max(r, 0.0001), y)),
    seg,
  )

/** Thicken an outer profile (bottom → top) into a closed shell: the inner side is offset along the normal. */
function shell(outer: readonly RZ[], t: number): RZ[] {
  const inner: RZ[] = outer.map((p, i) => {
    const a = outer[Math.max(0, i - 1)]
    const b = outer[Math.min(outer.length - 1, i + 1)]
    const dr = b[0] - a[0]
    const dy = b[1] - a[1]
    const len = Math.hypot(dr, dy) || 1
    return [Math.max(0, p[0] + (-dy / len) * t), p[1] + (dr / len) * t]
  })
  return [...outer, ...inner.reverse(), outer[0]]
}

/** Closed section ring from a polyline, rounded at the corners. */
const roundedSection = (pts: RZ[], r: number) => {
  const f = filletPolyline([...pts, pts[0], pts[1]], r, 4)
  return f.slice(1, f.length - 1).concat([f[1]]) as RZ[]
}

const tube = (path: readonly (readonly [number, number, number])[], r: number) =>
  new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3(path.map(([x, y, z]) => new THREE.Vector3(x, y, z))),
    WIRE.tubeSeg,
    r,
    SEG.tube,
    false,
  )

/** The diffuser dome's outer profile: a shoulder curve into a quarter ellipse. */
function domeOutline(): RZ[] {
  const D = DIFFUSER
  const curve = new THREE.CubicBezierCurve(
    new THREE.Vector2(D.r0, D.y0),
    new THREE.Vector2(D.ctrl[0][0], D.ctrl[0][1]),
    new THREE.Vector2(D.ctrl[1][0], D.ctrl[1][1]),
    new THREE.Vector2(D.rMax, D.yMax),
  )
  const pts: RZ[] = curve.getPoints(SEG.curve).map((p) => [p.x, p.y])
  for (let i = 1; i <= SEG.curve; i++) {
    const a = ((Math.PI / 2) * i) / SEG.curve
    pts.push([D.rMax * Math.cos(a), D.yMax + (D.yTop - D.yMax) * Math.sin(a)])
  }
  return pts
}

function screwBaseGeometry() {
  const { r, ridges, y } = BASE
  const outer: RZ[] = [
    [r - 0.12, y[0]],
    [r, y[0] + 0.08],
  ]
  for (const ry of ridges.ys)
    outer.push(
      [r, ry - ridges.w],
      [r + ridges.h, ry - ridges.w * 0.3],
      [r + ridges.h, ry + ridges.w * 0.3],
      [r, ry + ridges.w],
    )
  outer.push([r, y[1]])
  return latheY(shell(outer, BASE.wall))
}

function neckGeometry() {
  const { y, r0, r1, wall } = NECK
  const pts: RZ[] = []
  for (let i = 0; i <= SEG.small; i++) {
    const t = i / SEG.small
    const k = t * t * (3 - 2 * t)
    pts.push([r0 + (r1 - r0) * k, y[0] + (y[1] - y[0]) * t])
  }
  return latheY(shell(pts, wall))
}

function sinkBodyGeometry() {
  const { y, r0, r1, wall } = SINK
  const pts: RZ[] = [
    [r0, y[0]],
    [(r0 + r1) / 2, (y[0] + y[1]) / 2],
    [r1, y[1]],
    [r1 * 0.5, y[1]],
    [0, y[1]],
  ]
  return latheY(shell(pts, wall))
}

function dimmerPlateGeometry() {
  const { plate } = DIMMER
  const [x0, x1] = plate.x
  return latheX(
    roundedSection(
      [
        [plate.hole, x0],
        [plate.r, x0],
        [plate.r, x1],
        [plate.hole, x1],
      ],
      plate.round,
    ),
    SEG.round * 2,
  )
}

function dimmerBodyGeometry() {
  const { body } = DIMMER
  const [x0, x1] = body.x
  const w = body.wall
  return latheX(
    roundedSection(
      [
        [body.r, x0],
        [body.r, x1],
        [0.001, x1],
        [0.001, x1 - w],
        [body.r - w, x1 - w],
        [body.r - w, x0],
      ],
      0.1,
    ),
    SEG.round * 2,
  )
}

export function buildLamp(looks: LookSystem): LampScene {
  const geometries: THREE.BufferGeometry[] = []
  const g = <G extends THREE.BufferGeometry>(geo: G): G => (geometries.push(geo), geo)
  const parts: PartDef[] = []

  const mesh = (id: string, geo: THREE.BufferGeometry, role?: MaterialRole, tint?: number) => {
    const meta = partMeta(id)
    return looks.mesh(geo, role ?? meta.material, meta.group, tint ?? meta.tint)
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

  // ---------- the bulb: base ----------
  const c = BASE.contact
  root.add(
    def(
      'base-contact',
      mesh(
        'base-contact',
        g(
          latheY(
            filletPolyline(
              [
                [0.001, c.y[0]],
                [c.r, c.y[0]],
                [c.r, c.y[1]],
                [0.001, c.y[1]],
              ],
              c.round,
              4,
            ) as RZ[],
          ),
        ),
      ),
    ),
  )
  root.add(def('screw-base', mesh('screw-base', g(screwBaseGeometry()))))
  root.add(def('neck', mesh('neck', g(neckGeometry()))))

  // ---------- heat sink: shell + instanced fins ----------
  const sink = new THREE.Group()
  sink.add(mesh('heat-sink', g(sinkBodyGeometry())))
  const F = SINK.fins
  const sinkR = (y: number) =>
    SINK.r0 + ((SINK.r1 - SINK.r0) * (y - SINK.y[0])) / (SINK.y[1] - SINK.y[0])
  const finShape = new THREE.Shape()
  finShape.moveTo(sinkR(F.y[0]) - F.sink, F.y[0])
  finShape.lineTo(F.rOuter[0], F.y[0])
  finShape.lineTo(F.rOuter[1], F.y[1])
  finShape.lineTo(sinkR(F.y[1]) - F.sink, F.y[1])
  finShape.closePath()
  const finGeo = g(
    new THREE.ExtrudeGeometry(finShape, { depth: F.thick, bevelEnabled: false }).translate(
      0,
      0,
      -F.thick / 2,
    ),
  )
  const finMat = looks.material(partMeta('heat-sink').material, partMeta('heat-sink').group)
  const fins = new THREE.InstancedMesh(finGeo, finMat, F.count)
  const d = new THREE.Object3D()
  for (let i = 0; i < F.count; i++) {
    const a = (i / F.count) * Math.PI * 2
    d.position.set(0, 0, 0)
    d.rotation.set(0, a, 0)
    d.updateMatrix()
    fins.setMatrixAt(i, d.matrix)
  }
  looks.adopt(fins)
  sink.add(fins)
  root.add(def('heat-sink', sink))

  // ---------- LED board, chips and dome ----------
  root.add(
    def(
      'led-board',
      mesh(
        'led-board',
        g(
          latheY(
            filletPolyline(
              [
                [0.001, LEDBOARD.y[0]],
                [LEDBOARD.r, LEDBOARD.y[0]],
                [LEDBOARD.r, LEDBOARD.y[1]],
                [0.001, LEDBOARD.y[1]],
              ],
              LEDBOARD.round,
              3,
            ) as RZ[],
          ),
        ),
      ),
    ),
  )
  const chipGeo = g(roundedBox(CHIPS.size[0], CHIPS.size[1], CHIPS.size[2], CHIPS.round, 2))
  const chipMat = looks.material(
    partMeta('led-chips').material,
    partMeta('led-chips').group,
    partMeta('led-chips').tint,
  )
  const total = CHIPS.rings.reduce((n, [k]) => n + k, 0)
  const chips = new THREE.InstancedMesh(chipGeo, chipMat, total)
  let ci = 0
  for (const [count, radius] of CHIPS.rings)
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2
      d.position.set(radius * Math.cos(a), CHIPS.y, -radius * Math.sin(a))
      d.rotation.set(0, a, 0)
      d.updateMatrix()
      chips.setMatrixAt(ci++, d.matrix)
    }
  looks.adopt(chips)
  const chipGroup = new THREE.Group()
  chipGroup.add(chips)
  root.add(def('led-chips', chipGroup))

  const dome = mesh('diffuser', g(latheY(shell(domeOutline(), DIFFUSER.thick), SEG.round * 2)))
  root.add(def('diffuser', dome))

  // ---------- driver board and its parts ----------
  root.add(
    def(
      'driver-pcb',
      mesh('driver-pcb', g(roundedBoxBetween([...PCB.x], [...PCB.y], [...PCB.z], PCB.round, 2))),
    ),
  )
  const rect = mesh('bridge-rectifier', g(roundedBox(RECT.w, RECT.h, RECT.d, RECT.round, 2)))
  rect.position.set(RECT.x, RECT.y, FACE_Z + RECT.d / 2)
  root.add(def('bridge-rectifier', rect))
  const cap = mesh(
    'smoothing-cap',
    g(new THREE.CylinderGeometry(CAP.r, CAP.r, CAP.len, SEG.round).rotateX(Math.PI / 2)),
  )
  cap.position.set(CAP.x, CAP.y, FACE_Z + CAP.len / 2)
  root.add(def('smoothing-cap', cap))
  const ic = mesh('driver-ic', g(roundedBox(IC.w, IC.h, IC.d, IC.round, 2)))
  ic.position.set(IC.x, IC.y, FACE_Z + IC.d / 2)
  root.add(def('driver-ic', ic))
  const res = mesh('resistor', g(cylX(RES.r, RES.len, SEG.small)))
  res.position.set(RES.x, RES.y, FACE_Z + RES.r)
  root.add(def('resistor', res))

  root.add(
    def(
      'supply-wires',
      mesh('supply-wires', g(mergeGeometries(SUPPLY_WIRES.map((p) => g(tube(p, WIRE.r)))))),
    ),
  )
  root.add(
    def(
      'led-leads',
      mesh('led-leads', g(mergeGeometries(LED_LEADS.map((p) => g(tube(p, WIRE.r)))))),
    ),
  )

  // ---------- dimmer ----------
  const plate = mesh('wall-plate', g(dimmerPlateGeometry()))
  plate.position.y = DIMMER.y
  root.add(def('wall-plate', plate))
  const body = mesh('dimmer-body', g(dimmerBodyGeometry()))
  body.position.y = DIMMER.y
  root.add(def('dimmer-body', body))

  const K = DIMMER.knob
  const knob = new THREE.Group()
  knob.position.y = DIMMER.y
  knob.add(
    mesh(
      'dimmer-knob',
      g(
        latheX(
          filletPolyline(
            [
              [0.001, K.x[0]],
              [K.r, K.x[0]],
              [K.r, K.x[1]],
              [0.001, K.x[1]],
            ],
            K.round,
            5,
          ) as RZ[],
          SEG.round * 2,
        ),
      ),
    ),
  )
  const shaftLen = K.shaftX - K.x[1]
  const shaft = mesh('dimmer-knob', g(cylX(K.shaftR, shaftLen, SEG.small)), 'shaft')
  shaft.position.x = K.x[1] + shaftLen / 2
  knob.add(shaft)
  const P = DIMMER.pointer
  const pointer = mesh('dimmer-knob', g(roundedBox(P.h, P.len, P.w, 0.02, 2)), 'chrome', 0xffffff)
  pointer.position.set(K.x[0] - P.h / 2 + 0.01, K.r * P.at, 0)
  knob.add(pointer)
  root.add(def('dimmer-knob', knob))

  const B = DIMMER.board
  root.add(
    def(
      'dimmer-board',
      mesh(
        'dimmer-board',
        g(
          roundedBoxBetween(
            [...B.x],
            [DIMMER.y - B.halfY, DIMMER.y + B.halfY],
            [...B.z],
            B.round,
            2,
          ),
        ),
      ),
    ),
  )
  const T = DIMMER.triac
  const triac = new THREE.Group()
  const zb = B.z[1]
  const ty = DIMMER.y + T.dy
  const tBody = mesh('triac', g(roundedBox(T.body[0], T.body[1], T.body[2], T.round, 2)))
  tBody.position.set(T.x, ty, zb + T.body[2] / 2)
  const tTab = mesh('triac', g(roundedBox(T.tab[0], T.tab[1], T.tab[2], 0.015, 2)), 'steel')
  tTab.position.set(T.x, ty + T.body[1] / 2 + T.tab[1] / 2, zb + T.tab[2] / 2 + 0.03)
  triac.add(tBody, tTab)
  const legGeo = g(new THREE.CylinderGeometry(T.leg.r, T.leg.r, T.leg.len, SEG.tube))
  const legMat = looks.material('brass', partMeta('triac').group)
  const legs = new THREE.InstancedMesh(legGeo, legMat, 3)
  for (let i = 0; i < 3; i++) {
    d.rotation.set(0, 0, 0)
    d.position.set(T.x + (i - 1) * T.leg.dx, ty - T.body[1] / 2 - T.leg.len / 2, zb + T.body[2] / 2)
    d.updateMatrix()
    legs.setMatrixAt(i, d.matrix)
  }
  looks.adopt(legs)
  triac.add(legs)
  root.add(def('triac', triac))

  // ---------- mains wires (live brown, neutral blue) ----------
  const wires = new THREE.Group()
  MAINS_WIRES.forEach((p, i) =>
    wires.add(mesh('mains-wires', g(tube(p, WIRE.bigR)), 'paint', WIRE_TINT[i])),
  )
  root.add(def('mains-wires', wires))

  // ---------- the graphs ----------
  const W = WAVES
  const mainsRibbon = makeRibbon(W.samples, W.x[0], W.x[1], W.z, W.mains.hw, W.mains.y)
  const ghostRibbon = makeRibbon(W.samples, W.x[0], W.x[1], W.z - 0.02, W.ghost.hw, W.mains.y)
  const currentRibbon = makeRibbon(W.samples, W.x[0], W.x[1], W.z, W.current.hw, W.current.y)
  g(mainsRibbon.geometry)
  g(ghostRibbon.geometry)
  g(currentRibbon.geometry)
  const mainsMesh = mesh('wave-mains', mainsRibbon.geometry)
  const currentMesh = mesh('wave-current', currentRibbon.geometry)
  root.add(def('wave-mains', mainsMesh))
  root.add(def('wave-ghost', mesh('wave-ghost', ghostRibbon.geometry)))
  root.add(def('wave-current', currentMesh))

  const axes: THREE.BufferGeometry[] = []
  const len = W.x[1] - W.x[0]
  for (const y of [W.mains.y, W.current.y]) {
    const line = roundedBox(len, W.axisW, W.axisThick, 0.01, 1)
    line.translate((W.x[0] + W.x[1]) / 2, y, W.z - 0.05)
    axes.push(line)
    for (let k = 0; k <= 4; k++) {
      const tick = roundedBox(W.axisW, W.tickH, W.axisThick, 0.01, 1)
      tick.translate(W.x[0] + (len * k) / 4, y, W.z - 0.05)
      axes.push(tick)
    }
  }
  const axesGeo = g(mergeGeometries(axes))
  for (const a of axes) a.dispose()
  root.add(def('wave-axes', mesh('wave-axes', axesGeo)))

  return {
    root,
    parts,
    geometries,
    looks,
    knob,
    chipsMaterial: chipMat,
    domeMaterial: dome.material as THREE.MeshPhysicalMaterial,
    mainsMaterial: mainsMesh.material as THREE.MeshPhysicalMaterial,
    currentMaterial: currentMesh.material as THREE.MeshPhysicalMaterial,
    mainsRibbon,
    ghostRibbon,
    currentRibbon,
  }
}
