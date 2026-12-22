// Builds the air-conditioner scene graph. All numbers come from spec.ts.
import * as THREE from 'three'
import { cylX, ringX } from '@/kit'
import type { LookSystem } from '@/stage/looks'
import type { PartDef } from '../../types'
import type { HeatId } from './model'
import { partMeta } from './parts'
import { DIMS, PATHS } from './spec'

const { segments } = DIMS

export interface AcScene {
  root: THREE.Group
  parts: PartDef[]
  geometries: THREE.BufferGeometry[]
  /** spins about Z */
  blower: THREE.Group
  /** spins about Z */
  fanRotor: THREE.Group
  /** spins about Y */
  compRotor: THREE.Group
  /** hinged at the front edge of the outlet; rotation.z swings it */
  flap: THREE.Group
  /** materials that change colour with temperature */
  heat: Record<HeatId, THREE.MeshStandardMaterial>
}

/** Box from min/max corners. */
const box = (x: [number, number], y: [number, number], z: [number, number]) => {
  const geo = new THREE.BoxGeometry(x[1] - x[0], y[1] - y[0], z[1] - z[0])
  geo.translate((x[0] + x[1]) / 2, (y[0] + y[1]) / 2, (z[0] + z[1]) / 2)
  return geo
}
/** Cylinder along Z. */
const cylZ = (r: number, len: number, seg: number) =>
  new THREE.CylinderGeometry(r, r, len, seg).rotateX(Math.PI / 2)
/** Hollow ring along Z. */
const ringZ = (ri: number, ro: number, w: number, seg: number) =>
  ringX(ri, ro, w, seg).rotateY(Math.PI / 2)
/** Pipe through 3-D points, hard corners. */
const pipe = (pts: [number, number, number][], r: number) => {
  const v = pts.map(([x, y, z]) => new THREE.Vector3(x, y, z))
  const path = new THREE.CurvePath<THREE.Vector3>()
  for (let i = 1; i < v.length; i++) path.add(new THREE.LineCurve3(v[i - 1], v[i]))
  return new THREE.TubeGeometry(path, v.length * 8, r, segments.tube, false)
}
const mid = (r: [number, number]) => (r[0] + r[1]) / 2

