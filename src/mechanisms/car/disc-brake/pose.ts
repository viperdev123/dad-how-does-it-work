// Applies a BrakeState to the scene graph each frame.
import * as THREE from 'three'
import type { BrakeScene } from './build'
import { REST } from './build'
import { glow, padContact, type BrakeState } from './model'
import { DIMS, GAP } from './spec'

const GLOW = new THREE.Color(0xff3a00)
const GLOW_GAIN = 1.7

export function poseBrake(sc: BrakeScene, s: BrakeState) {
  sc.wheel.rotation.x = s.angle

  // the gap closes with the pedal: the inner pad goes +X, the caliper slides −X and drags the outer pad
  const c = padContact(s)
  const move = GAP * c
  sc.padInner.position.x = REST.padInnerX + move
  sc.padOuter.position.x = REST.padOuterX - move
  sc.caliper.position.x = -move
  sc.piston.position.x = REST.pistonX + move

  // pedal → push rod → master piston: the lever's joint travels joint · sin(angle)
  const a = s.pedalPos * DIMS.pedal.maxAngle
  sc.pedal.rotation.z = a
  const travel = DIMS.pedal.joint * Math.sin(a)
  sc.pushrod.position.x = DIMS.pedal.pivot[0] + DIMS.pushrod.len / 2 + travel
  sc.masterPiston.position.x = DIMS.master.cx + DIMS.master.pistonRest + travel

  const k = glow(s)
  for (const m of sc.discMaterials) {
    m.emissive.copy(GLOW)
    m.emissiveIntensity = k * GLOW_GAIN
  }
}
