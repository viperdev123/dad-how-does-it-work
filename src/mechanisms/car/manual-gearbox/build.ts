// Builds the gearbox scene graph. All numbers come from spec.ts.
import * as THREE from 'three'
import { cylX, gearGeometry, latheX, ringX } from '@/kit'
import { createBearing } from '@/kit/bearing'
import { LIGHTEN_MIN_TEETH } from '@/kit/gears/involute'
import type { LookSystem } from '@/stage/looks'
import type { MaterialRole } from '@/stage/looks'
import type { PartDef } from '../../types'
import { blockerPartId, gearPartId, partMeta, syncPartId } from './parts'
import {
  A,
  DIMS,
  DRIVE_PAIR,
  GEARS,
  GEAR_IDS,
  IDLER,
  M,
  SYNCS,
  SYNC_IDS,
  Z_CSIN,
  Z_IDLER,
  Z_IN,
  type GearId,
  type SyncId,
} from './spec'

const TAU = Math.PI * 2
const { segments } = DIMS

export interface GearboxScene {
  root: THREE.Group
  parts: PartDef[]
  /** rotating groups, set by the pose function */
  engine: THREE.Group
  input: THREE.Group
  cs: THREE.Group
  main: THREE.Group
  freeGears: Record<GearId, THREE.Group>
  idlerSpin: THREE.Group
  sleeves: Record<SyncId, THREE.Mesh>
  forks: Record<SyncId, THREE.Group>
  releaseBearing: THREE.Object3D
  pressurePlate: THREE.Object3D
  disc: THREE.Object3D
  fingers: THREE.InstancedMesh
  fingersGroup: THREE.Group
  caseObjects: THREE.Object3D[]
  geometries: THREE.BufferGeometry[]
}

function roundedRect(w: number, h: number, r: number, y0: number) {
  const s = new THREE.Shape()
  const x0 = -w / 2
  s.moveTo(x0 + r, y0)
  s.lineTo(x0 + w - r, y0)
  s.absarc(x0 + w - r, y0 + r, r, -Math.PI / 2, 0)
  s.lineTo(x0 + w, y0 + h - r)
  s.absarc(x0 + w - r, y0 + h - r, r, 0, Math.PI / 2)
  s.lineTo(x0 + r, y0 + h)
  s.absarc(x0 + r, y0 + h - r, r, Math.PI / 2, Math.PI)
  s.lineTo(x0, y0 + r)
  s.absarc(x0 + r, y0 + r, r, Math.PI, 1.5 * Math.PI)
  return s
}

