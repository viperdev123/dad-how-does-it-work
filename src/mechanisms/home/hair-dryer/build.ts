// Builds the hair dryer scene graph. All numbers come from spec.ts.
import * as THREE from 'three'
import {
  bentPipe,
  bladeGeometry as airfoilBlade,
  cylX,
  latheX,
  roundedBox,
  splineHose,
} from '@/kit'
import type { LookSystem, MaterialRole } from '@/stage/looks'
import type { PartDef } from '../../types'
import { PART_TINT, partMeta } from './parts'
import {
  AXIS_Y,
  BODY,
  CAP,
  CORD,
  CORD_START,
  FAN,
  FILTER,
  HANDLE,
  HEATER,
  MOTOR,
  NOZZLE,
  RECTIFIER,
  SAFETY,
  SEG,
  SLEEVE,
  STREAKS,
  SWITCH,
  TILT_RAD,
  WIRES,
  capRadiusAt,
} from './spec'

const TAU = Math.PI * 2

export interface DryerScene {
  root: THREE.Group
  parts: PartDef[]
  geometries: THREE.BufferGeometry[]
  /** materials that are not made by the look system (the air streaks, the lint) */
  extraMaterials: THREE.Material[]
  /** turns about X: armature, commutator, shaft, hub and blades */
  spin: THREE.Group
  powerKnob: THREE.Object3D
  heatKnob: THREE.Object3D
  coolButton: THREE.Object3D
  /** the dished bimetal disc, and the movable contact it pushes */
  thermoDisc: THREE.Object3D
  thermoContact: THREE.Object3D
  /** the ceramic body of the fuse: hidden when it has melted */
  fuseBody: THREE.Object3D
  coilMaterial: THREE.MeshStandardMaterial
  lint: THREE.Object3D
  streaks: { mesh: THREE.InstancedMesh; u: number[]; a: number[]; s: number[] }
}

/** Closed lathe outline: the outer line plus the same line moved inwards by `wall` along its normal. */
function shellOutline(line: THREE.Vector2[], wall: number, sign: 1 | -1): [number, number][] {
  const n = line.length
  const inner: [number, number][] = []
  for (let i = 0; i < n; i++) {
    const a = line[Math.max(i - 1, 0)]
    const b = line[Math.min(i + 1, n - 1)]
    const tx = b.x - a.x
    const ty = b.y - a.y
    const len = Math.hypot(tx, ty) || 1
    const nx = (sign * ty) / len
    const ny = (-sign * tx) / len
    inner.push([Math.max(0.001, line[i].x - nx * wall), line[i].y - ny * wall])
  }
  const out: [number, number][] = line.map((p) => [p.x, p.y])
  out.push(...inner.reverse(), [line[0].x, line[0].y])
  return out
}
const smooth = (pts: readonly (readonly [number, number])[], per = 6) =>
  new THREE.SplineCurve(pts.map(([r, x]) => new THREE.Vector2(r, x))).getPoints(
    (pts.length - 1) * per,
  )

class Helix extends THREE.Curve<THREE.Vector3> {
  constructor(
    private r: number,
    private x0: number,
    private x1: number,
    private turns: number,
    private phase: number,
  ) {
    super()
  }
  getPoint(t: number, target = new THREE.Vector3()) {
    const a = this.phase + t * this.turns * TAU
    return target.set(this.x0 + t * (this.x1 - this.x0), this.r * Math.cos(a), this.r * Math.sin(a))
  }
}

/** One fan blade for the dryer: aerofoil section, twisted, along +Y from the hub radius. */
export function bladeGeometry(): THREE.BufferGeometry {
  const b = FAN.blades
  const geo = airfoilBlade({
    span: b.rTip - b.rRoot,
    rootChord: b.rootChord,
    tipChord: b.tipChord,
    rootTwist: b.rootTwist,
    tipTwist: b.tipTwist,
    rootThickness: b.thickness,
    tipThickness: b.thickness,
    camber: b.camber,
  })
  geo.translate(0, b.rRoot, 0)
  return geo
}

