// Builds the blood-pressure monitor scene graph. All numbers come from spec.ts.
import * as THREE from 'three'
import { Brush, Evaluator, SUBTRACTION } from 'three-bvh-csg'
import {
  bentPipe,
  bevelExtrude,
  cylX,
  filletPolyline,
  latheX,
  mergeGeometries,
  roundedBox,
  roundedBoxBetween,
  splineHose,
} from '@/kit'
import type { LookSystem, MaterialRole } from '@/stage/looks'
import type { PartDef } from '../../types'
import {
  ARM_ROWS,
  ARTERY_ROWS,
  LOOP_ROWS,
  fillArm,
  fillArtery,
  fillBladder,
  fillCloth,
} from './fill'
import { PART_TINT, partMeta } from './parts'
import { graphX, graphY } from './profile'
import {
  ARTERY,
  BLOOD,
  BOARD,
  BUTTON,
  CASE,
  CUFF,
  DEVICE,
  DISPLAY,
  GRAPH,
  HOSE,
  HUMERUS,
  LID,
  MANIFOLD,
  PUMP,
  SEG,
  SENSOR,
  VALVE,
} from './spec'
import { SEGMENT_ORDER, segmentsOf } from './model'
import { Revolved } from './surface'

export interface BloodCells {
  mesh: THREE.InstancedMesh
  s0: Float32Array
  ang: Float32Array
  rho: Float32Array
}

export interface DigitsLayout {
  mesh: THREE.InstancedMesh
  /** show three rows of three characters */
  set(rows: readonly string[]): void
}

export interface BpScene {
  root: THREE.Group
  parts: PartDef[]
  geometries: THREE.BufferGeometry[]
  instanced: THREE.InstancedMesh[]
  looks: LookSystem
  arm: Revolved
  bladder: Revolved
  cloth: Revolved
  artery: Revolved
  stub: THREE.Mesh
  blood: BloodCells
  crank: THREE.Group
  dome: THREE.Mesh
  plunger: THREE.Mesh
  sensorDome: THREE.Mesh
  button: THREE.Group
  digits: DigitsLayout
  bars: THREE.InstancedMesh
  ribbon: THREE.BufferGeometry
  thrSys: THREE.Mesh
  thrDia: THREE.Mesh
  cursor: THREE.Mesh
  markers: { sys: THREE.Group; map: THREE.Group; dia: THREE.Group }
}

/** small deterministic random numbers (the same scene every time) */
function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const cut = (a: THREE.BufferGeometry, b: THREE.BufferGeometry) => {
  const A = new Brush(a)
  const B = new Brush(b)
  A.updateMatrixWorld()
  B.updateMatrixWorld()
  return new Evaluator().evaluate(A, B, SUBTRACTION).geometry
}

/** closed polygon (corners in order) with rounded corners, as an extrudable shape */
function polyShape(pts: [number, number][], r: number) {
  const mid: [number, number] = [(pts[0][0] + pts[1][0]) / 2, (pts[0][1] + pts[1][1]) / 2]
  const loop = filletPolyline([mid, pts[1], pts[2], pts[3], pts[0], mid], r, 6)
  const s = new THREE.Shape()
  loop.forEach(([u, v], i) => (i === 0 ? s.moveTo(u, v) : s.lineTo(u, v)))
  s.closePath()
  return s
}

/** the surface of the lid at depth u (u = −z) */
export const lidY = (u: number) => CASE.yFrontTop + LID.slope * (u - CASE.uFront)
export const lidAngle = Math.atan(LID.slope)

/**
 * The case: a hollow body with a sloped lid. Profile in (u = −z, v = y), extruded along X, then turned so
 * u runs toward −z. The front wall is the one the cutaway removes.
 */
