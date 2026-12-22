// Applies an EngineState to the scene graph each frame: spool spin, hot glow and the air streaks.
import * as THREE from 'three'
import type { Stage } from '@/stage/Stage'
import type { EngineScene } from './build'
import { bypassTempAt, coreTempAt, engine, glow, type EngineState } from './model'
import { streakRadius } from './path'
import { CAGE_RATIO, GLOW, STREAK_COLORS, STREAKS } from './spec'

const GLOW_COLOR = new THREE.Color(GLOW.color)
const _o = new THREE.Object3D()
const _c = new THREE.Color()
const _stops = STREAK_COLORS.map(([t, hex]) => [t, new THREE.Color(hex)] as const)

/** Streak colour for a gas temperature in K: cold blue → warm yellow → hot orange. */
export function streakColor(tK: number, out: THREE.Color) {
  if (tK <= _stops[0][0]) return out.copy(_stops[0][1])
  for (let i = 1; i < _stops.length; i++)
    if (tK <= _stops[i][0]) {
      const [t0, c0] = _stops[i - 1]
      const [t1, c1] = _stops[i]
      return out.copy(c0).lerp(c1, (tK - t0) / (t1 - t0))
    }
  return out.copy(_stops[_stops.length - 1][1])
}

export function poseEngine(sc: EngineScene, s: EngineState, stage?: Stage) {
  for (const o of sc.spin1) o.rotation.x = s.angle1
  for (const o of sc.spin2) o.rotation.x = s.angle2
  for (const c of sc.cages) c.object.rotation.x = (c.spool === 1 ? s.angle1 : s.angle2) * CAGE_RATIO

  const c = engine(s)
  // hot sections glow with the gas temperature that flows through them
  const heat: [string, number][] = [
    ['combustor-liner', c.t4],
    ['hp-turbine-nozzle', c.t4],
    ['hp-turbine', (c.t4 + c.t45) / 2],
    ['lp-turbine-rotor', (c.t45 + c.t5) / 2],
    ['lp-turbine-stators', (c.t45 + c.t5) / 2],
    ['exhaust-plug', c.t5],
  ]
  for (const [id, t] of heat) {
    const m = sc.materials.get(id)
    if (!m) continue
    m.emissive.copy(GLOW_COLOR)
    m.emissiveIntensity = glow(t) * GLOW.gain
  }

  poseStreaks(sc, s, c, stage)
}

function poseStreaks(sc: EngineScene, s: EngineState, c: ReturnType<typeof engine>, stage?: Stage) {
  const { mesh, lane, f, seed, angle } = sc.streaks
  mesh.visible = s.showAirflow
  if (!s.showAirflow) return
  // the streaks are not parts, so the cutaway does not know them: cut them with the same plane
  const clip = stage && stage.cutaway.mode === 'cut' ? [stage.cutaway.plane] : []
  const mat = mesh.material as THREE.MeshBasicMaterial
  if ((mat.clippingPlanes?.length ?? 0) !== clip.length) {
    mat.clippingPlanes = clip
    mat.needsUpdate = true
  }
  const { x0, x1, swirl } = STREAKS
  for (let i = 0; i < lane.length; i++) {
    const l = lane[i] as 0 | 1
    const p = (seed[i] + (l === 0 ? s.flowCore : s.flowBypass)) % 1
    const x = x0 + p * (x1 - x0)
    const r = streakRadius(l, f[i], x)
    const a = angle[i] + swirl * (x - x0) * (l === 1 ? 0.5 : 1)
    _o.position.set(x, r * Math.cos(a), r * Math.sin(a))
    _o.rotation.set(0, 0, 0)
    // fade in and out at the two ends of the path
    _o.scale.setScalar(Math.sqrt(Math.sin(Math.PI * p)))
    _o.updateMatrix()
    mesh.setMatrixAt(i, _o.matrix)
    mesh.setColorAt(i, streakColor(l === 0 ? coreTempAt(c, x) : bypassTempAt(c, x), _c))
  }
  mesh.instanceMatrix.needsUpdate = true
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
}