export function buildGearbox(looks: LookSystem): GearboxScene {
  const geometries: THREE.BufferGeometry[] = []
  const g = <G extends THREE.BufferGeometry>(geo: G): G => (geometries.push(geo), geo)
  const parts: PartDef[] = []

  /** One mesh with its own material; role/group default to the part table. */
  const mesh = (id: string, geo: THREE.BufferGeometry, role?: MaterialRole, group?: string) => {
    const meta = partMeta(id)
    return looks.mesh(geo, role ?? meta.material, group ?? meta.group)
  }
  /** Register the object that represents a part. */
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
  const gearGeo = (o: Parameters<typeof gearGeometry>[0]) => g(gearGeometry(o))
  const holesFor = (teeth: number) => (teeth > LIGHTEN_MIN_TEETH ? DIMS.countershaft.holes : 0)

  const root = new THREE.Group()
  const engine = new THREE.Group()
  const input = new THREE.Group()
  const cs = new THREE.Group()
  const main = new THREE.Group()
  cs.position.y = -A
  root.add(engine, input, cs, main)

  // ---------- engine side ----------
  const {
    crank,
    flywheel,
    ringGear,
    flyBolts,
    pressurePlate,
    cover,
    fingers,
    releaseBearing,
    disc,
  } = DIMS
  const crankMesh = mesh('crank-end', g(cylX(crank.r, crank.len, segments.shaft)))
  crankMesh.position.x = crank.x
  engine.add(def('crank-end', crankMesh))

  const fly = new THREE.Group()
  const flyDisc = mesh('flywheel', g(cylX(flywheel.r, flywheel.w, segments.gearBig)))
  flyDisc.position.x = flywheel.x
  const ring = mesh(
    'flywheel',
    gearGeo({
      teeth: ringGear.teeth,
      module: ringGear.module,
      width: ringGear.w,
      bore: ringGear.bore,
    }),
    'dark',
  )
  ring.position.x = ringGear.x
  fly.add(flyDisc, ring)
  const boltGeo = g(cylX(flyBolts.r, flyBolts.len, segments.small))
  for (let i = 0; i < flyBolts.count; i++) {
    const b = mesh('flywheel', boltGeo, 'dark')
    const a = (i * TAU) / flyBolts.count
    b.position.set(flyBolts.x, flyBolts.ringR * Math.cos(a), flyBolts.ringR * Math.sin(a))
    fly.add(b)
  }
  engine.add(def('flywheel', fly))

  const pplate = mesh(
    'pressure-plate',
    g(ringX(pressurePlate.ri, pressurePlate.ro, pressurePlate.w)),
  )
  engine.add(def('pressure-plate', pplate))

  const coverPart = new THREE.Group()
  coverPart.add(
    mesh('clutch-cover', g(latheX(cover.profile.map((p) => [...p] as [number, number])))),
  )
  const fingersGroup = new THREE.Group()
  const fingerMesh = new THREE.InstancedMesh(
    g(new THREE.BoxGeometry(...fingers.size)),
    looks.material('steel', 'clutch'),
    fingers.count,
  )
  looks.adopt(fingerMesh)
  fingersGroup.add(fingerMesh)
  coverPart.add(fingersGroup)
  engine.add(def('clutch-cover', coverPart))

  const relBrg = mesh(
    'release-bearing',
    g(ringX(releaseBearing.ri, releaseBearing.ro, releaseBearing.w)),
  )
  root.add(def('release-bearing', relBrg))

  // ---------- input shaft side ----------
  const discGroup = new THREE.Group()
  discGroup.add(
    mesh(
      'clutch-disc',
      g(ringX(disc.friction.ri, disc.friction.ro, disc.friction.w, segments.gearBig)),
      'friction',
      'friction',
    ),
    mesh('clutch-disc', g(ringX(disc.plate.ri, disc.plate.ro, disc.plate.w)), 'steel'),
    mesh(
      'clutch-disc',
      g(cylX(disc.hub.r, disc.hub.len, 24).translate(disc.hub.dx, 0, 0)),
      'steel',
    ),
  )
  const springGeo = g(
    new THREE.CylinderGeometry(disc.springs.r, disc.springs.r, disc.springs.len, segments.small),
  )
  for (let i = 0; i < disc.springs.count; i++) {
    const s = mesh('clutch-disc', springGeo, 'steel')
    const a = (i * TAU) / disc.springs.count
    s.position.set(
      disc.springs.x,
      disc.springs.ringR * Math.cos(a),
      disc.springs.ringR * Math.sin(a),
    )
    s.rotation.x = a + Math.PI / 2
    discGroup.add(s)
  }
  input.add(def('clutch-disc', discGroup))

  const { inputShaft, dog, cone } = DIMS
  input.add(
    def(
      'input-shaft',
      mesh('input-shaft', g(cylX(inputShaft.r, inputShaft.len).translate(inputShaft.cx, 0, 0))),
    ),
  )
  const inGear = mesh(
    'input-gear',
    gearGeo({ teeth: Z_IN, module: M, width: DRIVE_PAIR.w, bore: inputShaft.r, hand: 1 }),
  )
  inGear.position.x = DRIVE_PAIR.x
  input.add(def('input-gear', inGear))
  const dogGeo = gearGeo({
    teeth: dog.teeth,
    module: dog.ra / ((dog.teeth + 2) / 2),
    width: dog.w,
    bore: dog.bore,
  })
  const dogIn = mesh('dog-in', dogGeo)
  dogIn.position.x = dog.inX
  input.add(def('dog-in', dogIn))

  const bearingGroups: Record<string, THREE.Group> = {}
  for (const b of DIMS.bearings) {
    const { group, outer, inner, balls } = createBearing(b.ri, {
      ring: looks.material('dark', b.shaft),
      ball: looks.material('steel', b.shaft),
    })
    for (const m of [outer, inner, balls]) {
      geometries.push(m.geometry)
      looks.adopt(m)
    }
    group.position.x = b.x
    bearingGroups[b.id] = group
    ;(b.shaft === 'input' ? input : b.shaft === 'main' ? main : cs).add(def(b.id, group))
  }

  // ---------- countershaft ----------
  const csd = DIMS.countershaft
  cs.add(def('countershaft', mesh('countershaft', g(cylX(csd.r, csd.len).translate(csd.cx, 0, 0)))))
  const csIn = mesh(
    'cs-gear-in',
    gearGeo({
      teeth: Z_CSIN,
      module: M,
      width: DRIVE_PAIR.w,
      bore: csd.r,
      hand: -1,
      holes: holesFor(Z_CSIN),
    }),
  )
  csIn.position.x = DRIVE_PAIR.x
  cs.add(def('cs-gear-in', csIn))
  for (const id of GEAR_IDS) {
    const s = GEARS[id]
    const m = mesh(
      gearPartId('cs-gear', id),
      gearGeo({
        teeth: s.zc,
        module: M,
        width: s.w,
        bore: csd.r,
        hand: s.spur ? 0 : -1,
        holes: holesFor(s.zc),
      }),
    )
    m.position.x = s.x
    cs.add(def(gearPartId('cs-gear', id), m))
  }

  // ---------- main (output) shaft ----------
  const md = DIMS.mainShaft
  main.add(def('output-shaft', mesh('output-shaft', g(cylX(md.r, md.len).translate(md.cx, 0, 0)))))
  const fl = DIMS.flange
  const flangePart = new THREE.Group()
  const flangeDisc = mesh('output-flange', g(cylX(fl.r, fl.w, 48)))
  flangeDisc.position.x = fl.x
  flangePart.add(flangeDisc)
  const fBolt = g(cylX(fl.boltR, fl.boltLen, 12))
  for (let i = 0; i < fl.bolts; i++) {
    const b = mesh('output-flange', fBolt, 'dark')
    const a = (i * TAU) / fl.bolts + fl.boltPhase
    b.position.set(fl.boltX, fl.boltRing * Math.cos(a), fl.boltRing * Math.sin(a))
    flangePart.add(b)
  }
  main.add(def('output-flange', flangePart))

  // free-running gears on the main shaft, each with its dog ring and friction cone
  const freeGears = {} as Record<GearId, THREE.Group>
  for (const id of GEAR_IDS) {
    const s = GEARS[id]
    const grp = new THREE.Group()
    grp.position.x = s.x
    root.add(grp)
    const gm = mesh(
      gearPartId('gear', id),
      gearGeo({
        teeth: s.zm,
        module: M,
        width: s.w,
        bore: md.r,
        hand: s.spur ? 0 : 1,
        holes: holesFor(s.zm),
      }),
    )
    grp.add(def(gearPartId('gear', id), gm))
    const side = SYNCS[s.sync].x > s.x ? 1 : -1 // the dog ring faces its synchro
    const dogPart = new THREE.Group()
    const d = mesh(gearPartId('dog', id), dogGeo)
    d.position.x = side * (s.w / 2 + dog.gearOffset)
    const e = side * (s.w / 2)
    const coneM = mesh(
      gearPartId('dog', id),
      g(
        latheX(
          [
            [cone.r0, e],
            [cone.r1, e],
            [cone.r2, e + side * cone.len],
            [cone.r0, e + side * cone.len],
          ],
          segments.cone,
        ),
      ),
    )
    dogPart.add(d, coneM)
    grp.add(def(gearPartId('dog', id), dogPart))
    freeGears[id] = grp
  }

  // ---------- synchros and forks ----------
  const sleeves = {} as Record<SyncId, THREE.Mesh>
  const forks = {} as Record<SyncId, THREE.Group>
  const { hub, blocker, sleeve, fork } = DIMS
  for (const k of SYNC_IDS) {
    const s = SYNCS[k]
    const hubM = mesh(
      syncPartId('hub', k),
      g(latheX(hub.profile.map((p) => [...p] as [number, number]))),
    )
    hubM.position.x = s.x
    main.add(def(syncPartId('hub', k), hubM))
    for (const [side, sd] of [
      ['a', -1],
      ['b', 1],
    ] as const) {
      const id = blockerPartId(k, side)
      const b = mesh(id, g(latheX(blocker.profile.map((p) => [...p] as [number, number]))))
      b.position.x = s.x + sd * (s.w / 2 + blocker.gap)
      main.add(def(id, b))
    }
    const h = s.w / 2
    const { ri, ro, rtop, grooveR, grooveHalf: gg, chamfer } = sleeve
    const sl = mesh(
      syncPartId('sleeve', k),
      g(
        latheX([
          [ri, -h],
          [ro, -h],
          [rtop, -h + chamfer],
          [rtop, -gg],
          [grooveR, -gg],
          [grooveR, gg],
          [rtop, gg],
          [rtop, h - chamfer],
          [ro, h],
          [ri, h],
          [ri, -h],
        ]),
      ),
    )
    sl.position.x = s.x
    main.add(def(syncPartId('sleeve', k), sl))
    sleeves[k] = sl

    const fk = new THREE.Group()
    fk.position.x = s.x
    const rz = fork.railZ[k]
    fk.add(
      mesh(
        syncPartId('fork', k),
        g(new THREE.TorusGeometry(fork.ringR, fork.tube, 10, 40, Math.PI).rotateY(Math.PI / 2)),
      ),
      mesh(syncPartId('fork', k), g(new THREE.BoxGeometry(...fork.arm).translate(0, fork.armY, 0))),
      mesh(
        syncPartId('fork', k),
        g(
          new THREE.BoxGeometry(
            fork.bridge[0],
            fork.bridge[1],
            Math.abs(rz) + fork.bridgeExtra,
          ).translate(0, fork.bridgeY, rz / 2),
        ),
      ),
      mesh(
        syncPartId('fork', k),
        g(cylX(fork.rail.r, fork.rail.len, 16).translate(fork.rail.cx - s.x, fork.rail.y, rz)),
        'shaft',
      ),
    )
    root.add(def(syncPartId('fork', k), fk))
    forks[k] = fk
  }

  // ---------- reverse idler ----------
  const id = DIMS.idler
  const idlerPart = new THREE.Group()
  const idlerSpin = new THREE.Group()
  idlerSpin.position.set(GEARS.R.x, IDLER.y, IDLER.z)
  idlerSpin.add(mesh('idler', gearGeo({ teeth: Z_IDLER, module: M, width: id.w, bore: id.bore })))
  idlerPart.add(
    idlerSpin,
    mesh(
      'idler',
      g(cylX(id.stubR, id.stubLen).translate(GEARS.R.x + id.stubDx, IDLER.y, IDLER.z)),
      'dark',
    ),
  )
  root.add(def('idler', idlerPart))

  // ---------- case and bell housing ----------
  const cd = DIMS.case
  const caseGroup = new THREE.Group()
  const outer = roundedRect(cd.outer.w, cd.outer.h, cd.outer.r, cd.outer.y0)
  outer.holes.push(
    new THREE.Path(
      roundedRect(cd.inner.w, cd.inner.h, cd.inner.r, cd.inner.y0).getPoints(64).reverse(),
    ),
  )
  caseGroup.add(
    mesh(
      'case',
      g(
        new THREE.ExtrudeGeometry(outer, {
          depth: cd.length,
          bevelEnabled: false,
          curveSegments: 20,
        })
          .rotateY(Math.PI / 2)
          .translate(cd.xFrom, 0, 0),
      ),
    ),
  )
  for (const x of [cd.cover.xFront, cd.cover.xBack]) {
    const s = roundedRect(cd.outer.w, cd.outer.h, cd.outer.r, cd.outer.y0)
    for (const [y, r] of [
      [0, cd.covers.mainHole],
      [-A, cd.covers.csHole],
    ] as const) {
      const h = new THREE.Path()
      h.absarc(0, y, r, 0, TAU, true)
      s.holes.push(h)
    }
    caseGroup.add(
      mesh(
        'case',
        g(
          new THREE.ExtrudeGeometry(s, {
            depth: cd.cover.w,
            bevelEnabled: false,
            curveSegments: 20,
          })
            .rotateY(Math.PI / 2)
            .translate(x - cd.cover.w / 2, 0, 0),
        ),
      ),
    )
  }
  root.add(def('case', caseGroup))
  const bell = mesh('bell-housing', g(latheX(cd.bell.map((p) => [...p] as [number, number]))))
  root.add(def('bell-housing', bell))

  return {
    root,
    parts,
    engine,
    input,
    cs,
    main,
    freeGears,
    idlerSpin,
    sleeves,
    forks,
    releaseBearing: relBrg,
    pressurePlate: pplate,
    disc: discGroup,
    fingers: fingerMesh,
    fingersGroup,
    caseObjects: [caseGroup, bell],
    geometries,
  }
}