function caseGeometry() {
  const { uBack, uFront, yBottom, yBackTop, yFrontTop, wall, round, bevel } = CASE
  const [x0, x1] = CASE.x
  const width = x1 - x0
  const sec = Math.hypot(1, LID.slope)
  const outer = bevelExtrude(
    polyShape(
      [
        [uFront, yBottom],
        [uBack, yBottom],
        [uBack, yBackTop],
        [uFront, yFrontTop],
      ],
      round,
    ),
    width,
    bevel,
  )
  const inner = bevelExtrude(
    polyShape(
      [
        [uFront + wall, yBottom + wall],
        [uBack - wall, yBottom + wall],
        [uBack - wall, yBackTop - wall * sec],
        [uFront + wall, yFrontTop - wall * sec],
      ],
      round - wall,
    ),
    width - 2 * wall,
    bevel * 0.4,
  )
  const shell = cut(outer, inner)
  outer.dispose()
  inner.dispose()
  shell.applyMatrix4(new THREE.Matrix4().makeRotationY(Math.PI / 2))
  shell.translate((x0 + x1) / 2, 0, 0)
  return shell
}

export function buildBloodPressure(looks: LookSystem): BpScene {
  const parts: PartDef[] = []
  const geometries: THREE.BufferGeometry[] = []
  const instanced: THREE.InstancedMesh[] = []
  const g = <T extends THREE.BufferGeometry>(geo: T) => {
    geometries.push(geo)
    return geo
  }
  const mesh = (id: string, geo: THREE.BufferGeometry, role?: MaterialRole, tint?: number) => {
    const meta = partMeta(id)
    return looks.mesh(geo, role ?? meta.material, meta.group, tint ?? PART_TINT[id])
  }
  const material = (id: string, role?: MaterialRole, tint?: number) => {
    const meta = partMeta(id)
    return looks.material(role ?? meta.material, meta.group, tint ?? PART_TINT[id])
  }
  const inst = (geo: THREE.BufferGeometry, mat: THREE.Material, count: number) => {
    const m = new THREE.InstancedMesh(geo, mat, count)
    looks.adopt(m)
    instanced.push(m)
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
  const root = new THREE.Group()

  // ---------- arm, bone, artery ----------
  const arm = g(new Revolved(ARM_ROWS, SEG.round))
  fillArm(arm, 0)
  root.add(def('arm-tissue', mesh('arm-tissue', arm)))

  const bone = g(
    latheX(
      filletPolyline(
        [
          [0.001, HUMERUS.x[0]],
          [HUMERUS.knobR, HUMERUS.x[0] + 0.06],
          [HUMERUS.knobR, HUMERUS.x[0] + HUMERUS.knobLen * 0.6],
          [HUMERUS.r, HUMERUS.x[0] + HUMERUS.knobLen * 1.5],
          [HUMERUS.r, HUMERUS.x[1] - HUMERUS.knobLen * 1.5],
          [HUMERUS.knobR, HUMERUS.x[1] - HUMERUS.knobLen * 0.6],
          [HUMERUS.knobR, HUMERUS.x[1] - 0.06],
          [0.001, HUMERUS.x[1]],
        ],
        0.12,
        6,
      ),
      SEG.round,
    ),
  )
  const humerus = mesh('humerus', bone)
  humerus.position.y = HUMERUS.y
  root.add(def('humerus', humerus))

  const artery = g(new Revolved(ARTERY_ROWS, ARTERY.radial))
  fillArtery(artery, 1, 0)
  root.add(def('brachial-artery', mesh('brachial-artery', artery)))

  // ---------- blood cells: flat discs that flow along the artery ----------
  const cellGeo = g(new THREE.SphereGeometry(BLOOD.r, 10, 8).scale(1, BLOOD.flat, 1))
  const cells = inst(cellGeo, material('blood'), BLOOD.count)
  const rand = rng(BLOOD.seed)
  const blood: BloodCells = {
    mesh: cells,
    s0: new Float32Array(BLOOD.count),
    ang: new Float32Array(BLOOD.count),
    rho: new Float32Array(BLOOD.count),
  }
  for (let i = 0; i < BLOOD.count; i++) {
    blood.s0[i] = (i + rand() * 0.8) / BLOOD.count
    blood.ang[i] = rand() * Math.PI * 2
    blood.rho[i] = Math.sqrt(rand()) * BLOOD.inside
  }
  const bloodGroup = new THREE.Group()
  bloodGroup.add(cells)
  root.add(def('blood', bloodGroup))

  // ---------- cuff ----------
  const bladder = g(new Revolved(LOOP_ROWS, CUFF.radial))
  fillBladder(bladder, 0)
  root.add(def('cuff-bladder', mesh('cuff-bladder', bladder)))
  const cloth = g(new Revolved(LOOP_ROWS, CUFF.radial))
  fillCloth(cloth, 0)
  root.add(def('cuff-sleeve', mesh('cuff-sleeve', cloth)))

  // connector: a stub whose foot rests on the cloth (it stretches as the cuff swells) and a brass collar
  const port = new THREE.Group()
  port.position.x = CUFF.port.x
  const stub = mesh(
    'cuff-port',
    g(new THREE.CylinderGeometry(CUFF.port.r, CUFF.port.r, 1, SEG.small)),
  )
  const collar = mesh(
    'cuff-port',
    g(
      new THREE.CylinderGeometry(
        CUFF.port.collarR,
        CUFF.port.collarR,
        CUFF.port.collarLen,
        SEG.small,
      ),
    ),
  )
  collar.position.y = CUFF.port.topY - CUFF.port.collarLen / 2
  port.add(stub, collar)
  root.add(def('cuff-port', port))

  root.add(def('air-hose', mesh('air-hose', g(splineHose(HOSE.points, HOSE.r, SEG.small)))))

  // ---------- the monitor ----------
  root.add(def('monitor-case', mesh('monitor-case', g(caseGeometry()))))

  // frames lying on the sloped lid: local x along X, local y up the slope, local z away from the lid
  const frame = (u: number, x: number) => {
    const f = new THREE.Group()
    const off = DISPLAY.thick / 2 - 0.01
    f.position.set(x, lidY(u) + Math.cos(lidAngle) * off, -u + Math.sin(lidAngle) * off)
    f.rotation.x = lidAngle - Math.PI / 2
    return f
  }

  const display = frame(LID.displayU, DISPLAY.cx)
  display.add(mesh('display', g(roundedBox(DISPLAY.w, DISPLAY.h, DISPLAY.thick, 0.1, 3))))
  const iconZ = DISPLAY.thick / 2 + 0.004
  const tri = (dir: 1 | -1) => {
    const r = DISPLAY.iconR
    const s = new THREE.Shape()
    s.moveTo(0, dir * r)
    s.lineTo(-r * 0.95, -dir * r * 0.75)
    s.lineTo(r * 0.95, -dir * r * 0.75)
    s.closePath()
    return g(new THREE.ShapeGeometry(s))
  }
  const icons: [THREE.BufferGeometry, number][] = [
    [tri(1), DISPLAY.rows[0]],
    [tri(-1), DISPLAY.rows[1]],
    [g(new THREE.CircleGeometry(DISPLAY.iconR * 0.8, SEG.small)), DISPLAY.rows[2]],
  ]
  for (const [geo, y] of icons) {
    const m = mesh('display', geo, 'paint', DISPLAY.iconColor)
    m.position.set(DISPLAY.iconX, y, iconZ)
    display.add(m)
  }
  root.add(def('display', display))

  // seven-segment digits: one InstancedMesh, a segment is "on" when its scale is 1
  const digitFrame = frame(LID.displayU, DISPLAY.cx)
  const segGeo = g(roundedBox(1, DISPLAY.digit.seg, DISPLAY.digit.seg * 0.6, 0.02, 2))
  const digitCount = 9
  const digitMesh = inst(segGeo, material('display-digits'), digitCount * SEGMENT_ORDER.length)
  digitFrame.add(digitMesh)
  const { w: dw, h: dh, seg: ds, gapSeg: dg } = DISPLAY.digit
  const hLen = dw - ds - 2 * dg
  const vLen = dh / 2 - ds - 2 * dg
  // a b c d e f g: centre (x, y), length, vertical?
  const segDefs: { x: number; y: number; len: number; vertical: boolean }[] = [
    { x: 0, y: dh / 2, len: hLen, vertical: false },
    { x: dw / 2, y: dh / 4, len: vLen, vertical: true },
    { x: dw / 2, y: -dh / 4, len: vLen, vertical: true },
    { x: 0, y: -dh / 2, len: hLen, vertical: false },
    { x: -dw / 2, y: -dh / 4, len: vLen, vertical: true },
    { x: -dw / 2, y: dh / 4, len: vLen, vertical: true },
    { x: 0, y: 0, len: hLen, vertical: false },
  ]
  const dummy = new THREE.Object3D()
  const digitZ = DISPLAY.thick / 2 + DISPLAY.digit.seg * 0.3
  let shown = ''
  const digits: DigitsLayout = {
    mesh: digitMesh,
    set(rows) {
      const key = rows.join('|')
      if (key === shown) return
      shown = key
      let n = 0
      for (let r = 0; r < 3; r++)
        for (let c = 0; c < 3; c++) {
          const on = segmentsOf(rows[r]?.[c] ?? ' ')
          const cx = DISPLAY.firstX + c * DISPLAY.digit.pitch
          segDefs.forEach((sd, i) => {
            dummy.position.set(cx + sd.x, DISPLAY.rows[r] + sd.y, digitZ)
            dummy.rotation.set(0, 0, sd.vertical ? Math.PI / 2 : 0)
            dummy.scale.set(on[i] ? sd.len : 0.0001, on[i] ? 1 : 0.0001, on[i] ? 1 : 0.0001)
            dummy.updateMatrix()
            digitMesh.setMatrixAt(n++, dummy.matrix)
          })
        }
      digitMesh.instanceMatrix.needsUpdate = true
    },
  }
  digits.set(['   ', '   ', '   '])
  root.add(def('display-digits', digitFrame))

  const buttonFrame = frame(LID.buttonU, LID.buttonX)
  const button = new THREE.Group()
  const cap = mesh(
    'start-button',
    g(new THREE.CylinderGeometry(BUTTON.r, BUTTON.r, BUTTON.h, SEG.round).rotateX(Math.PI / 2)),
  )
  cap.position.z = BUTTON.h / 2 - 0.01
  button.add(cap)
  buttonFrame.add(button)
  root.add(def('start-button', buttonFrame))

  // ---------- pump (axis along Z: motor behind, head in front, crank pin turning on the face) ----------
  const pump = new THREE.Group()
  pump.position.set(PUMP.x, PUMP.y, 0)
  const zLen = (z: readonly [number, number]) => z[1] - z[0]
  const zMid = (z: readonly [number, number]) => (z[0] + z[1]) / 2
  const motor = mesh(
    'air-pump',
    g(
      new THREE.CylinderGeometry(PUMP.motorR, PUMP.motorR, zLen(PUMP.motorZ), SEG.round).rotateX(
        Math.PI / 2,
      ),
    ),
    'dark',
  )
  motor.position.z = zMid(PUMP.motorZ)
  const head = mesh(
    'air-pump',
    g(
      new THREE.CylinderGeometry(PUMP.headR, PUMP.headR, zLen(PUMP.headZ), SEG.round).rotateX(
        Math.PI / 2,
      ),
    ),
    'steel',
  )
  head.position.z = zMid(PUMP.headZ)
  const dome = mesh(
    'air-pump',
    g(
      new THREE.SphereGeometry(PUMP.domeR, SEG.round, 12, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(
        Math.PI / 2,
      ),
    ),
    'cast',
  )
  dome.position.z = PUMP.headZ[1]
  const crank = new THREE.Group()
  crank.position.z = PUMP.headZ[1] + PUMP.pinH * 0.4
  const crankDisc = mesh(
    'air-pump',
    g(
      new THREE.CylinderGeometry(PUMP.crankR, PUMP.crankR, PUMP.pinH * 0.5, SEG.small).rotateX(
        Math.PI / 2,
      ),
    ),
    'chrome',
  )
  const pin = mesh(
    'air-pump',
    g(new THREE.CylinderGeometry(PUMP.pinR, PUMP.pinR, PUMP.pinH, SEG.small).rotateX(Math.PI / 2)),
    'brass',
  )
  pin.position.set(PUMP.crankR * 0.65, 0, PUMP.pinH * 0.4)
  crank.add(crankDisc, pin)
  // the dome sits on the head front and the crank turns in front of it
  const nozzle = mesh(
    'air-pump',
    g(
      new THREE.CylinderGeometry(
        PUMP.nozzleR,
        PUMP.nozzleR,
        MANIFOLD.y - PUMP.y - PUMP.headR + 0.1,
        SEG.small,
      ),
    ),
    'steel',
  )
  nozzle.position.set(0, (MANIFOLD.y + PUMP.y + PUMP.headR - 0.1) / 2, zMid(PUMP.headZ))
  pump.add(motor, head, dome, crank, nozzle)
  root.add(def('air-pump', pump))

  // ---------- release valve (solenoid along X with a plunger) ----------
  const valve = new THREE.Group()
  valve.position.set(0, VALVE.y, VALVE.z)
  const [vx0, vx1] = VALVE.x
  const coil = mesh(
    'release-valve',
    g(
      latheX(
        [
          [0.001, vx0],
          [VALVE.flangeR, vx0],
          [VALVE.flangeR, vx0 + VALVE.flangeLen],
          [VALVE.coilR, vx0 + VALVE.flangeLen],
          [VALVE.coilR, vx1 - VALVE.flangeLen],
          [VALVE.flangeR, vx1 - VALVE.flangeLen],
          [VALVE.flangeR, vx1],
          [0.001, vx1],
        ],
        SEG.round,
      ),
    ),
  )
  const plunger = mesh(
    'release-valve',
    g(cylX(VALVE.plungerR, VALVE.plungerLen, SEG.small)),
    'shaft',
  )
  plunger.position.x = vx0 + VALVE.plungerLen / 2 - 0.35
  valve.add(coil, plunger)
  root.add(def('release-valve', valve))

  // ---------- pressure sensor ----------
  const sensor = new THREE.Group()
  sensor.position.set(SENSOR.x, SENSOR.y, SENSOR.z)
  sensor.add(mesh('pressure-sensor', g(roundedBox(SENSOR.w, SENSOR.h, SENSOR.d, 0.05, 2))))
  const sensorDome = mesh(
    'pressure-sensor',
    g(new THREE.SphereGeometry(SENSOR.domeR, SEG.small, 10, 0, Math.PI * 2, 0, Math.PI / 2)),
    'chrome',
  )
  sensorDome.position.y = SENSOR.h / 2
  sensor.add(sensorDome)
  root.add(def('pressure-sensor', sensor))

  // ---------- board, chip, capacitors ----------
  const [bx0, bx1] = BOARD.x
  const [by0, by1] = BOARD.y
  const [bz0, bz1] = BOARD.z
  const board = new THREE.Group()
  board.add(
    mesh('control-board', g(roundedBoxBetween([bx0, bx1], [by0, by1], [bz0, bz1], 0.02, 2))),
  )
  const capGeo = g(
    new THREE.CylinderGeometry(BOARD.caps.r, BOARD.caps.r, BOARD.caps.h, SEG.small).rotateX(
      Math.PI / 2,
    ),
  )
  const capMesh = inst(capGeo, material('control-board', 'steel', 0xb9c0c8), BOARD.caps.count)
  const capRand = rng(BOARD.caps.seed)
  for (let i = 0; i < BOARD.caps.count; i++) {
    const col = i % 7
    const row = Math.floor(i / 7)
    dummy.position.set(
      bx0 + 0.35 + col * ((bx1 - bx0 - 0.7) / 6) + (capRand() - 0.5) * 0.05,
      BOARD.caps.y[0] + row * (BOARD.caps.y[1] - BOARD.caps.y[0]),
      bz1 + BOARD.caps.h / 2 - 0.01,
    )
    dummy.rotation.set(0, 0, 0)
    dummy.scale.set(1, 1, 1)
    dummy.updateMatrix()
    capMesh.setMatrixAt(i, dummy.matrix)
  }
  board.add(capMesh)
  root.add(def('control-board', board))

  const mcu = mesh('microcontroller', g(roundedBox(BOARD.mcu.w, BOARD.mcu.h, BOARD.mcu.d, 0.04, 2)))
  mcu.position.set(BOARD.mcu.x, BOARD.mcu.y, bz1 + BOARD.mcu.d / 2 - 0.01)
  root.add(def('microcontroller', mcu))

  // ---------- internal tubing ----------
  const T = MANIFOLD
  const pipe = (pts: [number, number, number][]) => g(bentPipe(pts, T.tubeR, 0.2, 8))
  const topSensor = SENSOR.y + SENSOR.h / 2 + SENSOR.domeR
  const pipes = [
    pipe([
      [T.xIn, T.y, T.z],
      [T.xTee, T.y, T.z],
    ]),
    pipe([
      [T.xPump, PUMP.y + PUMP.headR - 0.1, T.z],
      [T.xPump, T.y, T.z],
    ]),
    pipe([
      [T.xTee, T.y, T.z],
      [T.xTee, topSensor, T.z],
    ]),
    pipe([
      [T.xTee, T.y, T.z],
      [VALVE.x[0] - 0.3, T.y, T.z],
    ]),
    pipe([
      [VALVE.x[1], T.y, T.z],
      [CASE.x[1] - 0.1, T.y, T.z],
    ]),
  ]
  const tubes = mergeGeometries(pipes)
  for (const p of pipes) p.dispose()
  root.add(def('internal-tubes', mesh('internal-tubes', g(tubes))))

  // ---------- the live graph ----------
  const [gx0, gx1] = GRAPH.x
  const [gy0, gy1] = GRAPH.y
  const gz = GRAPH.z
  const pn = GRAPH.panel
  const panel = mesh(
    'graph-panel',
    g(
      roundedBoxBetween(
        pn.x as [number, number],
        pn.y as [number, number],
        [pn.z - pn.thick / 2, pn.z + pn.thick / 2],
        0.1,
        3,
      ),
    ),
  )
  root.add(def('graph-panel', panel))

  // axes: two bars and ticks, one shared material
  const axisMat = material('graph-axes')
  const a = GRAPH.axis
  const axisGeo = g(
    mergeGeometries([
      roundedBoxBetween([gx0 - a, gx1 + 0.1], [gy0 - a * 2, gy0], [gz - 0.04, gz + 0.04], 0.012, 2),
      roundedBoxBetween(
        [gx0 - a * 2, gx0],
        [gy0 - a * 2, gy1 + 0.1],
        [gz - 0.04, gz + 0.04],
        0.012,
        2,
      ),
    ]),
  )
  const axes = new THREE.Group()
  const axisMesh = new THREE.Mesh(axisGeo, axisMat)
  looks.adopt(axisMesh)
  axes.add(axisMesh)
  const tickXs: number[] = []
  for (let p = GRAPH.pLeft - 10; p >= GRAPH.pRight + 10; p -= GRAPH.tickX) tickXs.push(p)
  const tickYs: number[] = []
  for (let v = 0; v <= GRAPH.ampTop + 1e-9; v += GRAPH.tickY) tickYs.push(v)
  const tickGeo = g(roundedBox(1, a * 1.2, 0.07, 0.012, 2))
  const ticks = inst(tickGeo, axisMat, tickXs.length + tickYs.length)
  let ti = 0
  for (const p of tickXs) {
    dummy.position.set(graphX(p), gy0 - GRAPH.tickLen / 2 - a, gz)
    dummy.rotation.set(0, 0, Math.PI / 2)
    dummy.scale.set(GRAPH.tickLen, 1, 1)
    dummy.updateMatrix()
    ticks.setMatrixAt(ti++, dummy.matrix)
  }
  for (const v of tickYs) {
    dummy.position.set(gx0 - GRAPH.tickLen / 2 - a, graphY(v), gz)
    dummy.rotation.set(0, 0, 0)
    dummy.scale.set(GRAPH.tickLen, 1, 1)
    dummy.updateMatrix()
    ticks.setMatrixAt(ti++, dummy.matrix)
  }
  axes.add(ticks)
  root.add(def('graph-axes', axes))

  // bars: one per beat, unit height scaled by the pulse height
  const barGeo = g(roundedBox(GRAPH.barW, 1, GRAPH.barD, 0.012, 2).translate(0, 0.5, 0))
  const bars = inst(barGeo, material('envelope-bars'), DEVICE.maxBeats)
  dummy.scale.set(0.0001, 0.0001, 0.0001)
  dummy.position.set(0, 0, gz)
  dummy.rotation.set(0, 0, 0)
  dummy.updateMatrix()
  for (let i = 0; i < DEVICE.maxBeats; i++) bars.setMatrixAt(i, dummy.matrix)
  const barGroup = new THREE.Group()
  barGroup.add(bars)
  root.add(def('envelope-bars', barGroup))

  // ribbon: a square rod through the tops of the bars, rebuilt as beats arrive
  const ribbon = g(new THREE.BufferGeometry())
  const maxPts = DEVICE.maxBeats
  ribbon.setAttribute('position', new THREE.BufferAttribute(new Float32Array(maxPts * 4 * 3), 3))
  ribbon.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(maxPts * 4 * 3), 3))
  const ribIdx: number[] = []
  for (let i = 0; i < maxPts - 1; i++)
    for (let k = 0; k < 4; k++) {
      const a0 = i * 4 + k
      const a1 = i * 4 + ((k + 1) % 4)
      const b0 = a0 + 4
      const b1 = a1 + 4
      ribIdx.push(a0, b0, a1, a1, b0, b1)
    }
  ribbon.setIndex(ribIdx)
  ribbon.setDrawRange(0, 0)
  ribbon.boundingSphere = new THREE.Sphere(
    new THREE.Vector3((gx0 + gx1) / 2, (gy0 + gy1) / 2, gz),
    20,
  )
  const ribbonMesh = mesh('envelope-ribbon', ribbon)
  ribbonMesh.frustumCulled = false
  root.add(def('envelope-ribbon', ribbonMesh))

  // the 55% and 75% lines
  const thr = new THREE.Group()
  const thrGeo = g(roundedBox(1, GRAPH.threshold.h, GRAPH.threshold.d, 0.01, 2))
  const thrSys = mesh('threshold-lines', thrGeo, 'paint', GRAPH.colors.sys)
  const thrDia = mesh('threshold-lines', thrGeo, 'paint', GRAPH.colors.dia)
  for (const t of [thrSys, thrDia]) {
    t.scale.x = gx1 - gx0
    t.position.set((gx0 + gx1) / 2, gy0, gz + 0.08)
    t.visible = false
    thr.add(t)
  }
  root.add(def('threshold-lines', thr))

  // the cursor that follows the cuff pressure
  const cursor = mesh('graph-cursor', g(roundedBox(0.04, gy1 - gy0 + 0.2, 0.06, 0.01, 2)))
  cursor.position.set(gx0, (gy0 + gy1) / 2 + 0.05, gz + 0.12)
  cursor.visible = false
  root.add(def('graph-cursor', cursor))

  // result markers: a post and a cone for systolic, MAP, diastolic
  const markers = new THREE.Group()
  const postGeo = g(roundedBox(GRAPH.marker.w, gy1 - gy0 + 0.1, 0.06, 0.012, 2))
  const coneGeo = g(
    new THREE.ConeGeometry(GRAPH.marker.coneR, GRAPH.marker.coneH, SEG.small).rotateX(Math.PI),
  )
  const marker = (color: number) => {
    const grp = new THREE.Group()
    const post = mesh('result-markers', postGeo, 'paint', color)
    post.position.y = (gy0 + gy1) / 2
    const cone = mesh('result-markers', coneGeo, 'paint', color)
    cone.position.y = gy1 + 0.1 + GRAPH.marker.coneH / 2
    grp.add(post, cone)
    grp.position.z = gz + 0.1
    grp.visible = false
    markers.add(grp)
    return grp
  }
  const markerSet = {
    sys: marker(GRAPH.colors.sys),
    map: marker(GRAPH.colors.map),
    dia: marker(GRAPH.colors.dia),
  }
  root.add(def('result-markers', markers))

  return {
    root,
    parts,
    geometries,
    instanced,
    looks,
    arm,
    bladder,
    cloth,
    artery,
    stub,
    blood,
    crank,
    dome,
    plunger,
    sensorDome,
    button,
    digits,
    bars,
    ribbon,
    thrSys,
    thrDia,
    cursor,
    markers: markerSet,
  }
}