export function buildAc(looks: LookSystem): AcScene {
  const geometries: THREE.BufferGeometry[] = []
  const g = <G extends THREE.BufferGeometry>(geo: G): G => (geometries.push(geo), geo)
  const parts: PartDef[] = []
  const mats = new Map<string, THREE.MeshStandardMaterial>()

  /** one material per part, shared by every mesh of the part */
  const mat = (id: string) => {
    let m = mats.get(id)
    if (!m) {
      const meta = partMeta(id)
      m = looks.material(meta.material, meta.group)
      mats.set(id, m)
    }
    return m
  }
  const mesh = (id: string, geo: THREE.BufferGeometry) => {
    const m = new THREE.Mesh(geo, mat(id))
    looks.adopt(m)
    return m
  }
  const instanced = (id: string, geo: THREE.BufferGeometry, count: number) => {
    const m = new THREE.InstancedMesh(geo, mat(id), count)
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
  const put = (im: THREE.InstancedMesh, i: number) => {
    dummy.updateMatrix()
    im.setMatrixAt(i, dummy.matrix)
  }

  const root = new THREE.Group()

  // ---------- wall ----------
  const w = DIMS.wall
  root.add(def('wall', mesh('wall', g(box(w.x, w.y, w.z)))))

  // ---------- indoor housing (open at the bottom outlet and the top intake) ----------
  const { indoor: ind } = DIMS
  const t = ind.shell
  const housing = new THREE.Group()
  const hb = (x: [number, number], y: [number, number], z: [number, number] = ind.z) =>
    housing.add(mesh('indoor-housing', g(box(x, y, z))))
  hb([ind.x[1] - t, ind.x[1]], ind.y) // back, against the wall
  hb([ind.x[0], ind.x[0] + t], ind.y) // front
  hb([ind.x[0], ind.intake[0]], [ind.y[1] - t, ind.y[1]]) // top, either side of the intake
  hb([ind.intake[1], ind.x[1]], [ind.y[1] - t, ind.y[1]])
  hb([ind.x[0], ind.outlet[0]], [ind.y[0], ind.y[0] + t]) // bottom, either side of the outlet
  hb([ind.outlet[1], ind.x[1]], [ind.y[0], ind.y[0] + t])
  hb(ind.x, ind.y, [ind.z[0], ind.z[0] + t]) // end caps
  hb(ind.x, ind.y, [ind.z[1] - t, ind.z[1]])
  root.add(def('indoor-housing', housing))

  // ---------- filter: a grid of thin bars under the intake ----------
  const f = DIMS.filter
  const xBars = Math.round((f.z[1] - f.z[0]) / f.zPitch) + 1
  const filterGeo = g(new THREE.BoxGeometry(1, 1, 1))
  const filter = instanced('filter', filterGeo, xBars + f.xBars)
  const fLen = f.x[1] - f.x[0]
  for (let i = 0; i < xBars; i++) {
    dummy.position.set(mid(f.x), f.y, f.z[0] + i * f.zPitch)
    dummy.rotation.set(0, 0, 0)
    dummy.scale.set(fLen, f.bar, f.bar)
    put(filter, i)
  }
  for (let j = 0; j < f.xBars; j++) {
    dummy.position.set(f.x[0] + (j / (f.xBars - 1)) * fLen, f.y, mid(f.z))
    dummy.scale.set(f.bar, f.bar, f.z[1] - f.z[0])
    put(filter, xBars + j)
  }
  dummy.scale.set(1, 1, 1)
  root.add(def('filter', filter))

  // ---------- evaporator: inverted V of finned slabs; fins and tubes are instanced ----------
  const ev = DIMS.evap
  const legs: { a: [number, number]; b: [number, number] }[] = [
    { a: ev.footL, b: ev.apex },
    { a: ev.apex, b: ev.footR },
  ]
  const legLen = Math.hypot(ev.apex[0] - ev.footL[0], ev.apex[1] - ev.footL[1])
  const finGeo = g(new THREE.BoxGeometry(legLen, ev.thick, ev.finT))
  const evTubeLen = ev.tubeZ[1] - ev.tubeZ[0]
  const evTubeGeo = g(cylZ(ev.tubeR, evTubeLen, segments.small))
  const fins = instanced('evaporator-coil', finGeo, ev.finCount * 2)
  const tubes = instanced('evaporator-coil', evTubeGeo, ev.tubesPerLeg * 2 * 2)
  const finZ0 = -((ev.finCount - 1) * ev.finPitch) / 2
  let ti = 0
  legs.forEach((leg, li) => {
    const dx = leg.b[0] - leg.a[0]
    const dy = leg.b[1] - leg.a[1]
    const len = Math.hypot(dx, dy)
    const ang = Math.atan2(dy, dx)
    const nx = -dy / len
    const ny = dx / len
    for (let i = 0; i < ev.finCount; i++) {
      dummy.position.set(
        (leg.a[0] + leg.b[0]) / 2,
        (leg.a[1] + leg.b[1]) / 2,
        finZ0 + i * ev.finPitch,
      )
      dummy.rotation.set(0, 0, ang)
      put(fins, li * ev.finCount + i)
    }
    for (const row of [-1, 1]) {
      for (let k = 0; k < ev.tubesPerLeg; k++) {
        const u = 0.1 + 0.8 * ((k + (row > 0 ? 0.5 : 0)) / ev.tubesPerLeg)
        dummy.position.set(
          leg.a[0] + dx * u + nx * row * ev.rowOffset,
          leg.a[1] + dy * u + ny * row * ev.rowOffset,
          mid(ev.tubeZ),
        )
        dummy.rotation.set(0, 0, 0)
        put(tubes, ti++)
      }
    }
  })
  const evap = new THREE.Group()
  evap.add(fins, tubes)
  root.add(def('evaporator-coil', evap))

  // ---------- blower: a cross-flow drum ----------
  const bl = DIMS.blower
  const blower = new THREE.Group()
  blower.position.set(bl.c[0], bl.c[1], 0)
  const drumLen = bl.z[1] - bl.z[0]
  const bladeGeo = g(new THREE.BoxGeometry(bl.bladeW, bl.bladeT, drumLen))
  const blades = instanced('blower-fan', bladeGeo, bl.blades)
  for (let i = 0; i < bl.blades; i++) {
    const a = (i / bl.blades) * Math.PI * 2
    dummy.position.set(bl.bladeR * Math.cos(a), bl.bladeR * Math.sin(a), mid(bl.z))
    dummy.rotation.set(0, 0, a + Math.PI / 2 + bl.tilt)
    put(blades, i)
  }
  const backDisc = mesh('blower-fan', g(cylZ(bl.r, 0.06, segments.round)))
  backDisc.position.z = bl.z[0] + 0.03
  const midRing = mesh('blower-fan', g(ringZ(bl.ringRi, bl.r, bl.ringW, segments.round)))
  midRing.position.z = mid(bl.z)
  const shaft = mesh('blower-fan', g(cylZ(bl.hubR, drumLen, segments.small)))
  shaft.position.z = mid(bl.z)
  blower.add(blades, backDisc, midRing, shaft)
  root.add(def('blower-fan', blower))

  // ---------- louvres: a hinged flap and a row of vertical slats ----------
  const lv = DIMS.louvres
  const louvres = new THREE.Group()
  const flap = new THREE.Group()
  flap.position.set(lv.pivot[0], lv.pivot[1], 0)
  const flapMesh = mesh(
    'louvres',
    g(new THREE.BoxGeometry(lv.flapLen, lv.flapT, lv.flapZ[1] - lv.flapZ[0])),
  )
  flapMesh.position.set(lv.flapLen / 2, 0, mid(lv.flapZ))
  flap.add(flapMesh)
  const slatGeo = g(new THREE.BoxGeometry(...lv.slats.size))
  const slats = instanced('louvres', slatGeo, lv.slats.count)
  for (let i = 0; i < lv.slats.count; i++) {
    dummy.position.set(lv.slats.at[0], lv.slats.at[1], lv.slats.z0 + i * lv.slats.pitch)
    dummy.rotation.set(0, 0, -lv.slats.tilt)
    put(slats, i)
  }
  louvres.add(flap, slats)
  root.add(def('louvres', louvres))

  // ---------- room temperature sensor ----------
  const se = DIMS.sensor
  const sensor = new THREE.Group()
  const bulb = mesh(
    'temp-sensor',
    g(new THREE.SphereGeometry(se.bulbR, segments.small, segments.small)),
  )
  const stemLen = se.top - se.pos[1]
  const stem = mesh(
    'temp-sensor',
    g(new THREE.CylinderGeometry(se.stemR, se.stemR, stemLen, segments.small)),
  )
  stem.position.y = stemLen / 2
  sensor.add(bulb, stem)
  sensor.position.set(...se.pos)
  root.add(def('temp-sensor', sensor))

  // ---------- expansion valve ----------
  const va = DIMS.valve
  const valve = new THREE.Group()
  const vBody = mesh(
    'expansion-valve',
    g(new THREE.CylinderGeometry(va.bodyR, va.bodyR, va.bodyLen, segments.small)),
  )
  vBody.position.set(...va.pos)
  const vAct = mesh('expansion-valve', g(new THREE.BoxGeometry(...va.actuator.size)))
  vAct.position.set(mid(va.actuator.x), va.pos[1] + va.actuator.dy, va.pos[2])
  valve.add(vBody, vAct, mesh('expansion-valve', g(pipe(PATHS.valveOut, va.outR))))
  root.add(def('expansion-valve', valve))

  // ---------- refrigerant pipes ----------
  root.add(def('suction-line', mesh('suction-line', g(pipe(PATHS.suction, DIMS.pipe.suction)))))
  root.add(def('liquid-line', mesh('liquid-line', g(pipe(PATHS.liquid, DIMS.pipe.liquid)))))
  root.add(
    def('discharge-line', mesh('discharge-line', g(pipe(PATHS.discharge, DIMS.pipe.discharge)))),
  )

  // ---------- outdoor housing (front panel has a round opening) ----------
  const od = DIMS.outdoor
  const ot = od.shell
  const outdoor = new THREE.Group()
  const ob = (x: [number, number], y: [number, number], z: [number, number]) =>
    outdoor.add(mesh('outdoor-housing', g(box(x, y, z))))
  ob(od.x, [od.y[0], od.y[0] + ot], od.z) // floor
  ob(od.x, [od.y[1] - ot, od.y[1]], od.z) // roof
  ob([od.x[0], od.x[0] + ot], od.y, od.z)
  ob([od.x[1] - ot, od.x[1]], od.y, od.z)
  ob(od.x, od.y, [od.z[0], od.z[0] + ot]) // back
  const panel = new THREE.Shape()
  panel.moveTo(od.x[0], od.y[0])
  panel.lineTo(od.x[1], od.y[0])
  panel.lineTo(od.x[1], od.y[1])
  panel.lineTo(od.x[0], od.y[1])
  panel.closePath()
  const hole = new THREE.Path()
  hole.absarc(od.opening.c[0], od.opening.c[1], od.opening.r, 0, Math.PI * 2, true)
  panel.holes.push(hole)
  const panelGeo = g(
    new THREE.ExtrudeGeometry(panel, {
      depth: ot,
      bevelEnabled: false,
      curveSegments: segments.round,
    }).translate(0, 0, od.z[1] - ot),
  )
  outdoor.add(mesh('outdoor-housing', panelGeo))
  root.add(def('outdoor-housing', outdoor))

  // ---------- fan guard ----------
  const gd = DIMS.guard
  const guard = new THREE.Group()
  for (const r of gd.rings) {
    const ring = mesh('fan-guard', g(new THREE.TorusGeometry(r, gd.wire, 6, segments.round)))
    ring.position.set(DIMS.fan.c[0], DIMS.fan.c[1], gd.z)
    guard.add(ring)
  }
  const spokeLen = gd.rings[gd.rings.length - 1] + 0.05 - gd.hubR
  const spokes = instanced(
    'fan-guard',
    g(new THREE.BoxGeometry(spokeLen, gd.wire, gd.wire)),
    gd.spokes,
  )
  for (let i = 0; i < gd.spokes; i++) {
    const a = (i / gd.spokes) * Math.PI * 2
    const rc = gd.hubR + spokeLen / 2
    dummy.position.set(DIMS.fan.c[0] + rc * Math.cos(a), DIMS.fan.c[1] + rc * Math.sin(a), gd.z)
    dummy.rotation.set(0, 0, a)
    put(spokes, i)
  }
  const guardHub = mesh('fan-guard', g(cylZ(gd.hubR, 0.05, segments.small)))
  guardHub.position.set(DIMS.fan.c[0], DIMS.fan.c[1], gd.z)
  guard.add(spokes, guardHub)
  root.add(def('fan-guard', guard))

  // ---------- condenser fan: spinning rotor on a fixed motor and struts ----------
  const fa = DIMS.fan
  const fanGroup = new THREE.Group()
  fanGroup.position.set(fa.c[0], fa.c[1], 0)
  const fanRotor = new THREE.Group()
  fanRotor.position.z = fa.z
  fanRotor.add(mesh('condenser-fan', g(cylZ(fa.hubR, 0.3, segments.round))))
  const outline = new THREE.Shape()
  fa.outline.forEach(([r, s], i) => (i === 0 ? outline.moveTo(r, s) : outline.lineTo(r, s)))
  outline.closePath()
  const bladeShape = g(
    new THREE.ExtrudeGeometry(outline, { depth: fa.bladeT, bevelEnabled: false }).translate(
      0,
      0,
      -fa.bladeT / 2,
    ),
  )
  for (let i = 0; i < fa.blades; i++) {
    const arm = new THREE.Group()
    arm.rotation.z = (i / fa.blades) * Math.PI * 2
    const blade = mesh('condenser-fan', bladeShape)
    blade.rotation.x = fa.pitch
    arm.add(blade)
    fanRotor.add(arm)
  }
  const motor = mesh('condenser-fan', g(cylZ(fa.motor.r, fa.motor.len, segments.small)))
  motor.position.z = fa.motor.z
  fanGroup.add(fanRotor, motor)
  const strutGeo = g(new THREE.BoxGeometry(fa.struts.len, fa.struts.w, 0.04))
  for (let i = 0; i < fa.struts.count; i++) {
    const a = (i / fa.struts.count) * Math.PI * 2 + Math.PI / 6
    const s = mesh('condenser-fan', strutGeo)
    s.position.set(
      (fa.struts.len / 2) * Math.cos(a),
      (fa.struts.len / 2) * Math.sin(a),
      fa.struts.z,
    )
    s.rotation.z = a
    fanGroup.add(s)
  }
  root.add(def('condenser-fan', fanGroup))

  // ---------- condenser coil ----------
  const co = DIMS.condenser
  const coH = co.y[1] - co.y[0]
  const coFins = instanced(
    'condenser-coil',
    g(new THREE.BoxGeometry(co.finT, coH, co.z[1] - co.z[0])),
    co.finCount,
  )
  for (let i = 0; i < co.finCount; i++) {
    dummy.position.set(co.x[0] + 0.05 + i * co.finPitch, mid(co.y), mid(co.z))
    dummy.rotation.set(0, 0, 0)
    put(coFins, i)
  }
  const coTubes = instanced(
    'condenser-coil',
    g(cylX(co.tubeR, co.x[1] - co.x[0] + 0.05, segments.small)),
    co.rows,
  )
  for (let i = 0; i < co.rows; i++) {
    dummy.position.set(mid(co.x), co.y[0] + ((i + 0.5) * coH) / co.rows, mid(co.z))
    put(coTubes, i)
  }
  const cond = new THREE.Group()
  cond.add(coFins, coTubes)
  root.add(def('condenser-coil', cond))

  // ---------- compressor shell and the motor inside ----------
  const cp = DIMS.compressor
  const shell = mesh(
    'compressor',
    g(
      new THREE.LatheGeometry(
        cp.profile.map(([r, h]) => new THREE.Vector2(r, h)),
        segments.round,
      ),
    ),
  )
  shell.position.set(cp.cx, cp.y0, 0)
  root.add(def('compressor', shell))

  const mo = DIMS.motor
  const motorGroup = new THREE.Group()
  motorGroup.position.set(cp.cx, cp.y0, 0)
  const half = mo.h / 2
  const statorProfile = [
    [mo.statorRi, -half],
    [mo.statorRo, -half],
    [mo.statorRo, half],
    [mo.statorRi, half],
    [mo.statorRi, -half],
  ].map(([r, y]) => new THREE.Vector2(r, y))
  const stator = mesh('compressor-motor', g(new THREE.LatheGeometry(statorProfile, segments.round)))
  stator.position.y = mo.cy
  const compRotor = new THREE.Group()
  compRotor.position.y = mo.cy
  compRotor.add(
    mesh(
      'compressor-motor',
      g(new THREE.CylinderGeometry(mo.rotorR, mo.rotorR, mo.h * 0.9, segments.round)),
    ),
    mesh(
      'compressor-motor',
      g(new THREE.CylinderGeometry(mo.shaftR, mo.shaftR, mo.shaftLen, segments.small)),
    ),
  )
  const magnetGeo = g(new THREE.BoxGeometry(0.16, mo.h * 0.9, 0.1))
  for (let i = 0; i < mo.magnets; i++) {
    const a = (i / mo.magnets) * Math.PI * 2
    const m = mesh('compressor-motor', magnetGeo)
    m.position.set((mo.rotorR + 0.04) * Math.cos(a), 0, (mo.rotorR + 0.04) * Math.sin(a))
    m.rotation.y = -a
    compRotor.add(m)
  }
  motorGroup.add(stator, compRotor)
  root.add(def('compressor-motor', motorGroup))

  const heat: Record<HeatId, THREE.MeshStandardMaterial> = {
    'evaporator-coil': mat('evaporator-coil'),
    'condenser-coil': mat('condenser-coil'),
    compressor: mat('compressor'),
    'suction-line': mat('suction-line'),
    'discharge-line': mat('discharge-line'),
    'liquid-line': mat('liquid-line'),
    'expansion-valve': mat('expansion-valve'),
  }

  return { root, parts, geometries, blower, fanRotor, compRotor, flap, heat }
}
