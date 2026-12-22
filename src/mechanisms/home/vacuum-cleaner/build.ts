// Builds the vacuum cleaner scene graph. All numbers come from spec.ts.
import * as THREE from 'three'
import {
  bentPipe,
  bevelExtrude,
  cylX,
  roundedBox,
  roundedBoxBetween,
  roundedRectShape,
  splineHose,
} from '@/kit'
import type { LookSystem, MaterialRole } from '@/stage/looks'
import { dustSizeAt } from './model'
import type { PartDef } from '../../types'
import { PART_TINT, partMeta } from './parts'
import {
  BIN,
  CHASSIS,
  CYCLONE,
  EXHAUST,
  FAN,
  FILTERS,
  FLOOR,
  HANDLE,
  HOSE,
  HOUSING,
  INLET,
  NOZZLE,
  PARTICLES,
  SWITCH,
  WAND,
  WHEELS,
} from './spec'

const TAU = Math.PI * 2
const PHI = 0.6180339887
const PLASTIC = 0.7548776662

export interface DustData {
  /** particle size, µm */
  sizeUm: number[]
  /** where in the cycle it starts */
  seed: number[]
  /** drawn radius, scene units (the dust is drawn much bigger than it is) */
  radius: number[]
}

export interface VacScene {
  root: THREE.Group
  parts: PartDef[]
  geometries: THREE.BufferGeometry[]
  /** materials that are not made by the look system (streaks, dust) */
  extraMaterials: THREE.Material[]
  /** spins about the vertical axis of the fan: impeller and shaft */
  spin: THREE.Group
  /** spins about the z axis: the brush roll */
  brush: THREE.Group
  /** the heap of dust in the bin, scaled in y */
  heap: THREE.Mesh
  blockage: THREE.Mesh
  carpetPile: THREE.InstancedMesh
  floorMaterial: THREE.MeshPhysicalMaterial
  /** pleated filters, for the dirt colour */
  preMaterials: THREE.MeshPhysicalMaterial[]
  coilMaterial: THREE.MeshPhysicalMaterial
  streaks: { mesh: THREE.InstancedMesh; seed: number[]; sz: number[]; sn: number[] }
  dust: { mesh: THREE.InstancedMesh; data: DustData; sz: number[]; sn: number[] }
}

/** a small deterministic random generator, so that every scene is built the same */
export function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const frac = (v: number) => v - Math.floor(v)

/** Lathe about Y of a closed [r, y] outline */
const lathe = (pts: [number, number][], seg = 56) =>
  new THREE.LatheGeometry(
    pts.map(([r, y]) => new THREE.Vector2(r, y)),
    seg,
  )

/** Cylinder along Z */
const cylZ = (r: number, len: number, seg = 24) =>
  new THREE.CylinderGeometry(r, r, len, seg).rotateX(Math.PI / 2)

/** A vane of the centrifugal impeller: swept back, standing on y = 0, height h */
function vaneGeometry(): THREE.BufferGeometry {
  const { r, vaneR0, vaneSweep, vaneT, vaneH } = FAN
  const n = 10
  const left: THREE.Vector2[] = []
  const right: THREE.Vector2[] = []
  const centre = (t: number) => {
    const rad = vaneR0 + (r - 0.04 - vaneR0) * t
    const th = -vaneSweep * t
    return new THREE.Vector2(rad * Math.cos(th), rad * Math.sin(th))
  }
  for (let i = 0; i <= n; i++) {
    const t = i / n
    const a = centre(Math.max(0, t - 0.01))
    const b = centre(Math.min(1, t + 0.01))
    const tan = b.clone().sub(a).normalize()
    const nor = new THREE.Vector2(-tan.y, tan.x).multiplyScalar(vaneT / 2)
    const c = centre(t)
    left.push(c.clone().add(nor))
    right.push(c.clone().sub(nor))
  }
  const shape = new THREE.Shape([...left, ...right.reverse()])
  const geo = new THREE.ExtrudeGeometry(shape, { depth: vaneH, bevelEnabled: false })
  geo.rotateX(-Math.PI / 2)
  return geo
}

