// Applies a VacState to the scene graph each frame: spinning parts, the heap, the filters and the air.
import * as THREE from 'three'
import type { VacScene } from './build'
import { cutSizeUm, gradeEfficiency, isCarpet, operating, type VacState } from './model'
import { airPoint, particleAt, smoothstep, wallRadius, type AirPath } from './path'
import { BIN, CYCLE, FLOOR, INLET, MODEL, PARTICLES, PHYS, SWIRL, TINT } from './spec'

const GLOW = new THREE.Color(0xff7a2a)
const GLOW_GAIN = 0.6
const CLEAN = new THREE.Color(TINT.preClean)
const DIRTY = new THREE.Color(TINT.preDirty)
const TAU = Math.PI * 2
/** the dust: share of its trip before the cyclone, to where the swirl ends, and the tail on the filter */
const DUST = { pre: 0.45, swirlEnd: 0.75, collectedWrap: 0.78, filterReach: 0.3, landing: 0.05 }
const HEAP_MIN = 0.001

const frac = (v: number) => v - Math.floor(v)
const hash = (i: number, c: number) => frac(Math.sin(i * 12.9898 + c * 78.233) * 43758.5453)

const _o = new THREE.Object3D()
const _p = new THREE.Vector3()
const _t = new THREE.Vector3()
const _q = new THREE.Quaternion()
const X = new THREE.Vector3(1, 0, 0)

export interface PoseState {
  path: AirPath
  /** which pass each speck is on, and whether the cyclone catches it on that pass */
  cycle: number[]
  caught: boolean[]
}

export function createPoseState(sc: VacScene, path: AirPath): PoseState {
  const n = sc.dust.data.sizeUm.length
  return { path, cycle: new Array(n).fill(-1), caught: new Array(n).fill(false) }
}

export function poseVac(sc: VacScene, ps: PoseState, s: VacState, studio: boolean) {
  sc.spin.rotation.y = s.angle
  sc.brush.rotation.z = -s.brush

  const fill = s.binFill
  sc.heap.visible = fill > HEAP_MIN
  sc.heap.scale.y = Math.max(HEAP_MIN, fill * BIN.heapMaxH)
  sc.blockage.visible = s.blocked

  const carpet = isCarpet(s)
  sc.carpetPile.visible = carpet
  if (studio) {
    sc.floorMaterial.color.setHex(carpet ? FLOOR.carpetTint : FLOOR.hardTint)
    const k = Math.min(1, Math.max(0, s.clog / MODEL.clogMax))
    for (const m of sc.preMaterials) m.color.copy(CLEAN).lerp(DIRTY, k)
  }
  sc.coilMaterial.emissive.copy(GLOW)
  sc.coilMaterial.emissiveIntensity = s.speed * GLOW_GAIN

  const q = operating(s).q
  const moving = q > MODEL.stillQ
  sc.streaks.mesh.visible = moving
  sc.dust.mesh.visible = moving
  if (!moving) return
  poseStreaks(sc, ps, s, q)
  poseDust(sc, ps, s, q)
}

function poseStreaks(sc: VacScene, ps: PoseState, s: VacState, q: number) {
  const { mesh, seed, sz, sn } = sc.streaks
  for (let i = 0; i < seed.length; i++) {
    const u = frac(seed[i] + s.flow)
    particleAt(ps.path, u, sz[i], sn[i], _p, _t)
    // fade in and out at the ends of the trip
    const edge = Math.min(u, 1 - u)
    _o.position.copy(_p)
    _o.quaternion.copy(_q.setFromUnitVectors(X, _t))
    _o.scale.setScalar(Math.min(1, edge * 12))
    _o.updateMatrix()
    mesh.setMatrixAt(i, _o.matrix)
  }
  mesh.instanceMatrix.needsUpdate = true
  ;(mesh.material as THREE.MeshBasicMaterial).opacity =
    Math.min(1, q / PHYS.qRef) * PARTICLES.streaks.opacity
}

function poseDust(sc: VacScene, ps: PoseState, s: VacState, q: number) {
  const { mesh, data, sz, sn } = sc.dust
  const d50 = cutSizeUm(q)
  const heapTop = BIN.heapBaseY + BIN.heapMaxH * s.binFill
  const { pre } = CYCLE
  for (let i = 0; i < data.seed.length; i++) {
    const c = Math.floor(data.seed[i] + s.flow)
    if (c !== ps.cycle[i]) {
      ps.cycle[i] = c
      ps.caught[i] = hash(i, c) < gradeEfficiency(data.sizeUm[i], d50)
    }
    const caught = ps.caught[i]
    const cyc = frac(data.seed[i] + s.flow)
    const p = caught ? cyc * DUST.collectedWrap : cyc
    let scale = 1
    if (p < DUST.pre) {
      // carried by the air from the nozzle to the cyclone
      particleAt(ps.path, (p / DUST.pre) * pre, sz[i], sn[i], _p, _t)
      scale = Math.min(1, p * 12)
    } else if (caught) {
      if (p >= DUST.swirlEnd) scale = 0
      else {
        // thrown to the wall, slides down the cone, drops through the tip onto the heap
        const w = (p - DUST.pre) / (DUST.swirlEnd - DUST.pre)
        const yEnd = heapTop + 0.05
        const y = INLET.y - (INLET.y - yEnd) * w ** 1.4
        const out = smoothstep(Math.min(1, w / 0.3))
        const rWall = Math.min(wallRadius(y) - 0.07, BIN.coneTipR - 0.07)
        const r = Math.min(wallRadius(y) - 0.07, INLET.offsetZ + (rWall - INLET.offsetZ) * out)
        const a = SWIRL.startAngle + TAU * 2.2 * w
        _p.set(BIN.cx + r * Math.cos(a), y, r * Math.sin(a))
        scale = Math.min(1, (1 - w) / DUST.landing)
      }
    } else if (p < DUST.swirlEnd) {
      // too small to be thrown out: goes round with the air and up the middle
      const w = (p - DUST.pre) / (DUST.swirlEnd - DUST.pre)
      airPoint(ps.path, pre + (CYCLE.up - pre) * w, _p)
    } else {
      // and ends up stuck on the face of the filter
      const w = (p - DUST.swirlEnd) / (1 - DUST.swirlEnd)
      particleAt(ps.path, CYCLE.up + (1 - CYCLE.up) * DUST.filterReach * w, sz[i], sn[i], _p, _t)
      scale = Math.min(1, (1 - w) * 6)
    }
    _o.position.copy(_p)
    _o.quaternion.identity()
    _o.scale.setScalar(data.radius[i] * scale)
    _o.updateMatrix()
    mesh.setMatrixAt(i, _o.matrix)
  }
  mesh.instanceMatrix.needsUpdate = true
}