export function buildDryer(looks: LookSystem): DryerScene {
  const geometries: THREE.BufferGeometry[] = []
  const g = <G extends THREE.BufferGeometry>(geo: G): G => (geometries.push(geo), geo)
  const parts: PartDef[] = []
  const extraMaterials: THREE.Material[] = []

  // one material per part and role, so a part highlights as one
  const mats = new Map<string, THREE.MeshPhysicalMaterial>()
  const matOf = (id: string, role?: MaterialRole) => {
    const meta = partMeta(id)
    const r = role ?? meta.material
    const key = `${id}:${r}`
    let m = mats.get(key)
    if (!m) {
      m = looks.material(r, meta.group, r === 'paint' ? PART_TINT[id] : undefined)
      mats.set(key, m)
    }
    return m
  }
  const mesh = (id: string, geo: THREE.BufferGeometry, role?: MaterialRole) => {
    const m = new THREE.Mesh(g(geo), matOf(id, role))
    looks.adopt(m)
    return m
  }
  const instanced = (id: string, geo: THREE.BufferGeometry, count: number, role?: MaterialRole) => {
    const im = new THREE.InstancedMesh(g(geo), matOf(id, role), count)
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
    d.scale.set(1, 1, 1)
    d.updateMatrix()
    im.setMatrixAt(i, d.matrix)
  }
  const cylY = (r: number, y0: number, y1: number, s: number = SEG.round) =>
    new THREE.CylinderGeometry(r, r, y1 - y0, s).translate(0, (y0 + y1) / 2, 0)

  const root = new THREE.Group()
  const rig = new THREE.Group()
  rig.position.y = AXIS_Y
  root.add(rig)

  // ---------- the shell: body, nozzle, intake cap ----------
  rig.add(
    def(
      'dryer-body',
      mesh('dryer-body', latheX(shellOutline(smooth(BODY.outer), BODY.wall, 1), SEG.ring * 2)),
    ),
  )
  rig.add(
    def(
      'nozzle',
      mesh('nozzle', latheX(shellOutline(smooth(NOZZLE.outer, 8), NOZZLE.wall, 1), SEG.ring * 2)),
    ),
  )

  const cap = new THREE.Group()
  cap.add(mesh('intake-cap', latheX(shellOutline(smooth(CAP.outer), CAP.wall, 1), SEG.ring * 2)))
  {
    const s = CAP.slots
    const slot = instanced(
      'intake-cap',
      g(roundedBox(s.len, s.thick, s.width, s.thick / 2.5, 2)),
      s.count,
      'rubber',
    )
    const dr = capRadiusAt(s.x + 0.05) - capRadiusAt(s.x - 0.05)
    const lean = Math.atan2(dr, 0.1)
    const m = new THREE.Matrix4()
    for (let i = 0; i < s.count; i++) {
      const a = (i * TAU) / s.count
      m.makeRotationX(a)
        .multiply(new THREE.Matrix4().makeTranslation(s.x, capRadiusAt(s.x) + s.thick * 0.3, 0))
        .multiply(new THREE.Matrix4().makeRotationZ(lean))
      slot.setMatrixAt(i, m)
    }
    cap.add(slot)
  }
  rig.add(def('intake-cap', cap))

  // ---------- filter ----------
  const filter = new THREE.Group()
  for (const r of FILTER.rings)
    filter.add(
      mesh(
        'intake-filter',
        new THREE.TorusGeometry(r, FILTER.wire, SEG.tube, SEG.ring * 2).rotateY(Math.PI / 2),
      ),
    )
  filter.children.forEach((c) => c.position.set(FILTER.x, 0, 0))
  {
    const spokes = instanced(
      'intake-filter',
      new THREE.CylinderGeometry(FILTER.wire, FILTER.wire, FILTER.radius, 6).translate(
        0,
        FILTER.radius / 2,
        0,
      ),
      FILTER.spokes,
    )
    for (let i = 0; i < FILTER.spokes; i++)
      radial(spokes, i, FILTER.x, 0, (i * TAU) / FILTER.spokes)
    filter.add(spokes)
  }
  rig.add(def('intake-filter', filter))

  // ---------- motor ----------
  const { can, magnets, armature, commutator, brushes, shaft, support } = MOTOR
  const canProfile: THREE.Vector2[] = [
    [shaft.r + 0.02, can.x[0]],
    [can.ro - 0.03, can.x[0]],
    [can.ro, can.x[0] + 0.05],
    [can.ro, can.x[1] - 0.05],
    [can.ro - 0.03, can.x[1]],
    [shaft.r + 0.02, can.x[1]],
  ].map(([r, x]) => new THREE.Vector2(r, x))
  rig.add(
    def('motor-can', mesh('motor-can', latheX(shellOutline(canProfile, can.wall, 1), SEG.round))),
  )

  {
    const ring = (a0: number, a1: number) => {
      const s = new THREE.Shape()
      s.absarc(0, 0, magnets.ro, a0, a1, false)
      s.absarc(0, 0, magnets.ri, a1, a0, true)
      s.closePath()
      const geo = new THREE.ExtrudeGeometry(s, {
        depth: magnets.x[1] - magnets.x[0],
        bevelEnabled: false,
        curveSegments: 16,
      })
      // shape in XY, extruded along +Z → length along +X, shape y stays y
      geo.rotateY(Math.PI / 2)
      geo.translate(magnets.x[0], 0, 0)
      return geo
    }
    const half = magnets.arc / 2
    const grp = new THREE.Group()
    grp.add(mesh('motor-magnets', ring(Math.PI / 2 - half, Math.PI / 2 + half)))
    grp.add(mesh('motor-magnets', ring(-Math.PI / 2 - half, -Math.PI / 2 + half)))
    rig.add(def('motor-magnets', grp))
  }

  {
    const plate = instanced(
      'motor-support',
      new THREE.BoxGeometry(support.x[1] - support.x[0], support.r1 - support.r0, support.thick),
      support.count,
    )
    for (let i = 0; i < support.count; i++)
      radial(
        plate,
        i,
        (support.x[0] + support.x[1]) / 2,
        (support.r0 + support.r1) / 2,
        Math.PI / 4 + (i * TAU) / support.count,
      )
    rig.add(def('motor-support', plate))
  }

  const spin = new THREE.Group()
  rig.add(spin)

  {
    const grp = new THREE.Group()
    const len = armature.x[1] - armature.x[0]
    const core = mesh('armature', cylX(armature.r, len, SEG.round))
    core.position.x = (armature.x[0] + armature.x[1]) / 2
    grp.add(core)
    const wind = instanced(
      'armature',
      new THREE.CapsuleGeometry(armature.wind, len - armature.wind * 2, 4, 8).rotateZ(Math.PI / 2),
      armature.slots,
      'brass',
    )
    for (let i = 0; i < armature.slots; i++)
      radial(wind, i, core.position.x, armature.r, (i * TAU) / armature.slots)
    grp.add(wind)
    spin.add(def('armature', grp))
  }
  {
    const grp = new THREE.Group()
    const len = commutator.x[1] - commutator.x[0]
    const body = mesh('commutator', cylX(commutator.r, len, SEG.round))
    body.position.x = (commutator.x[0] + commutator.x[1]) / 2
    grp.add(body)
    const gaps = instanced(
      'commutator',
      new THREE.BoxGeometry(len + 0.01, 0.03, 0.03),
      commutator.bars,
      'dark',
    )
    for (let i = 0; i < commutator.bars; i++)
      radial(gaps, i, body.position.x, commutator.r, (i * TAU) / commutator.bars)
    grp.add(gaps)
    spin.add(def('commutator', grp))
  }
  {
    const grp = new THREE.Group()
    for (const sign of [1, -1]) {
      const b = mesh(
        'brushes',
        roundedBox(brushes.size[0], brushes.size[1], brushes.size[2], 0.03, 2),
      )
      b.position.set(brushes.x, sign * brushes.y, 0)
      grp.add(b)
    }
    rig.add(def('brushes', grp))
  }
  {
    const s = mesh('motor-shaft', cylX(shaft.r, shaft.x[1] - shaft.x[0], SEG.small))
    s.position.x = (shaft.x[0] + shaft.x[1]) / 2
    spin.add(def('motor-shaft', s))
  }

  // ---------- fan ----------
  {
    const { hub } = FAN
    const grp = new THREE.Group()
    const body = mesh('fan-hub', cylX(hub.r, hub.x[1] - hub.x[0], SEG.round))
    body.position.x = (hub.x[0] + hub.x[1]) / 2
    const nose = mesh(
      'fan-hub',
      new THREE.ConeGeometry(hub.r, hub.noseLen, SEG.round).rotateZ(-Math.PI / 2),
    )
    nose.position.x = hub.x[1] + hub.noseLen / 2
    grp.add(body, nose)
    spin.add(def('fan-hub', grp))

    const b = FAN.blades
    const blades = instanced('fan-blades', bladeGeometry(), b.count)
    for (let i = 0; i < b.count; i++) {
      d.position.set(b.x, 0, 0)
      d.rotation.set((i * TAU) / b.count, 0, 0)
      d.updateMatrix()
      blades.setMatrixAt(i, d.matrix)
    }
    spin.add(def('fan-blades', blades))
  }

  // ---------- heater ----------
  {
    const { mica, coil } = HEATER
    const len = mica.x[1] - mica.x[0]
    const grp = new THREE.Group()
    const a = mesh('mica-frame', roundedBox(len, mica.half * 2, mica.thick, 0.02, 2))
    const b = mesh('mica-frame', roundedBox(len, mica.thick, mica.half * 2, 0.02, 2))
    a.position.x = b.position.x = (mica.x[0] + mica.x[1]) / 2
    grp.add(a, b)
    rig.add(def('mica-frame', grp))

    const wire = new THREE.Group()
    const helix = new Helix(coil.outer.r, coil.x[0], coil.x[1], coil.outer.turns, Math.PI)
    wire.add(
      mesh(
        'heating-coil',
        new THREE.TubeGeometry(helix, Math.ceil(coil.outer.turns * 28), coil.outer.wire, 6, false),
      ),
    )
    for (const [x, y] of [
      [coil.x[0] - coil.lug.len / 2, -coil.outer.r],
      [coil.x[1] + coil.lug.len / 2, coil.outer.r],
    ]) {
      const lug = mesh('heating-coil', cylX(coil.lug.r, coil.lug.len, SEG.small), 'brass')
      lug.position.set(x, y, 0)
      wire.add(lug)
    }
    rig.add(def('heating-coil', wire))
  }
  const coilMaterial = matOf('heating-coil', 'dark')

  // ---------- thermostat and fuse ----------
  const thermo = new THREE.Group()
  thermo.position.set(SAFETY.thermostat.x, 0, SAFETY.thermostat.z)
  const T = SAFETY.thermostat
  thermo.add(mesh('thermostat', cylY(T.canR, T.base, T.base + T.canH, SEG.round)))
  const disc = new THREE.Group()
  disc.position.y = T.discY
  disc.add(
    mesh(
      'thermostat',
      new THREE.SphereGeometry(T.discR * 1.6, 20, 8, 0, TAU, 0, 0.4).translate(
        0,
        -T.discR * 1.6 + 0.07,
        0,
      ),
      'brass',
    ),
  )
  thermo.add(disc)
  const contact = new THREE.Group()
  contact.position.set(0, T.discY + 0.18, 0)
  contact.add(mesh('thermostat', roundedBox(0.3, 0.05, 0.1, 0.02, 2), 'dark'))
  thermo.add(contact)
  thermo.add(
    mesh(
      'thermostat',
      cylY(T.canR * 0.45, T.base + T.canH, T.base + T.canH + 0.12, SEG.small),
      'dark',
    ),
  )
  rig.add(def('thermostat', thermo))

  const F = SAFETY.fuse
  const fuse = new THREE.Group()
  fuse.position.set(F.x, F.y, F.z)
  const fuseBody = mesh('thermal-fuse', cylX(F.r, F.len - F.capLen * 2, SEG.small * 2))
  const capGeo = cylX(F.capR, F.capLen, SEG.small * 2)
  const c1 = mesh('thermal-fuse', capGeo, 'steel')
  const c2 = mesh('thermal-fuse', capGeo.clone(), 'steel')
  c1.position.x = -(F.len - F.capLen) / 2
  c2.position.x = (F.len - F.capLen) / 2
  fuse.add(fuseBody, c1, c2)
  rig.add(def('thermal-fuse', fuse))

  // ---------- handle and everything inside it ----------
  const handle = new THREE.Group()
  handle.position.set(HANDLE.x, HANDLE.y, 0)
  handle.rotation.z = -TILT_RAD
  rig.add(handle)
  {
    const line = smooth(
      HANDLE.outer.map(([r, y]) => [r, y] as [number, number]),
      6,
    )
    // a lathe about Y (the handle axis), squashed into an oval
    const lathe = new THREE.LatheGeometry(
      shellOutline(line, HANDLE.wall, -1).map(([r, y]) => new THREE.Vector2(r, y)),
      SEG.ring,
    )
    lathe.scale(1, 1, HANDLE.squash)
    handle.add(def('handle', mesh('handle', lathe)))

    // strain relief under the handle
    const st = HANDLE.strain
    const relief = mesh(
      'power-cord',
      new THREE.CylinderGeometry(st.r0, st.r1, st.len, SEG.small * 2),
      'rubber',
    )
    relief.position.y = HANDLE.bottomY - st.len / 2
    handle.add(relief)
  }

  const sw = SWITCH
  const switchBlock = (id: string, y: number) => {
    const grp = new THREE.Group()
    const block = mesh(
      id,
      roundedBox(sw.block.size[0], sw.block.size[1], sw.block.size[2], 0.04, 2),
      'case',
    )
    block.position.set(sw.block.x, y, sw.block.z)
    const knob = new THREE.Group()
    knob.position.set(0, y, 0)
    const k = mesh(id, roundedBox(0.34, 0.3, 0.3, 0.07, 3))
    k.position.set(sw.frontX, 0, sw.block.z)
    const stem = mesh(id, new THREE.BoxGeometry(sw.stem, 0.12, 0.12), 'dark')
    stem.position.set(sw.frontX - 0.12, 0, sw.block.z)
    knob.add(k, stem)
    grp.add(block, knob)
    return { grp, knob }
  }
  const ps = switchBlock('power-switch', sw.power.y)
  handle.add(def('power-switch', ps.grp))
  const hs = switchBlock('heat-switch', sw.heat.y)
  handle.add(def('heat-switch', hs.grp))
  // switchBlock moved the knob to y already: the pose sets knob.position.y = y + offset
  ps.knob.userData.rest = sw.power.y
  hs.knob.userData.rest = sw.heat.y

  const coolButton = new THREE.Group()
  {
    const grp = new THREE.Group()
    const housing = mesh('cool-shot-button', roundedBox(0.4, 0.55, 0.5, 0.05, 2), 'case')
    housing.position.set(sw.block.x - 0.05, sw.cool.y, sw.block.z)
    const button = coolButton
    button.position.set(0, sw.cool.y, 0)
    const cap = mesh(
      'cool-shot-button',
      roundedBox(sw.cool.size[0], sw.cool.size[1], sw.cool.size[2], 0.08, 3),
    )
    cap.position.set(sw.frontX, 0, sw.block.z)
    const spring = mesh(
      'cool-shot-button',
      new THREE.TubeGeometry(
        new Helix(sw.spring.r, sw.spring.x[0], sw.spring.x[1], sw.spring.turns, 0),
        sw.spring.turns * 12,
        sw.spring.wire,
        5,
        false,
      ),
      'steel',
    )
    spring.position.z = sw.block.z
    button.add(cap, spring)
    grp.add(housing, button)
    handle.add(def('cool-shot-button', grp))
    button.userData.rest = sw.cool.y
  }

  {
    const R = RECTIFIER
    const grp = new THREE.Group()
    const board = mesh('rectifier', new THREE.BoxGeometry(R.board[0], R.board[1], R.board[2]))
    board.position.set(0.05, R.y, R.z)
    grp.add(board)
    const dg = R.diodes
    const bodies = instanced(
      'rectifier',
      new THREE.CylinderGeometry(dg.r, dg.r, dg.len, 10).rotateZ(Math.PI / 2),
      dg.count,
      'rubber',
    )
    const bands = instanced(
      'rectifier',
      new THREE.CylinderGeometry(dg.r * 1.08, dg.r * 1.08, dg.band, 10).rotateZ(Math.PI / 2),
      dg.count,
      'chrome',
    )
    for (let i = 0; i < dg.count; i++) {
      const cx = 0.05 + (i % 2 === 0 ? -dg.dx : dg.dx) * 0.5
      const cy = R.y + (i < 2 ? dg.dy : -dg.dy) * 0.5
      const z = R.z + R.board[2] / 2 + dg.r
      d.position.set(cx, cy, z)
      d.rotation.set(0, 0, 0)
      d.updateMatrix()
      bodies.setMatrixAt(i, d.matrix)
      d.position.set(cx + dg.len / 2 - dg.band, cy, z)
      d.updateMatrix()
      bands.setMatrixAt(i, d.matrix)
    }
    grp.add(bodies, bands)
    handle.add(def('rectifier', grp))
  }

  // ---------- wiring and cord ----------
  {
    const grp = new THREE.Group()
    for (const w of WIRES) grp.add(mesh('wiring', bentPipe(w.points, w.radius, w.bend, 8)))
    rig.add(def('wiring', grp))
  }
  {
    const grp = new THREE.Group()
    const pts = CORD.path.map(
      ([dx, dy, dz]) => [CORD_START[0] + dx, CORD_START[1] + dy, dz] as [number, number, number],
    )
    grp.add(mesh('power-cord', splineHose(pts, CORD.radius, 10)))
    const end = pts[pts.length - 1]
    const pl = CORD.plug
    const plug = mesh('power-cord', roundedBox(pl.size[0], pl.size[1], pl.size[2], 0.1, 3), 'case')
    plug.position.set(end[0] - pl.size[0] / 2 + 0.05, end[1], end[2])
    grp.add(plug)
    for (const sign of [1, -1]) {
      const pin = mesh('power-cord', cylX(pl.pin.r, pl.pin.len, 8), 'brass')
      pin.position.set(
        plug.position.x - pl.size[0] / 2 - pl.pin.len / 2,
        end[1],
        end[2] + sign * pl.pin.gap,
      )
      grp.add(pin)
    }
    rig.add(def('power-cord', grp))
  }

  // ---------- the lint that blocks the intake (not a part: never picked) ----------
  const lintGeo = g(new THREE.SphereGeometry(1, 24, 14))
  const lintMat = looks.material('friction', 'idler')
  mats.set('lint', lintMat)
  const lint = new THREE.Mesh(lintGeo, lintMat)
  lint.scale.set(SLEEVE.thick, SLEEVE.r, SLEEVE.r)
  lint.position.x = SLEEVE.x
  lint.raycast = () => {}
  lint.visible = false
  looks.adopt(lint)
  rig.add(lint)

  // ---------- air streaks (not a part: never picked) ----------
  const st = STREAKS
  const streakMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  })
  extraMaterials.push(streakMat)
  const streakMesh = new THREE.InstancedMesh(
    g(new THREE.BoxGeometry(st.size[0], st.size[1], st.size[2])),
    streakMat,
    st.count,
  )
  streakMesh.raycast = () => {}
  streakMesh.frustumCulled = false
  const u: number[] = []
  const a: number[] = []
  const s: number[] = []
  for (let i = 0; i < st.count; i++) {
    u.push(((i * 0.618034) % 1) as number)
    a.push(((i * 2.399963) % TAU) as number)
    s.push(((i * 0.381966 + 0.13) % 1) as number)
  }
  streakMesh.setColorAt(0, new THREE.Color(st.coolColor))
  rig.add(streakMesh)

  return {
    root,
    parts,
    geometries,
    extraMaterials,
    spin,
    powerKnob: ps.knob,
    heatKnob: hs.knob,
    coolButton,
    thermoDisc: disc,
    thermoContact: contact,
    fuseBody,
    coilMaterial,
    lint,
    streaks: { mesh: streakMesh, u, a, s },
  }
}
