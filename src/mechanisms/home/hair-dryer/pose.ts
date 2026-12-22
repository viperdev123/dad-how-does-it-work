// Applies a DryerState to the scene graph each frame.
import * as THREE from 'three'
import type { DryerScene } from './build'
import {
  airSpeed,
  glowOf,
  heatLevel,
  outRise,
  speedLevel,
  approach,
  type DryerState,
} from './model'
import { GLOW, HEATER, MODEL, SAFETY, STREAKS, SWITCH, airEnvelope } from './spec'

const glowDull = new THREE.Color(GLOW.dull)
const glowBright = new THREE.Color(GLOW.bright)
const cool = new THREE.Color(STREAKS.coolColor)
const warm = new THREE.Color(STREAKS.warmColor)
const _c = new THREE.Color()
const _o = new THREE.Object3D()
const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/** A knob slides to its detent: `userData.pos` is the animated position in detent units. */
function slide(obj: THREE.Object3D, level: number, rest: number, travel: number, dt: number) {
  const target = SWITCH.knob[level]
  const cur = typeof obj.userData.pos === 'number' ? obj.userData.pos : target
  const next = Number.isFinite(dt) ? approach(cur, target, MODEL.knobRate, dt) : target
  obj.userData.pos = next
  obj.position.y = rest + next * travel
}

export function poseDryer(sc: DryerScene, s: DryerState, dt = Infinity) {
  sc.spin.rotation.x = s.angle

  slide(sc.powerKnob, speedLevel(s), sc.powerKnob.userData.rest, SWITCH.power.travel, dt)
  slide(sc.heatKnob, heatLevel(s), sc.heatKnob.userData.rest, SWITCH.heat.travel, dt)
  // the cool-shot button is pushed in while held
  const pressed =
    typeof sc.coolButton.userData.pressed === 'number' ? sc.coolButton.userData.pressed : 0
  const p = Number.isFinite(dt)
    ? approach(pressed, s.cool ? 1 : 0, MODEL.knobRate, dt)
    : s.cool
      ? 1
      : 0
  sc.coolButton.userData.pressed = p
  sc.coolButton.position.x = -SWITCH.cool.press * p

  // bimetal disc snaps over when hot; the contact it carries lifts away
  const flip = typeof sc.thermoDisc.userData.flip === 'number' ? sc.thermoDisc.userData.flip : 1
  const f = Number.isFinite(dt)
    ? approach(flip, s.tripped ? -1 : 1, MODEL.knobRate * 2, dt)
    : s.tripped
      ? -1
      : 1
  sc.thermoDisc.userData.flip = f
  sc.thermoDisc.scale.y = Math.abs(f) < 0.05 ? 0.05 : f
  sc.thermoContact.position.y = SAFETY.thermostat.discY + 0.18 + (1 - f) * 0.06
  sc.fuseBody.visible = !s.fuseBlown

  // the coil goes from grey to dull red to bright orange
  const glow = glowOf(s.coilC)
  _c.copy(glowDull).lerp(glowBright, glow)
  sc.coilMaterial.emissive.copy(_c)
  sc.coilMaterial.emissiveIntensity =
    s.coilC > MODEL.glowStartC - 60
      ? GLOW.gain * (0.25 + 0.75 * glow) * Math.min(1, (s.coilC - (MODEL.glowStartC - 60)) / 60)
      : 0

  sc.lint.visible = s.blocked
  poseStreaks(sc, s)
}

function poseStreaks(sc: DryerScene, s: DryerState) {
  const { mesh, u, a, s: seed } = sc.streaks
  const air = airSpeed(s.omega, s.blocked)
  // with the intake blocked there is almost no air, but the little that moves is still shown
  const level = s.blocked ? air * 6 : air
  mesh.visible = level > 0.05
  if (!mesh.visible) return
  const { x0, x1 } = STREAKS
  const warmth = Math.min(1, Math.max(0, outRise(s) / STREAKS.fullWarmK))
  for (let i = 0; i < u.length; i++) {
    const t = (seed[i] + s.flow / (x1 - x0)) % 1
    const x = x0 + t * (x1 - x0)
    const [lo, hi] = airEnvelope(x)
    const rho = lo + u[i] * (hi - lo)
    const ang = a[i] + STREAKS.swirl * smoothstep(3.4, 5, x) * (1 - smoothstep(6, 9, x))
    _o.position.set(x, rho * Math.cos(ang), rho * Math.sin(ang))
    _o.rotation.set(0, 0, 0)
    // fade in and out at the ends of the path; a blocked intake starves the air before the fan
    const fade = Math.sqrt(Math.sin(Math.PI * t))
    const starved = s.blocked && x < HEATER.streakStart - 0.8 ? 0.15 : 1
    _o.scale.setScalar(fade * starved)
    _o.updateMatrix()
    mesh.setMatrixAt(i, _o.matrix)
    _c.copy(cool).lerp(warm, warmth * smoothstep(HEATER.streakStart, HEATER.mica.x[1], x))
    mesh.setColorAt(i, _c)
  }
  mesh.instanceMatrix.needsUpdate = true
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  ;(mesh.material as THREE.MeshBasicMaterial).opacity =
    Math.min(1, level / STREAKS.fullAirMs) * STREAKS.maxOpacity
}
