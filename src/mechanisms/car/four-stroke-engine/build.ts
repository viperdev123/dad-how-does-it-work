// Builds the engine scene graph. All numbers come from spec.ts.
import * as THREE from 'three'
import {
  bentPipe,
  bevelExtrude,
  cylX,
  filletPolyline,
  latheX,
  mergeGeometries,
  roundedBox,
} from '@/kit'
import type { LookSystem, MaterialRole } from '@/stage/looks'
import type { PartDef } from '../../types'
import { camOutline, circleHull, makeLoop, offsetConvex, type Pt } from './geom'
import { valveCentre } from './model'
import { partMeta } from './parts'
import {
  BELT,
  CAM,
  CAM_PULLEY_R,
  CAM_Y,
  CRANK_PULLEY_R,
  DECK_Y,
  DIMS,
  ENGINE,
  FINISH,
  GAS_COLORS,
  ROOF_Y,
  SHAPE,
  SPARK_COLOR,
  VALVE,
} from './spec'

export interface ValveRig {
  group: THREE.Group
  stem: THREE.Mesh
  retainer: THREE.Mesh
  bucket: THREE.Mesh
  spring: THREE.Mesh
  /** the spring's free height */
  free: number
}

export interface EngineScene {
  root: THREE.Group
  parts: PartDef[]
  geometries: THREE.BufferGeometry[]
  crank: THREE.Group
  rod: THREE.Group
  piston: THREE.Group
  rings: THREE.Group
  gas: THREE.Mesh
  gasMaterial: THREE.MeshPhysicalMaterial
  intake: ValveRig
  exhaust: ValveRig
  intakeCam: THREE.Group
  exhaustCam: THREE.Group
  flywheel: THREE.Group
  crankPulley: THREE.Group
  belt: {
    teeth: THREE.InstancedMesh
    count: number
    length: number
    at: ReturnType<typeof makeLoop>['at']
  }
  plate: THREE.Group
  spark: THREE.Mesh
}

const rad = (d: number) => (d * Math.PI) / 180
const xyz = (p: readonly number[]) => [p[0], p[1], 0] as [number, number, number]

/** Lathe about +Y; profile is [radius, y]. */
const latheY = (profile: readonly (readonly [number, number])[], seg: number = FINISH.segRound) =>
  new THREE.LatheGeometry(
    profile.map(([r, y]) => new THREE.Vector2(r, y)),
    seg,
  )
/** Lathe about +Z; profile is [radius, z]. */
const latheZ = (profile: readonly (readonly [number, number])[], seg: number = FINISH.segRound) =>
  latheY(profile, seg).rotateX(Math.PI / 2)
const cylZ = (r: number, z0: number, z1: number, seg: number = FINISH.segSmall) =>
  new THREE.CylinderGeometry(r, r, Math.abs(z1 - z0), seg)
    .rotateX(Math.PI / 2)
    .translate(0, 0, (z0 + z1) / 2)
const cylY = (r: number, y0: number, y1: number, seg: number = FINISH.segSmall) =>
  new THREE.CylinderGeometry(r, r, y1 - y0, seg).translate(0, (y0 + y1) / 2, 0)
const fillet = (pts: readonly (readonly [number, number])[], r: number = FINISH.fillet) =>
  filletPolyline(pts, r, FINISH.filletSeg)
const shapeOf = (pts: readonly Pt[]) =>
  new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)))
const circleShape = (r: number, hole?: number) => {
  const s = new THREE.Shape()
  s.absarc(0, 0, r, 0, Math.PI * 2, false)
  if (hole) {
    const h = new THREE.Path()
    h.absarc(0, 0, hole, 0, Math.PI * 2, true)
    s.holes.push(h)
  }
  return s
}

/**
 * A hollow box seen in section: the outline extruded as a wall ring, plus a plate on each face.
 * The front plate lies on the camera side, so the cutaway removes it and shows the inside.
 */
function shell(
  outline: THREE.Shape,
  halfD: number,
  plate: number,
  bevel: number,
  plateShape: THREE.Shape = new THREE.Shape(outline.getPoints(FINISH.segSmall)),
) {
  const ring = bevelExtrude(outline, halfD * 2, bevel)
  const lap = FINISH.plateLap
  const solid = plateShape
  const back = new THREE.ExtrudeGeometry(solid, { depth: plate + lap, bevelEnabled: false })
  back.translate(0, 0, -halfD - plate)
  const front = new THREE.ExtrudeGeometry(solid, { depth: plate + lap, bevelEnabled: false })
  front.translate(0, 0, halfD - lap)
  const merged = mergeGeometries([ring, back, front])
  ring.dispose()
  back.dispose()
  front.dispose()
  return merged
}

