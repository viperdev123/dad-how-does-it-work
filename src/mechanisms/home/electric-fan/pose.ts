// Applies a FanState to the scene graph each frame.
import * as THREE from 'three'
import type { FanScene } from './build'
import { REST } from './build'
import { airSpeed, levelOf, outAngle, pinionAngle, tapVoltage, type FanState } from './model'
import { DIMS, MODEL } from './spec'

const GLOW = new THREE.Color(0xff7a2a)
const GLOW_GAIN = 0.7
const MAX_STREAK_OPACITY = 0.55
/** air speed (m/s) at which the streaks are fully visible */
const STREAK_FULL = 1.5
const SWIRL = 2.2
const SPREAD = 0.35

const _a = new THREE.Vector3()
const _b = new THREE.Vector3()
const _x = new THREE.Vector3()
const _z = new THREE.Vector3()
const _m = new THREE.Matrix4()
const UP = new THREE.Vector3(0, 1, 0)
const _o = new THREE.Object3D()

export function poseFan(sc: FanScene, s: FanState) {
  sc.spin.rotation.x = s.angle
  sc.swivel.rotation.y = s.swing
  sc.tilt.rotation.z = (s.tilt * Math.PI) / 180

  // the knob pulls the wheel/pinion axle up out of mesh; the gears then stand still
  const lift = (1 - s.clutch) * DIMS.clutch.lift
  sc.wormWheel.position.y = REST.wheelY + lift
  sc.pinion.position.y = REST.pinionY + lift
  sc.clutchKnob.position.y = lift
  // polar angle ψ in the (x, z) plane is a rotation of −ψ about Y
  sc.wormWheel.rotation.y = -pinionAngle(s.phase)
  sc.pinion.rotation.y = -pinionAngle(s.phase)
  sc.outputGear.rotation.y = -outAngle(s.phase)
  sc.crankArm.rotation.y = -s.phase

  sc.dial.rotation.y = MODEL.dial[levelOf(s)]
  sc.coilMaterial.emissive.copy(GLOW)
  sc.coilMaterial.emissiveIntensity = tapVoltage(s) * GLOW_GAIN

  poseRod(sc)
  poseStreaks(sc, s)
}

/** The rod runs from the crank pin (moves with the head) to the post (fixed to the stand). */
function poseRod(sc: FanScene) {
  sc.root.updateMatrixWorld(true)
  sc.pinMarker.getWorldPosition(_a)
  _b.copy(sc.anchorWorld)
  const dir = _b.clone().sub(_a)
  const len = dir.length()
  if (len < 1e-6) return
  dir.divideScalar(len)
  // the flat of the bar stays roughly horizontal: x is the side, z the thin direction
  _x.crossVectors(UP, dir)
  if (_x.lengthSq() < 1e-8) _x.set(1, 0, 0)
  _x.normalize()
  _z.crossVectors(_x, dir)
  _m.makeBasis(_x, dir, _z)
  sc.rod.quaternion.setFromRotationMatrix(_m)
  sc.rod.position.copy(_a).add(_b).multiplyScalar(0.5)
  sc.rod.scale.set(1, len, 1)
}

function poseStreaks(sc: FanScene, s: FanState) {
  const { mesh, r, a, s: seed } = sc.streaks
  const air = airSpeed(s.omega)
  mesh.visible = air > 0.05
  if (!mesh.visible) return
  const { x0, length } = DIMS.streaks
  for (let i = 0; i < r.length; i++) {
    const t = (seed[i] + s.flow / length) % 1
    const rho = r[i] * (1 + SPREAD * t)
    const ang = a[i] + SWIRL * t
    _o.position.set(x0 + t * length, rho * Math.cos(ang), rho * Math.sin(ang))
    _o.rotation.set(0, 0, 0)
    // fade in and out along the way
    _o.scale.setScalar(Math.sqrt(Math.sin(Math.PI * t)))
    _o.updateMatrix()
    mesh.setMatrixAt(i, _o.matrix)
  }
  mesh.instanceMatrix.needsUpdate = true
  ;(mesh.material as THREE.MeshBasicMaterial).opacity =
    Math.min(1, air / STREAK_FULL) * MAX_STREAK_OPACITY
}
