// Builds the turbofan scene graph. All numbers come from spec.ts.
import * as THREE from 'three'
import {
  bladeGeometry,
  createBearing,
  cylX,
  filletPolyline,
  latheX,
  mergeGeometries,
  ringX,
  type BladeSpec,
} from '@/kit'
import type { LookSystem, MaterialRole } from '@/stage/looks'
import type { PartDef } from '../../types'
import { caseR, coreOuterR, hubR, nacelleInnerR, sample } from './path'
import { partMeta } from './parts'
import {
  BEARINGS,
  type BladeLook,
  CASE,
  CASE_WALL,
  COMBUSTOR,
  DRUM_WALL,
  FAN,
  HPC,
  HPT,
  HUB,
  LPC,
  LPT,
  NACELLE,
  OGV,
  PROFILE_SAMPLES,
  ROOT_EMBED,
  SEGMENTS,
  SHAFTS,
  STREAKS,
} from './spec'

export interface EngineScene {
  root: THREE.Group
  parts: PartDef[]
  geometries: THREE.BufferGeometry[]
  /** materials that the look system does not own (the air streaks) */
  extraMaterials: THREE.Material[]
  /** one material per part, by part id */
  materials: Map<string, THREE.MeshPhysicalMaterial>
  /** part objects that turn with the low-pressure and the high-pressure spool */
  spin1: THREE.Object3D[]
  spin2: THREE.Object3D[]
  /** the ball cages of the four bearings, with the spool each one sits on (1 or 2) */
  cages: { object: THREE.Object3D; spool: 1 | 2 }[]
  streaks: {
    mesh: THREE.InstancedMesh
    lane: Uint8Array
    f: Float32Array
    seed: Float32Array
    angle: Float32Array
  }
}

type Prof = [number, number][]
const rx = (pts: Prof): Prof => pts.map(([x, r]) => [r, x])

/** A closed wall profile for a lathe: the outer surface forward, the inner surface back. */
function wall(outer: Prof, inner: Prof, round: number): Prof {
  const loop: Prof = [...rx(outer), ...rx([...inner].reverse())]
  loop.push([loop[0][0], loop[0][1]])
  return filletPolyline(loop, round, 4)
}