export function buildEngine(looks: LookSystem): EngineScene {
  const geometries: THREE.BufferGeometry[] = []
  const g = <G extends THREE.BufferGeometry>(geo: G): G => (geometries.push(geo), geo)
  const parts: PartDef[] = []

  const mesh = (id: string, geo: THREE.BufferGeometry, role?: MaterialRole, tint?: number) => {
    const meta = partMeta(id)
    return looks.mesh(geo, role ?? meta.material, meta.group, tint)
  }
  const def = <O extends THREE.Object3D>(id: string, object: O): O => {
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

  // ---------- engine block (crankcase) ----------
  {
    const c = DIMS.case
    const W = c.halfW
    const Wi = W - c.wall
    const yb = c.bottom
    const ybi = yb + c.wall
    const o = c.opening
    const path: Pt[] = [
      [-W, (c.top + yb) / 2],
      [-W, c.top],
      [-o, c.top],
      [-o, c.innerTop],
      [-Wi, c.innerTop],
      [-Wi, ybi],
      [Wi, ybi],
      [Wi, c.innerTop],
      [o, c.innerTop],
      [o, c.top],
      [W, c.top],
      [W, yb],
      [-W, yb],
      [-W, (c.top + yb) / 2],
    ]
    const outline = shapeOf(filletPolyline(path, c.round, FINISH.segSmall / 2))
    // the cover plates close the whole outer outline, cavity included
    const mid = (c.top + yb) / 2
    const faceShape = shapeOf(
      filletPolyline(
        [
          [-W, mid],
          [-W, c.top],
          [W, c.top],
          [W, yb],
          [-W, yb],
          [-W, mid],
        ],
        c.round,
        FINISH.segSmall / 2,
      ),
    )
    const block = new THREE.Group()
    block.add(mesh('engine-block', g(shell(outline, c.halfD, c.plate, c.bevel, faceShape))))
    // bearing bosses on both faces, round like a real casting
    for (const s of [-1, 1]) {
      const boss = mesh(
        'engine-block',
        g(
          latheZ(
            fillet([
              [0.5, 0],
              [c.bossR, 0],
              [c.bossR, c.bossLen],
              [0.5, c.bossLen],
            ]),
          ),
        ),
      )
      boss.scale.z = s
      boss.position.z = s * (c.halfD + c.plate)
      block.add(boss)
    }
    root.add(def('engine-block', block))
  }

  // ---------- cylinder barrel with cooling fins ----------
  {
    const b = DIMS.barrel
    const ri = ENGINE.bore / 2
    const pts: Pt[] = [
      [ri, b.y0],
      [b.flangeR, b.y0],
      [b.flangeR, b.y0 + b.flangeH],
      [b.ro, b.y0 + b.flangeH + 0.1],
    ]
    for (let y = b.finY0; y + b.finT < DECK_Y - 0.1; y += b.finPitch)
      pts.push([b.ro, y], [b.finR, y + 0.02], [b.finR, y + b.finT - 0.02], [b.ro, y + b.finT])
    pts.push([b.ro, DECK_Y], [ri, DECK_Y], [ri, b.y0])
    root.add(def('cylinder', mesh('cylinder', g(latheY(fillet(pts, SHAPE.finRound))))))
  }

  // ---------- cylinder head ----------
  {
    const h = DIMS.head
    const ri = ENGINE.bore / 2
    const pts: Pt[] = [
      [0, ROOF_Y],
      [ri, ROOF_Y],
      [ri, DECK_Y],
      [h.ro, DECK_Y],
    ]
    for (let y = h.finY0; y + h.finT < h.y1 - 0.05; y += h.finPitch)
      pts.push([h.ro, y], [h.finR, y + 0.02], [h.finR, y + h.finT - 0.02], [h.ro, y + h.finT])
    pts.push([h.ro, h.y1], [0, h.y1])
    const head = new THREE.Group()
    head.add(mesh('cylinder-head', g(latheY(fillet(pts, SHAPE.finRound)))))
    const guide = g(cylY(h.guideR, h.y1 - 0.4, VALVE.guideTop))
    for (const sx of [-1, 1]) {
      const m = mesh('cylinder-head', guide)
      m.position.x = sx * VALVE.x
      head.add(m)
    }
    root.add(def('cylinder-head', head))
  }

  // ---------- cam cover ----------
  {
    const c = DIMS.cover
    const r = Math.min(c.round, (c.y1 - c.y0) / 2)
    const s = new THREE.Shape()
    const x0 = -c.halfW
    const x1 = c.halfW
    s.moveTo(x0, c.y0)
    s.lineTo(x1, c.y0)
    s.lineTo(x1, c.y1 - r)
    s.absarc(x1 - r, c.y1 - r, r, 0, Math.PI / 2, false)
    s.lineTo(x0 + r, c.y1)
    s.absarc(x0 + r, c.y1 - r, r, Math.PI / 2, Math.PI, false)
    s.lineTo(x0, c.y0)
    const hole = new THREE.Path()
    const w = c.wall
    const ri = Math.max(0.01, r - w)
    hole.moveTo(x0 + w, c.y0 + w)
    hole.lineTo(x0 + w, c.y1 - w - ri)
    hole.absarc(x0 + w + ri, c.y1 - w - ri, ri, Math.PI, Math.PI / 2, true)
    hole.lineTo(x1 - w - ri, c.y1 - w)
    hole.absarc(x1 - w - ri, c.y1 - w - ri, ri, Math.PI / 2, 0, true)
    hole.lineTo(x1 - w, c.y0 + w)
    hole.lineTo(x0 + w, c.y0 + w)
    s.holes.push(hole)
    root.add(def('cam-cover', mesh('cam-cover', g(shell(s, c.halfD, c.plate, c.bevel)))))
  }

  // ---------- combustion gas (a column between the crown and the roof) ----------
  const gasGeo = g(
    new THREE.CylinderGeometry(DIMS.gas.r, DIMS.gas.r, 1, SHAPE.gasSegments, 1, true).translate(
      0,
      0.5,
      0,
    ),
  )
  const gas = mesh('combustion-gas', gasGeo)
  gas.material.color.setHex(GAS_COLORS.fresh)
  root.add(def('combustion-gas', gas))

  // ---------- piston, rings, pin ----------
  const pc = DIMS.piston
  const piston = new THREE.Group()
  {
    const top = ENGINE.pinToCrown
    const inner = pc.r - pc.wall
    const profile = fillet(
      [
        [0, top - pc.crownT],
        [inner, top - pc.crownT],
        [inner, -pc.skirtBelow],
        [pc.r, -pc.skirtBelow],
        [pc.r, top - 0.07],
        [pc.r - 0.09, top],
        [0, top],
      ],
      0.05,
    )
    piston.add(mesh('piston', g(latheY(profile))))
    piston.add(
      mesh('piston', g(cylZ(pc.pinR, -pc.pinLen / 2, pc.pinLen / 2, FINISH.segSmall)), 'chrome'),
    )
    root.add(def('piston', piston))
  }
  const rings = new THREE.Group()
  {
    const ringGeo = g(
      latheY(
        fillet(
          [
            [pc.r - 0.04, -pc.ringT / 2],
            [pc.ringR, -pc.ringT / 2],
            [pc.ringR, pc.ringT / 2],
            [pc.r - 0.04, pc.ringT / 2],
            [pc.r - 0.04, -pc.ringT / 2],
          ],
          0.01,
        ),
      ),
    )
    for (const y of pc.rings) {
      const m = mesh('piston-rings', ringGeo)
      m.position.y = y
      rings.add(m)
    }
    root.add(def('piston-rings', rings))
  }

  // ---------- connecting rod ----------
  const rod = new THREE.Group()
  {
    const r = DIMS.rod
    const l = ENGINE.rodLen
    const eye = (R: number, hole: number, y: number) => {
      const m = mesh('connecting-rod', g(bevelExtrude(circleShape(R, hole), r.eye, r.bevel)))
      m.position.y = y
      return m
    }
    rod.add(eye(r.bigR, r.bigHole, 0), eye(r.smallR, r.smallHole, l))
    const beam: Pt[] = [
      [-r.beam[0], r.beamStart],
      [-r.beam[1], l - r.beamEnd],
      [r.beam[1], l - r.beamEnd],
      [r.beam[0], r.beamStart],
      [-r.beam[0], r.beamStart],
    ]
    rod.add(
      mesh('connecting-rod', g(bevelExtrude(shapeOf(fillet(beam, 0.08)), r.beamDepth, r.bevel))),
    )
    const shellGeo = g(cylZ(r.shellR, -r.shellLen / 2, r.shellLen / 2, FINISH.segRound))
    rod.add(mesh('connecting-rod', shellGeo, 'brass'))
    root.add(def('connecting-rod', rod))
  }

  // ---------- crankshaft ----------
  const crank = new THREE.Group()
  {
    const c = DIMS.crank
    const R = ENGINE.crankR
    // web outline, drawn from its distance to the axis in every direction: a hub, a lobe that
    // carries the crank pin, and a counterweight opposite it
    const reach = (t: number) => {
      const ux = Math.cos(t)
      const uy = Math.sin(t)
      let best: number = c.hubR
      const b = uy * R
      const disc = c.lobeR * c.lobeR - (R * R - b * b)
      if (b > 0 && disc >= 0) best = Math.max(best, b + Math.sqrt(disc))
      const dt = Math.abs(((t + Math.PI / 2 + Math.PI * 3) % (Math.PI * 2)) - Math.PI)
      const span = rad(c.cwSpan)
      const k = Math.min(1, Math.max(0, (span - dt) / (span * 0.35)))
      const s = k * k * (3 - 2 * k)
      best = Math.max(best, c.hubR + (c.cwR - c.hubR) * s)
      void ux
      return best
    }
    const web: Pt[] = []
    for (let i = 0; i < SHAPE.webSamples; i++) {
      const t = (i / SHAPE.webSamples) * Math.PI * 2
      web.push([Math.cos(t) * reach(t), Math.sin(t) * reach(t)])
    }
    const webGeo = g(bevelExtrude(shapeOf(web), SHAPE.webDepth, SHAPE.webBevel))
    for (const s of [-1, 1]) {
      const m = mesh('crankshaft', webGeo, 'dark')
      m.position.z = s * ((c.webIn + c.webOut) / 2)
      crank.add(m)
    }
    crank.add(mesh('crankshaft', g(cylZ(c.journalR, c.webOut, c.frontEnd, FINISH.segRound))))
    crank.add(mesh('crankshaft', g(cylZ(c.journalR, -c.webOut, c.backEnd, FINISH.segRound))))
    crank.add(mesh('crankshaft', g(cylZ(c.noseR, c.backEnd, c.noseEnd, FINISH.segSmall))))
    const pin = mesh('crankshaft', g(cylZ(c.pinR, -c.pinHalf, c.pinHalf, FINISH.segRound)))
    pin.position.y = R
    crank.add(pin)
    root.add(def('crankshaft', crank))
  }

  // ---------- timing mark helper ----------
  const markGeo = g(roundedBox(SHAPE.mark.w, SHAPE.mark.h, SHAPE.mark.t, SHAPE.mark.t / 2.5, 2))
  const mark = (parent: THREE.Object3D, id: string, radius: number, z: number, angle = 0) => {
    const holder = new THREE.Group()
    holder.rotation.z = angle
    const m = looks.mesh(markGeo, 'paint', partMeta(id).group, SHAPE.mark.color)
    m.position.set(0, radius, z)
    holder.add(m)
    parent.add(holder)
  }

  // ---------- flywheel ----------
  const flywheel = new THREE.Group()
  {
    const f = DIMS.flywheel
    const fw = mesh('flywheel', g(latheZ(fillet(SHAPE.flywheel, 0.04))))
    flywheel.add(fw)
    mark(flywheel, 'flywheel', f.markR, f.thick / 2 + SHAPE.mark.t / 2)
    mark(flywheel, 'flywheel', f.markR, -f.thick / 2 - SHAPE.mark.t / 2)
    flywheel.position.z = f.z
    root.add(def('flywheel', flywheel))
  }

  // ---------- pulleys ----------
  const pulley = (id: string, R: number, bore: number) => {
    const hw = BELT.width / 2
    const T = BELT.flangeT
    const F = BELT.flange
    const Rr = R - 0.03
    const geo = g(
      latheZ(
        fillet(
          [
            [bore, -hw - T],
            [R + F, -hw - T],
            [R + F, -hw],
            [Rr, -hw],
            [Rr, hw],
            [R + F, hw],
            [R + F, hw + T],
            [bore, hw + T],
            [bore, -hw - T],
          ],
          0.015,
        ),
      ),
    )
    const grp = new THREE.Group()
    grp.add(mesh(id, geo))
    mark(grp, id, R + F - SHAPE.mark.h / 2 - 0.02, hw + T + SHAPE.mark.t / 2)
    mark(grp, id, R + F - SHAPE.mark.h / 2 - 0.02, -hw - T - SHAPE.mark.t / 2)
    return grp
  }
  const crankPulley = pulley('crank-sprocket', CRANK_PULLEY_R, DIMS.crank.noseR)
  crankPulley.position.z = BELT.z
  root.add(def('crank-sprocket', crankPulley))

  // ---------- valves ----------
  const valveRig = (id: 'intake-valve' | 'exhaust-valve', sign: 1 | -1): ValveRig => {
    const group = new THREE.Group()
    group.position.set(sign * VALVE.x, ROOF_Y, 0)
    const stem = mesh(id, g(latheY(fillet(SHAPE.valve, 0.02))))
    const retainer = mesh(
      id,
      g(
        latheY(
          fillet(
            [
              [VALVE.stemR, 0],
              [VALVE.retainerR, 0],
              [VALVE.retainerR, VALVE.retainerT],
              [VALVE.stemR, VALVE.retainerT],
            ],
            0.02,
          ),
        ),
      ),
      'dark',
    )
    retainer.position.y = VALVE.retainerY - ROOF_Y
    // a coil spring: a tube along a helix, as tall as the spring is free
    const free = VALVE.retainerY - VALVE.guideTop
    const pts: THREE.Vector3[] = []
    const n = VALVE.springCoils * FINISH.segSmall
    for (let i = 0; i <= n; i++) {
      const u = i / n
      const a = u * VALVE.springCoils * Math.PI * 2
      pts.push(
        new THREE.Vector3(Math.cos(a) * VALVE.springR, u * free, Math.sin(a) * VALVE.springR),
      )
    }
    const spring = mesh(
      id,
      g(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n * 2, VALVE.springWire, 6, false)),
      'steel',
    )
    spring.position.y = VALVE.guideTop - ROOF_Y
    const bucket = mesh(
      id,
      g(
        latheY(
          fillet(
            [
              [0, VALVE.bucketH],
              [VALVE.bucketR, VALVE.bucketH],
              [VALVE.bucketR, 0],
              [VALVE.bucketR - 0.04, 0],
              [VALVE.bucketR - 0.04, VALVE.bucketH - 0.05],
              [0, VALVE.bucketH - 0.05],
            ],
            0.015,
          ),
        ),
      ),
      'steel',
    )
    bucket.position.y = VALVE.stemLen
    retainer.userData.rest = retainer.position.y
    bucket.userData.rest = bucket.position.y
    group.add(stem, retainer, spring, bucket)
    root.add(def(id, group))
    return { group, stem, retainer, bucket, spring, free }
  }
  const intake = valveRig('intake-valve', -1)
  const exhaust = valveRig('exhaust-valve', 1)

  // ---------- camshafts ----------
  const camGeo = g(
    bevelExtrude(shapeOf(camOutline(CAM.base, CAM.noseDist, CAM.noseR, 90)), CAM.width, 0.04),
  )
  const camshaft = (
    id: 'intake-camshaft' | 'exhaust-camshaft',
    sign: 1 | -1,
    v: 'intake' | 'exhaust',
  ) => {
    const s = DIMS.camshaft
    const grp = new THREE.Group()
    grp.position.set(sign * VALVE.x, CAM_Y, 0)
    grp.add(mesh(id, g(cylZ(s.shaftR, s.z0, s.z1))))
    grp.add(mesh(id, camGeo, 'dark'))
    const jg = g(cylZ(s.journalR, -0.12, 0.12))
    for (const z of [-s.journalZ, s.journalZ]) {
      const j = mesh(id, jg, 'steel')
      j.position.z = z
      grp.add(j)
    }
    const p = pulley(id, CAM_PULLEY_R, s.shaftR)
    p.position.z = BELT.z
    // the mark points straight up when the crank is at 0°; the lobe points down at full lift
    const centre = valveCentre(v) / 2
    p.rotation.z = rad(180 + centre)
    grp.add(p)
    root.add(def(id, grp))
    return grp
  }
  const intakeCam = camshaft('intake-camshaft', -1, 'intake')
  const exhaustCam = camshaft('exhaust-camshaft', 1, 'exhaust')

  // ---------- timing belt ----------
  const hull = circleHull(
    [
      { x: 0, y: 0, r: CRANK_PULLEY_R },
      { x: -VALVE.x, y: CAM_Y, r: CAM_PULLEY_R },
      { x: VALVE.x, y: CAM_Y, r: CAM_PULLEY_R },
    ],
    FINISH.beltPerCircle,
  )
  const loop = makeLoop(hull)
  const beltGroup = new THREE.Group()
  {
    const outer = offsetConvex(hull, BELT.thick)
    const band = shapeOf(outer)
    band.holes.push(new THREE.Path(hull.map(([x, y]) => new THREE.Vector2(x, y))))
    const bandGeo = g(bevelExtrude(band, BELT.width, 0.015))
    const bm = mesh('timing-belt', bandGeo)
    bm.position.z = BELT.z
    beltGroup.add(bm)
  }
  const count = Math.round(loop.length / BELT.pitch)
  const toothGeo = g(new THREE.BoxGeometry(BELT.toothW, BELT.toothH, BELT.width * 0.94))
  const toothMat = looks.material('rubber', partMeta('timing-belt').group)
  const teeth = new THREE.InstancedMesh(toothGeo, toothMat, count)
  looks.adopt(teeth)
  teeth.frustumCulled = false
  beltGroup.add(teeth)
  root.add(def('timing-belt', beltGroup))

  // ---------- spark plug ----------
  const spark = looks.mesh(
    g(new THREE.SphereGeometry(SHAPE.sparkR, FINISH.segSmall / 2, FINISH.segSmall / 2)),
    'chrome',
    partMeta('spark-plug').group,
  )
  {
    const p = DIMS.plug
    const plug = new THREE.Group()
    plug.position.x = p.x
    const thread = mesh('spark-plug', g(cylY(p.threadR, ROOF_Y - 0.02, DIMS.head.y1)), 'steel')
    const hex = mesh(
      'spark-plug',
      g(
        new THREE.CylinderGeometry(p.hexR, p.hexR, p.hexH, 6).translate(
          0,
          DIMS.head.y1 + p.hexH / 2,
          0,
        ),
      ),
      'steel',
    )
    const ceramic = mesh(
      'spark-plug',
      g(
        latheY(
          fillet(
            SHAPE.ceramic.map(([r, y]) => [r, y + DIMS.head.y1 + p.hexH] as Pt),
            0.02,
          ),
        ),
      ),
      'paint',
      0xf1eee5,
    )
    const terminal = mesh(
      'spark-plug',
      g(cylY(p.terminalR, p.ceramicTop - 0.02, p.terminalTop)),
      'chrome',
    )
    const electrode = mesh(
      'spark-plug',
      g(cylY(0.04, ROOF_Y - p.electrode, ROOF_Y + 0.2)),
      'chrome',
    )
    spark.position.set(0, ROOF_Y - p.electrode - 0.03, 0)
    const sm = spark.material as THREE.MeshPhysicalMaterial
    sm.emissive.setHex(SPARK_COLOR)
    sm.emissiveIntensity = 4
    spark.visible = false
    plug.add(thread, hex, ceramic, terminal, electrode, spark)
    root.add(def('spark-plug', plug))
  }

  // ---------- intake: manifold, throttle body, filter, injector ----------
  {
    const i = DIMS.intake
    const man = new THREE.Group()
    man.add(mesh('intake-manifold', g(bentPipe(i.points.map(xyz), i.r, i.bend, FINISH.segTube))))
    const last = i.points[i.points.length - 1]
    const flange = mesh(
      'intake-manifold',
      g(
        latheX(
          fillet(
            [
              [i.r, 0],
              [i.flangeR, 0],
              [i.flangeR, i.flangeT],
              [i.r, i.flangeT],
            ],
            0.02,
          ),
          FINISH.segRound,
        ),
      ),
    )
    flange.position.set(last[0] - i.flangeT, last[1], 0)
    man.add(flange)
    root.add(def('intake-manifold', man))
  }
  const plate = new THREE.Group()
  {
    const t = DIMS.throttle
    const cy = DIMS.intake.points[DIMS.intake.points.length - 1][1]
    const len = t.x1 - t.x0
    const body = new THREE.Group()
    body.position.set(t.x0 + len / 2, cy, 0)
    const wall = latheX(
      fillet(
        [
          [t.ri, 0],
          [t.flangeR, 0],
          [t.flangeR, t.flangeT],
          [t.ro, t.flangeT],
          [t.ro, len - t.flangeT],
          [t.flangeR, len - t.flangeT],
          [t.flangeR, len],
          [t.ri, len],
          [t.ri, 0],
        ],
        0.03,
      ),
      FINISH.segRound,
    )
    const wm = mesh('throttle-body', g(wall))
    wm.position.x = -len / 2
    // butterfly plate on a cross shaft; the pose turns it with the throttle
    plate.add(
      mesh(
        'throttle-body',
        g(new THREE.CylinderGeometry(t.plateR, t.plateR, t.plateT, FINISH.segRound)),
        'steel',
      ),
    )
    body.add(
      wm,
      plate,
      mesh('throttle-body', g(cylZ(t.shaftR, -t.ro - 0.15, t.ro + 0.15)), 'chrome'),
    )
    root.add(def('throttle-body', body))
  }
  {
    const f = DIMS.filter
    const box = new THREE.Group()
    const w = f.x1 - f.x0
    const shellMesh = mesh('air-filter', g(roundedBox(w, f.h, f.d, f.round)), 'paint', 0x2f4466)
    shellMesh.position.set((f.x0 + f.x1) / 2, f.y, 0)
    const element = mesh(
      'air-filter',
      g(roundedBox(w - f.inset * 2, f.h - f.inset * 2, f.d - f.inset * 2, f.round / 2)),
      'friction',
    )
    element.position.copy(shellMesh.position)
    box.add(shellMesh, element)
    root.add(def('air-filter', box))
  }
  {
    const j = DIMS.injector
    const y0 = DIMS.intake.points[1][1]
    const inj = mesh(
      'fuel-injector',
      g(
        latheY(
          fillet(
            [
              [0, y0 + 0.05],
              [0.08, y0 + 0.05],
              [0.1, y0 + 0.3],
              [j.bodyR, y0 + 0.45],
              [j.bodyR, y0 + j.len - 0.1],
              [j.bodyR * 0.7, y0 + j.len],
              [0, y0 + j.len],
            ],
            0.03,
          ),
        ),
      ),
    )
    inj.position.x = j.x
    root.add(def('fuel-injector', inj))
  }

  // ---------- exhaust ----------
  {
    const e = DIMS.exhaust
    const grp = new THREE.Group()
    grp.add(mesh('exhaust-pipe', g(bentPipe(e.points.map(xyz), e.r, e.bend, FINISH.segTube))))
    const m = e.muffler
    const len = m.x1 - m.x0
    const cap = SHAPE.muffler.cap
    const body = mesh(
      'exhaust-pipe',
      g(
        latheX(
          fillet(
            [
              [0, 0],
              [m.r * 0.7, 0],
              [m.r, cap],
              [m.r, len - cap],
              [m.r * 0.7, len],
              [0, len],
            ],
            0.1,
          ),
          FINISH.segRound,
        ),
      ),
      'dark',
    )
    // latheX runs along the axis from x = 0, so it starts at x0
    body.position.set(m.x0, m.y, 0)
    grp.add(body)
    const tail = mesh(
      'exhaust-pipe',
      g(cylX(SHAPE.muffler.tailR, SHAPE.muffler.tailLen, FINISH.segSmall)),
      'chrome',
    )
    tail.position.set(m.x1 + SHAPE.muffler.tailLen / 2 - 0.05, m.y, 0)
    grp.add(tail)
    root.add(def('exhaust-pipe', grp))
  }

  void cylX
  return {
    root,
    parts,
    geometries,
    crank,
    rod,
    piston,
    rings,
    gas,
    gasMaterial: gas.material as THREE.MeshPhysicalMaterial,
    intake,
    exhaust,
    intakeCam,
    exhaustCam,
    flywheel,
    crankPulley,
    belt: { teeth, count, length: loop.length, at: loop.at },
    plate,
    spark,
  }
}
