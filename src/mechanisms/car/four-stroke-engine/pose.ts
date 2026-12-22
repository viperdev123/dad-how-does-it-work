// Applies an EngineState to the scene graph each frame.
import * as THREE from 'three'
import type { EngineScene, ValveRig } from './build'
import {
  camAngle,
  clamp,
  crankPin,
  gasLook,
  pinY,
  rad,
  rodAngle,
  sparkOn,
  valveCentre,
  valveLift,
  type EngineState,
  type ValveId,
} from './model'
import { BELT, CRANK_PULLEY_R, ENGINE, GAS_COLORS, MODEL, ROOF_Y } from './spec'

const FRESH = new THREE.Color(GAS_COLORS.fresh)
const BURNT = new THREE.Color(GAS_COLORS.burnt)
const EXHAUST = new THREE.Color(GAS_COLORS.exhaust)
const tmp = new THREE.Color()
const GLOW_GAIN = 1.5
const FRESH_GLOW = 0.3
const m4 = new THREE.Matrix4()
const q = new THREE.Quaternion()
const p3 = new THREE.Vector3()
const s3 = new THREE.Vector3(1, 1, 1)
const AXIS_Z = new THREE.Vector3(0, 0, 1)

function poseValve(rig: ValveRig, lift: number) {
  rig.stem.position.y = -lift
  rig.retainer.position.y = rig.retainer.userData.rest - lift
  rig.bucket.position.y = rig.bucket.userData.rest - lift
  rig.spring.scale.y = (rig.free - lift) / rig.free
}

export function poseEngine(sc: EngineScene, s: EngineState) {
  const a = s.angle
  const turn = -rad(a)

  // crank, flywheel and the crank pulley turn together, clockwise seen from the camera
  sc.crank.rotation.z = turn
  sc.flywheel.rotation.z = turn
  sc.crankPulley.rotation.z = turn

  // connecting rod: big end on the crank pin, small end on the piston pin
  const [px, py] = crankPin(a)
  sc.rod.position.set(px, py, 0)
  sc.rod.rotation.z = rodAngle(a)
  const y = pinY(a)
  sc.piston.position.y = y
  sc.rings.position.y = y

  // the gas fills the space between the crown and the roof
  const crown = y + ENGINE.pinToCrown
  sc.gas.position.y = crown
  sc.gas.scale.y = Math.max(1e-3, ROOF_Y - crown)
  const look = gasLook(a, s.throttle, s.ignition)
  const mat = sc.gasMaterial
  tmp.copy(EXHAUST).lerp(BURNT, look.glow)
  mat.color.copy(FRESH).lerp(tmp, look.burnt)
  mat.emissive.copy(BURNT).multiplyScalar(look.glow * GLOW_GAIN)
  mat.emissive.add(tmp.copy(FRESH).multiplyScalar(FRESH_GLOW * (1 - look.burnt)))
  mat.emissiveIntensity = 1
  sc.spark.visible = sparkOn(a, s.ignition)

  // valves are pushed down by the cam lobes and brought back by the springs
  const lifts: Record<ValveId, number> = {
    intake: valveLift('intake', a),
    exhaust: valveLift('exhaust', a),
  }
  poseValve(sc.intake, lifts.intake)
  poseValve(sc.exhaust, lifts.exhaust)

  // camshafts turn at half the crank speed; the lobe points down at the middle of the opening
  const psi = camAngle(a)
  sc.intakeCam.rotation.z = Math.PI - rad(psi - valveCentre('intake') / 2)
  sc.exhaustCam.rotation.z = Math.PI - rad(psi - valveCentre('exhaust') / 2)

  // throttle plate: shut = across the flow, open = along it
  const open = MODEL.throttleIdleGap + (1 - MODEL.throttleIdleGap) * clamp(s.throttle / 100, 0, 1)
  sc.plate.rotation.z = (1 - open) * (Math.PI / 2)

  // belt teeth travel with the crank pulley
  const { teeth, count, length, at } = sc.belt
  const shift = -rad(a) * CRANK_PULLEY_R
  const inward = BELT.toothH / 2
  for (let i = 0; i < count; i++) {
    const t = at(shift + (i / count) * length)
    // the loop runs counter-clockwise, so the inside is on the left of the direction of travel
    p3.set(t.x - t.ty * inward, t.y + t.tx * inward, BELT.z)
    q.setFromAxisAngle(AXIS_Z, Math.atan2(t.ty, t.tx))
    teeth.setMatrixAt(i, m4.compose(p3, q, s3))
  }
  teeth.instanceMatrix.needsUpdate = true
}