export function buildEngine(looks: LookSystem): EngineScene {
  const geometries: THREE.BufferGeometry[] = []
  const g = <G extends THREE.BufferGeometry>(geo: G): G => (geometries.push(geo), geo)
  const parts: PartDef[] = []
  const extraMaterials: THREE.Material[] = []
  const materials = new Map<string, THREE.MeshPhysicalMaterial>()

  /** one material per part, shared by every mesh of that part */
  const material = (id: string, role?: MaterialRole) => {
    let m = materials.get(id)
    if (!m) {
      const meta = partMeta(id)
      m = looks.material(role ?? meta.material, meta.group, meta.tint)
      materials.set(id, m)
    }
    return m
  }
  const mesh = (id: string, geo: THREE.BufferGeometry) => {
    const m = new THREE.Mesh(geo, material(id))
    looks.adopt(m)
    return m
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

  /** `count` copies of a blade placed round the axis at radius r (root), x along the axis */
  const row = (
    id: string,
    geo: THREE.BufferGeometry,
    count: number,
    x: number,
    r: number,
    phase: number,
  ) => {
    const im = new THREE.InstancedMesh(geo, material(id), count)
    for (let i = 0; i < count; i++) {
      const a = ((i + phase) / count) * Math.PI * 2
      d.position.set(x, r * Math.cos(a), r * Math.sin(a))
      d.rotation.set(a, 0, 0)
      d.updateMatrix()
      im.setMatrixAt(i, d.matrix)
    }
    looks.adopt(im)
    return im
  }

  /** the blades of a compressor or turbine row, sized from the gas path at x */
  const stage = (id: string, look: BladeLook, x: number, rotor: boolean, index: number) => {
    const root = rotor ? hubR(x) - ROOT_EMBED : hubR(x) + 0.01
    const tip = rotor ? caseR(x) - look.tipGap : caseR(x) + ROOT_EMBED
    const span = tip - root
    const chord = Math.max(look.minChord, span / look.aspect)
    const spec: BladeSpec = {
      span,
      rootChord: chord * 1.1,
      tipChord: chord * 0.9,
      rootTwist: look.rootTwist,
      tipTwist: look.tipTwist,
      rootThickness: look.thickness,
      tipThickness: look.thickness * 0.7,
      camber: look.camber,
      stations: 3,
      chordPoints: 10,
    }
    return row(id, g(bladeGeometry(spec)), look.count, x, root, index * 0.5)
  }

  /** a thin-walled drum following the hub between two x positions */
  const drum = (id: string, x0: number, x1: number) => {
    const outer = sample(HUB, x0, x1, PROFILE_SAMPLES)
    const inner = outer.map(([x, r]): [number, number] => [x, r - DRUM_WALL])
    return mesh(id, g(latheX(wall(outer, inner, 0.08), SEGMENTS.round)))
  }

  const root = new THREE.Group()
  const spin1: THREE.Object3D[] = []
  const spin2: THREE.Object3D[] = []

  // ---------- nacelle: one lathe, rounded lip ----------
  // outside forward, inside back, round the nose, and close
  const nacLoop: Prof = [
    ...rx([...NACELLE.outer]),
    ...rx([...NACELLE.inner].reverse()),
    [NACELLE.nose[1], NACELLE.nose[0]],
    [NACELLE.outer[0][1], NACELLE.outer[0][0]],
  ]
  root.add(
    def(
      'nacelle',
      mesh('nacelle', g(latheX(filletPolyline(nacLoop, NACELLE.fillet, 5), SEGMENTS.round))),
    ),
  )

  // ---------- fan ----------
  const spinnerPts = HUB.filter(([x]) => x <= FAN.x).map(([x, r]): [number, number] => [r, x])
  const spinner = mesh('spinner', g(latheX(filletPolyline(spinnerPts, 0.4, 5), SEGMENTS.round)))
  root.add(def('spinner', spinner))

  const fanDisc = mesh(
    'fan-disc',
    g(
      latheX(
        filletPolyline([...FAN.disc.profile, FAN.disc.profile[0]], FAN.disc.fillet, 3),
        SEGMENTS.round,
      ),
    ),
  )
  root.add(def('fan-disc', fanDisc))
  spin1.push(fanDisc)

  const fb = FAN.blade
  const fanGeo = g(
    bladeGeometry({
      span: FAN.tipR - FAN.rootR + ROOT_EMBED,
      rootChord: fb.rootChord,
      tipChord: fb.tipChord,
      rootTwist: fb.rootTwist,
      tipTwist: fb.tipTwist,
      rootThickness: fb.rootThickness,
      tipThickness: fb.tipThickness,
      camber: fb.camber,
      sweep: fb.sweep,
      pivot: fb.pivot,
      stations: 14,
      chordPoints: 16,
    }),
  )
  const fanBlades = new THREE.Group()
  fanBlades.add(row('fan-blades', fanGeo, fb.count, FAN.x, FAN.rootR - ROOT_EMBED, 0))
  root.add(def('fan-blades', fanBlades))
  spin1.push(fanBlades)

  // ---------- outlet guide vanes across the bypass duct ----------
  const ogvRoot = coreOuterR(OGV.x) - OGV.embed
  const ogvGeo = g(
    bladeGeometry({
      span: nacelleInnerR(OGV.x) + OGV.embed - ogvRoot,
      rootChord: OGV.chord,
      tipChord: OGV.chord,
      rootTwist: OGV.twist,
      tipTwist: OGV.twist,
      rootThickness: OGV.thickness,
      tipThickness: OGV.thickness,
      camber: OGV.camber,
      stations: 3,
      chordPoints: 12,
    }),
  )
  root.add(def('bypass-vanes', row('bypass-vanes', ogvGeo, OGV.count, OGV.x, ogvRoot, 0)))

  // ---------- core casing: the outer wall of the gas path with the splitter lip ----------
  const x0 = CASE[0][0]
  const x1 = CASE[CASE.length - 1][0]
  const caseIn = sample(CASE, x0, x1, PROFILE_SAMPLES * 2)
  const caseOut = caseIn.map(([x, r]): [number, number] => [x, r + CASE_WALL])
  const casing = new THREE.Group()
  casing.add(mesh('core-casing', g(latheX(wall(caseOut, caseIn, 0.12), SEGMENTS.round))))
  // inner casing of the combustor and turbine section (static, around the HP shaft)
  const innerIn = sample(HUB, CASE[6][0], HPT.rotorX + 0.15, PROFILE_SAMPLES)
  casing.add(
    mesh(
      'core-casing',
      g(
        latheX(
          wall(
            innerIn,
            innerIn.map(([x, r]): [number, number] => [x, r - DRUM_WALL]),
            0.08,
          ),
          SEGMENTS.round,
        ),
      ),
    ),
  )
  root.add(def('core-casing', casing))

  // ---------- low-pressure compressor (booster) ----------
  const lpcRotor = new THREE.Group()
  lpcRotor.add(drum('lp-compressor-rotor', -4.75, LPC.rotors[LPC.rotors.length - 1] + 0.25))
  LPC.rotors.forEach((x, i) => lpcRotor.add(stage('lp-compressor-rotor', LPC.blade, x, true, i)))
  root.add(def('lp-compressor-rotor', lpcRotor))
  spin1.push(lpcRotor)
  const lpcStators = new THREE.Group()
  LPC.stators.forEach((x, i) =>
    lpcStators.add(stage('lp-compressor-stators', LPC.stator, x, false, i)),
  )
  root.add(def('lp-compressor-stators', lpcStators))

  // ---------- high-pressure compressor ----------
  const hpcRotor = new THREE.Group()
  hpcRotor.add(drum('hp-compressor-rotor', -1.95, 0.3))
  HPC.rotors.forEach((x, i) => hpcRotor.add(stage('hp-compressor-rotor', HPC.blade, x, true, i)))
  root.add(def('hp-compressor-rotor', hpcRotor))
  spin2.push(hpcRotor)
  const hpcStators = new THREE.Group()
  HPC.stators.forEach((x, i) =>
    hpcStators.add(stage('hp-compressor-stators', HPC.stator, x, false, i)),
  )
  root.add(def('hp-compressor-stators', hpcStators))

  // ---------- combustor ----------
  const cb = COMBUSTOR
  const rMid = (cb.outer[0] + cb.inner[0]) / 2
  const rHalf = (cb.outer[0] - cb.inner[0]) / 2
  const linerPts: Prof = [[cb.inner[1], cb.x1]]
  linerPts.push([cb.inner[0], cb.x0 + cb.dome + 0.5])
  for (let i = 0; i <= 8; i++) {
    const u = i / 8
    linerPts.push([
      rMid - rHalf * Math.cos(Math.PI * u),
      cb.x0 + cb.dome * (1 - Math.sin(Math.PI * u)),
    ])
  }
  linerPts.push([cb.outer[0], cb.x0 + cb.dome + 0.5])
  linerPts.push([cb.outer[1], cb.x1])
  root.add(
    def(
      'combustor-liner',
      mesh('combustor-liner', g(latheX(filletPolyline(linerPts, 0.2, 5), SEGMENTS.round))),
    ),
  )

  const nz = cb.nozzles
  const stem = new THREE.CylinderGeometry(nz.stemR, nz.stemR, nz.stemFrom - nz.stemTo, 8)
  stem.translate(0, (nz.stemFrom + nz.stemTo) / 2, 0)
  const tip = new THREE.ConeGeometry(nz.tipR, nz.tipLen, 10).rotateZ(-Math.PI / 2)
  tip.translate(nz.tipLen / 2, nz.stemTo, 0)
  const nozzleGeo = g(mergeGeometries([stem, tip]))
  stem.dispose()
  tip.dispose()
  const nozzles = new THREE.InstancedMesh(nozzleGeo, material('fuel-nozzles'), nz.count)
  for (let i = 0; i < nz.count; i++) {
    d.position.set(nz.x, 0, 0)
    d.rotation.set((i / nz.count) * Math.PI * 2, 0, 0)
    d.updateMatrix()
    nozzles.setMatrixAt(i, d.matrix)
  }
  looks.adopt(nozzles)
  root.add(def('fuel-nozzles', nozzles))

  // ---------- high-pressure turbine ----------
  root.add(def('hp-turbine-nozzle', stage('hp-turbine-nozzle', HPT.nozzle, HPT.nozzleX, false, 0)))
  const hpt = new THREE.Group()
  hpt.add(stage('hp-turbine', HPT.blade, HPT.rotorX, true, 0))
  hpt.add(drum('hp-turbine', HPT.rotorX - 0.2, HPT.rotorX + 0.2))
  root.add(def('hp-turbine', hpt))
  spin2.push(hpt)

  // ---------- low-pressure turbine ----------
  const lptRotor = new THREE.Group()
  lptRotor.add(drum('lp-turbine-rotor', 2.95, LPT.rotors[LPT.rotors.length - 1] + 0.2))
  LPT.rotors.forEach((x, i) => lptRotor.add(stage('lp-turbine-rotor', LPT.blade, x, true, i)))
  root.add(def('lp-turbine-rotor', lptRotor))
  spin1.push(lptRotor)
  const lptStators = new THREE.Group()
  LPT.stators.forEach((x, i) =>
    lptStators.add(stage('lp-turbine-stators', LPT.stator, x, false, i)),
  )
  root.add(def('lp-turbine-stators', lptStators))

  // ---------- exhaust plug ----------
  const plugStart = LPT.rotors[LPT.rotors.length - 1] + 0.2
  const plugPts = sample(HUB, plugStart, HUB[HUB.length - 1][0], PROFILE_SAMPLES).map(
    ([x, r]): [number, number] => [r, x],
  )
  root.add(
    def(
      'exhaust-plug',
      mesh('exhaust-plug', g(latheX(filletPolyline(plugPts, 0.5, 5), SEGMENTS.round))),
    ),
  )

  // ---------- shafts: a key and collars so the turning shows ----------
  const shaft = (
    id: string,
    geo: THREE.BufferGeometry,
    cfg: { collars: readonly number[]; collarR: number; collarW: number; lug: number },
  ) => {
    const list: THREE.BufferGeometry[] = [geo]
    for (const cx of cfg.collars) {
      list.push(cylX(cfg.collarR, cfg.collarW, SEGMENTS.small).translate(cx, 0, 0))
      list.push(
        new THREE.BoxGeometry(cfg.collarW, cfg.lug, cfg.lug).translate(
          cx,
          cfg.collarR + cfg.lug / 2 - 0.01,
          0,
        ),
      )
    }
    const merged = g(mergeGeometries(list))
    for (const l of list) l.dispose()
    return mesh(id, merged)
  }
  const lp = SHAFTS.lp
  const lpShaft = shaft(
    'lp-shaft',
    cylX(lp.r, lp.x1 - lp.x0, SEGMENTS.small).translate((lp.x0 + lp.x1) / 2, 0, 0),
    lp,
  )
  root.add(def('lp-shaft', lpShaft))
  spin1.push(lpShaft)
  const hp = SHAFTS.hp
  const hpShaft = shaft(
    'hp-shaft',
    ringX(hp.ri, hp.ro, hp.x1 - hp.x0, SEGMENTS.small * 2).translate((hp.x0 + hp.x1) / 2, 0, 0),
    hp,
  )
  root.add(def('hp-shaft', hpShaft))
  spin2.push(hpShaft)

  // ---------- bearings: one shared material ----------
  const bearings = new THREE.Group()
  const cages: EngineScene['cages'] = []
  const bm = material('bearings')
  for (const b of BEARINGS) {
    const bearing = createBearing(b.ri, { ring: bm, ball: bm })
    bearing.group.position.x = b.x
    bearing.group.traverse((o) => {
      const m = o as THREE.Mesh
      if (m.isMesh) {
        g(m.geometry)
        looks.adopt(m)
      }
    })
    bearings.add(bearing.group)
    cages.push({ object: bearing.balls, spool: b.ri > 0.2 ? 2 : 1 })
  }
  root.add(def('bearings', bearings))

  // ---------- air streaks (not a part: never picked) ----------
  const st = STREAKS
  const total = st.core + st.bypass
  const streakMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: st.opacity,
    depthWrite: false,
  })
  extraMaterials.push(streakMat)
  const streakMesh = new THREE.InstancedMesh(g(new THREE.BoxGeometry(...st.size)), streakMat, total)
  streakMesh.raycast = () => {}
  streakMesh.frustumCulled = false
  streakMesh.visible = false
  streakMesh.setColorAt(0, new THREE.Color(0xffffff))
  root.add(streakMesh)
  const lane = new Uint8Array(total)
  const f = new Float32Array(total)
  const seed = new Float32Array(total)
  const angle = new Float32Array(total)
  for (let i = 0; i < total; i++) {
    const core = i < st.core
    const n = core ? st.core : st.bypass
    const k = core ? i : i - st.core
    lane[i] = core ? 0 : 1
    // a deterministic scatter (golden angle): no Math.random, so the scene is reproducible
    f[i] = (k * 0.381966 + 0.1) % 1
    seed[i] = (k + 0.5) / n
    angle[i] = i * 2.399963
  }

  return {
    root,
    parts,
    geometries,
    extraMaterials,
    materials,
    spin1,
    spin2,
    cages,
    streaks: { mesh: streakMesh, lane, f, seed, angle },
  }
}