export function buildVacuum(looks: LookSystem): VacScene {
  const geometries: THREE.BufferGeometry[] = []
  const g = <G extends THREE.BufferGeometry>(geo: G): G => (geometries.push(geo), geo)
  const parts: PartDef[] = []
  const extraMaterials: THREE.Material[] = []

  const tintOf = (id: string) => PART_TINT[id]
  const mesh = (id: string, geo: THREE.BufferGeometry, role?: MaterialRole) => {
    const meta = partMeta(id)
    return looks.mesh(geo, role ?? meta.material, meta.group, tintOf(id))
  }
  /** the material of a part, for parts that are made of several meshes */
  const shared = (id: string, role?: MaterialRole) => {
    const meta = partMeta(id)
    return looks.material(role ?? meta.material, meta.group, tintOf(id))
  }
  const withMat = (geo: THREE.BufferGeometry, mat: THREE.Material) => {
    const m = new THREE.Mesh(geo, mat)
    looks.adopt(m)
    return m
  }
  const instanced = (
    id: string,
    geo: THREE.BufferGeometry,
    count: number,
    role?: MaterialRole,
    tint?: number,
  ) => {
    const meta = partMeta(id)
    const mat = looks.material(role ?? meta.material, meta.group, tint ?? tintOf(id))
    const im = new THREE.InstancedMesh(geo, mat, count)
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
  const put = (im: THREE.InstancedMesh, i: number) => {
    d.updateMatrix()
    im.setMatrixAt(i, d.matrix)
  }

  const root = new THREE.Group()
  const col = HOUSING.column

  // ---------- the floor ----------
  const floorMat = shared('floor')
  const floorGroup = new THREE.Group()
  const slab = withMat(
    g(roundedBoxBetween([...FLOOR.x], [-FLOOR.thick, 0], [...FLOOR.z], 0.03)),
    floorMat,
  )
  const pile = new THREE.InstancedMesh(
    g(
      new THREE.CylinderGeometry(FLOOR.pile.r, FLOOR.pile.r, FLOOR.pile.h, 5).translate(
        0,
        FLOOR.pile.h / 2,
        0,
      ),
    ),
    floorMat,
    FLOOR.pile.count,
  )
  const rnd = rng(7)
  d.rotation.set(0, 0, 0)
  d.scale.set(1, 1, 1)
  for (let i = 0; i < FLOOR.pile.count; i++) {
    const [x0, x1] = FLOOR.pile.x
    const [z0, z1] = FLOOR.pile.z
    d.position.set(x0 + rnd() * (x1 - x0), 0, z0 + rnd() * (z1 - z0))
    d.scale.set(1, 0.7 + rnd() * 0.5, 1)
    put(pile, i)
  }
  looks.adopt(pile)
  floorGroup.add(slab, pile)
  root.add(def('floor', floorGroup))

  // ---------- the nozzle ----------
  const nz = NOZZLE
  const nozzleShape = roundedRectShape(nz.x[0], nz.x[1], nz.y[0], nz.y[1], [...nz.corner])
  root.add(
    def('floor-nozzle', mesh('floor-nozzle', g(bevelExtrude(nozzleShape, nz.width, nz.bevel)))),
  )

  const brush = new THREE.Group()
  brush.position.set(nz.roll.x, nz.roll.y, 0)
  brush.add(mesh('brush-roll', g(cylZ(nz.roll.coreR, nz.roll.len))))
  const tufts = nz.roll.rows * nz.roll.cols
  const bristles = instanced('brush-roll', g(new THREE.BoxGeometry(...nz.bristle)), tufts, 'case')
  const mid = nz.roll.coreR + nz.roll.bristleLen / 2 - 0.02
  for (let c = 0; c < nz.roll.cols; c++)
    for (let r = 0; r < nz.roll.rows; r++) {
      const a = ((r + (c % 2) * 0.5) / nz.roll.rows) * TAU
      d.position.set(
        mid * Math.cos(a),
        mid * Math.sin(a),
        (c / (nz.roll.cols - 1) - 0.5) * (nz.roll.len - 0.1),
      )
      d.rotation.set(0, 0, a - Math.PI / 2)
      d.scale.set(1, 1, 1)
      put(bristles, c * nz.roll.rows + r)
    }
  brush.add(bristles)
  root.add(def('brush-roll', brush))

  // ---------- wand, handle, hose ----------
  const wandMat = shared('wand')
  const wand = new THREE.Group()
  wand.add(withMat(g(splineHose(WAND.pts, WAND.r, 16)), wandMat))
  const w0 = new THREE.Vector3(...WAND.pts[0])
  const wDir = new THREE.Vector3(...WAND.pts[1]).sub(w0).normalize()
  const collar = withMat(
    g(new THREE.CylinderGeometry(NOZZLE.collar.r, NOZZLE.collar.r * 1.15, NOZZLE.collar.h, 28)),
    wandMat,
  )
  collar.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), wDir)
  collar.position.copy(w0).addScaledVector(wDir, NOZZLE.collar.h / 2 - 0.05)
  wand.add(collar)
  root.add(def('wand', wand))

  root.add(def('handle', mesh('handle', g(bentPipe(HANDLE.pts, HANDLE.r, HANDLE.bend, 14)))))
  root.add(def('hose', mesh('hose', g(splineHose(HOSE.pts, HOSE.r, 16)))))

  const blockage = mesh('blockage', g(new THREE.SphereGeometry(1, 18, 12)))
  blockage.scale.set(...HOSE.blockSize)
  blockage.position.set(...HOSE.pts[HOSE.blockAt])
  root.add(def('blockage', blockage))

  // ---------- the cyclone ----------
  root.add(
    def(
      'tangential-inlet',
      mesh('tangential-inlet', g(bentPipe(INLET.pts, INLET.r, INLET.bend, 14))),
    ),
  )

  const bin = BIN
  const binProfile: [number, number][] = [
    [0, bin.floorY],
    [bin.outerR - 0.03, bin.floorY],
    [bin.outerR, bin.floorY + 0.04],
    [bin.outerR, bin.topY],
    [bin.outerR - bin.wall, bin.topY],
    [bin.outerR - bin.wall, bin.floorY + 0.07],
    [0, bin.floorY + 0.07],
  ]
  const binGroup = new THREE.Group()
  binGroup.position.x = bin.cx
  binGroup.add(mesh('dust-bin', g(lathe(binProfile, 64))))
  root.add(def('dust-bin', binGroup))

  const cone = new THREE.Group()
  cone.position.x = bin.cx
  cone.add(
    mesh(
      'cyclone-cone',
      g(
        lathe([
          [bin.chamberR, bin.coneTopY],
          [bin.coneTipR, bin.coneTipY],
          [bin.coneTipR - bin.coneWall, bin.coneTipY],
          [bin.chamberR - bin.coneWall, bin.coneTopY],
        ]),
      ),
    ),
  )
  root.add(def('cyclone-cone', cone))

  const fin = CYCLONE.finder
  const finder = new THREE.Group()
  finder.position.x = bin.cx
  finder.add(
    mesh(
      'vortex-finder',
      g(
        lathe(
          [
            [fin.r, fin.y0],
            [fin.r, fin.y1],
            [fin.r - fin.wall, fin.y1],
            [fin.r - fin.wall, fin.y0],
          ],
          40,
        ),
      ),
    ),
  )
  root.add(def('vortex-finder', finder))

  const lid = CYCLONE.lid
  const lidMat = shared('cyclone-lid')
  const lidGroup = new THREE.Group()
  const plate = withMat(
    g(
      lathe([
        [fin.r, lid.y0],
        [lid.r, lid.y0],
        [lid.r, lid.y1],
        [fin.r, lid.y1],
      ]),
    ),
    lidMat,
  )
  const cap = withMat(
    g(
      lathe(
        [
          [fin.r + 0.02, lid.y1],
          [fin.r + 0.18, lid.y1 + 0.05],
          [fin.r + 0.18, lid.capTop - 0.12],
          [fin.r + 0.06, lid.capTop],
          [0, lid.capTop],
        ],
        40,
      ),
    ),
    lidMat,
  )
  plate.position.x = cap.position.x = bin.cx
  const duct = withMat(g(cylX(lid.ductR, lid.ductX1 - bin.cx, 28)), lidMat)
  duct.position.set((lid.ductX1 + bin.cx) / 2, lid.ductY, 0)
  lidGroup.add(plate, cap, duct)
  root.add(def('cyclone-lid', lidGroup))

  const heap = mesh(
    'dust-heap',
    g(
      lathe(
        [
          [0, 1],
          [0.4, 0.97],
          [0.8, 0.84],
          [bin.heapR, 0.62],
          [bin.heapR, 0],
          [0, 0],
        ],
        40,
      ),
    ),
  )
  heap.position.set(bin.cx, bin.heapBaseY, 0)
  root.add(def('dust-heap', heap))

  // ---------- pleated filters ----------
  const pleated = (
    id: string,
    f: { y0: number; y1: number; r: number; pitch: number; plate: number },
  ) => {
    const grp = new THREE.Group()
    grp.position.x = col
    const t = f.y1 - f.y0
    const frameMat = shared(id)
    const wall = withMat(g(new THREE.CylinderGeometry(f.r, f.r, t, 56, 1, true)), frameMat)
    wall.position.y = (f.y0 + f.y1) / 2
    const base = withMat(g(new THREE.CylinderGeometry(f.r - 0.02, f.r - 0.02, 0.05, 56)), frameMat)
    base.position.y = f.y0 + 0.025
    grp.add(wall, base)
    const n = Math.floor((2 * f.r) / f.pitch)
    const plates = instanced(id, g(new THREE.BoxGeometry(1, 1, 1)), n)
    let used = 0
    for (let i = 0; i < n; i++) {
      const x = -f.r + f.pitch * (i + 0.5) + (2 * f.r - n * f.pitch) / 2
      const chord = 2 * Math.sqrt(Math.max(0, f.r * f.r - x * x)) - FILTERS.frame
      if (chord < 0.1) continue
      const h = (t - 0.06) * (i % 2 === 0 ? 1 : FILTERS.trough)
      d.position.set(x, f.y0 + 0.05 + h / 2, 0)
      d.rotation.set(0, 0, 0)
      d.scale.set(f.plate, h, chord)
      put(plates, used++)
    }
    plates.count = used
    grp.add(plates)
    return { grp, mats: [frameMat, plates.material as THREE.MeshPhysicalMaterial] }
  }
  const pre = pleated('pre-filter', FILTERS.pre)
  root.add(def('pre-filter', pre.grp))
  root.add(def('hepa-filter', pleated('hepa-filter', FILTERS.hepa).grp))
  const preMaterials = pre.mats

  // ---------- the impeller, the motor ----------
  const spin = new THREE.Group()
  spin.position.x = col
  const impeller = new THREE.Group()
  impeller.position.y = FAN.y
  const impMat = shared('impeller')
  impeller.add(
    withMat(
      g(new THREE.CylinderGeometry(FAN.r, FAN.r, FAN.plate, 56).translate(0, FAN.plate / 2, 0)),
      impMat,
    ),
  )
  const vanes = new THREE.InstancedMesh(g(vaneGeometry()), impMat, FAN.vanes)
  looks.adopt(vanes)
  d.position.set(0, FAN.plate, 0)
  d.scale.set(1, 1, 1)
  for (let i = 0; i < FAN.vanes; i++) {
    d.rotation.set(0, (i / FAN.vanes) * TAU, 0)
    put(vanes, i)
  }
  impeller.add(vanes)
  const topY = FAN.plate + FAN.vaneH
  impeller.add(
    withMat(
      g(
        lathe(
          [
            [FAN.eyeR, topY],
            [FAN.r, topY],
            [FAN.r, topY + FAN.shroud],
            [FAN.eyeR, topY + FAN.shroud],
          ],
          56,
        ),
      ),
      impMat,
    ),
  )
  impeller.add(
    withMat(
      g(
        new THREE.ConeGeometry(FAN.hubR, FAN.vaneH * 0.8, 20).translate(
          0,
          FAN.plate + FAN.vaneH * 0.4,
          0,
        ),
      ),
      impMat,
    ),
  )
  spin.add(def('impeller', impeller))

  const sh = FAN.shaft
  const shaft = mesh('motor-shaft', g(new THREE.CylinderGeometry(sh.r, sh.r, sh.y1 - sh.y0, 16)))
  shaft.position.y = (sh.y0 + sh.y1) / 2
  spin.add(def('motor-shaft', shaft))
  root.add(spin)

  const m = FAN.motor
  const motor = new THREE.Group()
  motor.position.x = col
  motor.add(
    mesh(
      'motor',
      g(
        lathe(
          [
            [0, m.y0],
            [m.r - m.cap, m.y0],
            [m.r, m.y0 + m.cap],
            [m.r, m.y1 - m.cap],
            [m.r - m.cap, m.y1],
            [0, m.y1],
          ],
          48,
        ),
      ),
    ),
  )
  root.add(def('motor', motor))
  const coils = mesh(
    'motor-coils',
    g(new THREE.CylinderGeometry(FAN.coils.r, FAN.coils.r, FAN.coils.y1 - FAN.coils.y0, 40)),
  )
  coils.position.set(col, (FAN.coils.y0 + FAN.coils.y1) / 2, 0)
  root.add(def('motor-coils', coils))

  // ---------- the body ----------
  const hs = roundedRectShape(HOUSING.x[0], HOUSING.x[1], HOUSING.y[0], HOUSING.y[1], [
    ...HOUSING.corner,
  ])
  root.add(
    def(
      'motor-housing',
      mesh('motor-housing', g(bevelExtrude(hs, HOUSING.depth, HOUSING.bevel, 4))),
    ),
  )
  const cs = roundedRectShape(
    CHASSIS.x[0],
    CHASSIS.x[1],
    CHASSIS.y[0],
    CHASSIS.y[1],
    CHASSIS.corner,
  )
  root.add(def('body-shell', mesh('body-shell', g(bevelExtrude(cs, CHASSIS.depth, CHASSIS.bevel)))))

  const wheelMat = shared('wheels')
  const wheels = new THREE.Group()
  for (const [w, sgn] of [
    [WHEELS.rear, 1],
    [WHEELS.rear, -1],
    [WHEELS.front, 1],
    [WHEELS.front, -1],
  ] as const) {
    const wm = withMat(g(cylZ(w.r, w.w, 28)), wheelMat)
    wm.position.set(w.x, w.y, sgn * w.z)
    wheels.add(wm)
    const hub = withMat(g(cylZ(w.r * 0.45, w.w + 0.04, 18)), wheelMat)
    hub.position.copy(wm.position)
    wheels.add(hub)
  }
  root.add(def('wheels', wheels))

  const sw = mesh('power-switch', g(roundedBox(...SWITCH.size, 0.05)))
  sw.position.set(SWITCH.x, SWITCH.y + SWITCH.size[1] / 2 - 0.02, SWITCH.z)
  root.add(def('power-switch', sw))

  const slats = instanced(
    'exhaust-grille',
    g(new THREE.BoxGeometry(...EXHAUST.size)),
    EXHAUST.slats,
  )
  d.rotation.set(0, 0, 0)
  d.scale.set(1, 1, 1)
  for (let i = 0; i < EXHAUST.slats; i++) {
    d.position.set(EXHAUST.x, EXHAUST.y0 + i * EXHAUST.pitch, 0)
    put(slats, i)
  }
  root.add(def('exhaust-grille', slats))

  // ---------- air streaks and dust (not parts: never picked) ----------
  const ps = PARTICLES.streaks
  const streakMat = new THREE.MeshBasicMaterial({
    color: ps.color,
    transparent: true,
    opacity: ps.opacity,
    depthWrite: false,
  })
  extraMaterials.push(streakMat)
  const streakMesh = new THREE.InstancedMesh(
    g(new THREE.BoxGeometry(...ps.size)),
    streakMat,
    ps.count,
  )
  streakMesh.frustumCulled = false
  streakMesh.raycast = () => {}
  const r1 = rng(11)
  const streakSeed: number[] = []
  const streakZ: number[] = []
  const streakN: number[] = []
  for (let i = 0; i < ps.count; i++) {
    streakSeed.push(frac(i * PHI))
    streakZ.push(r1() * 2 - 1)
    streakN.push(r1() * 2 - 1)
  }
  root.add(streakMesh)

  const pd = PARTICLES.dust
  const dustMat = new THREE.MeshBasicMaterial({ color: pd.color })
  extraMaterials.push(dustMat)
  const dustMesh = new THREE.InstancedMesh(
    g(new THREE.IcosahedronGeometry(1, 1)),
    dustMat,
    pd.count,
  )
  dustMesh.frustumCulled = false
  dustMesh.raycast = () => {}
  const data: DustData = { sizeUm: [], seed: [], radius: [] }
  const r2 = rng(23)
  const dustZ: number[] = []
  const dustN: number[] = []
  for (let i = 0; i < pd.count; i++) {
    const um = dustSizeAt(0.02 + 0.96 * frac(i * PHI + 0.07))
    data.sizeUm.push(um)
    data.seed.push(frac(i * PLASTIC + 0.31))
    const t = Math.min(1, Math.max(0, Math.log10(um) / Math.log10(200)))
    data.radius.push(pd.minR + (pd.maxR - pd.minR) * t)
    dustZ.push(r2() * 2 - 1)
    dustN.push(r2() * 2 - 1)
  }
  root.add(dustMesh)

  return {
    root,
    parts,
    geometries,
    extraMaterials,
    spin,
    brush,
    heap,
    blockage,
    carpetPile: pile,
    floorMaterial: floorMat,
    preMaterials,
    coilMaterial: coils.material as THREE.MeshPhysicalMaterial,
    streaks: { mesh: streakMesh, seed: streakSeed, sz: streakZ, sn: streakN },
    dust: { mesh: dustMesh, data, sz: dustZ, sn: dustN },
  }
}
