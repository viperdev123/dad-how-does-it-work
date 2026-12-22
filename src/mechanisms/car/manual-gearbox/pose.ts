// Applies a GearboxState to the scene graph each frame.
import * as THREE from 'three'
import type { GearboxScene } from './build'
import { gearAngles, sleeveX, type GearboxState } from './model'
import { DIMS, GEAR_IDS, SYNC_IDS } from './spec'

const TAU = Math.PI * 2
const mRot = new THREE.Matrix4()
const mMove = new THREE.Matrix4()
const mTilt = new THREE.Matrix4()
const mOut = new THREE.Matrix4()

export function poseGearbox(sc: GearboxScene, s: GearboxState) {
  const a = gearAngles(s.aIn)
  sc.engine.rotation.x = s.aFly
  sc.input.rotation.x = s.aIn
  sc.main.rotation.x = s.aOut
  sc.cs.rotation.x = a.cs
  for (const g of GEAR_IDS) sc.freeGears[g].rotation.x = g === 'R' ? a.gearR : a.gears[g]
  sc.idlerSpin.rotation.x = a.idler

  for (const k of SYNC_IDS) {
    const x = sleeveX(k, s.syncPos[k])
    sc.sleeves[k].position.x = x
    sc.forks[k].position.x = x
  }

  // clutch: release bearing pushes the diaphragm fingers, the pressure plate backs off
  const c = s.clutch
  const { releaseBearing, fingers, pressurePlate, disc } = DIMS
  sc.releaseBearing.position.x = releaseBearing.x - releaseBearing.travel * c
  sc.fingersGroup.position.x = fingers.x - fingers.travel * c
  sc.pressurePlate.position.x = pressurePlate.x + pressurePlate.travel * c
  sc.disc.position.x = disc.x + disc.travel * c

  const tilt = fingers.tiltFrom + (fingers.tiltTo - fingers.tiltFrom) * c
  mTilt.makeRotationZ(tilt)
  mMove.makeTranslation(0, fingers.y, 0)
  for (let i = 0; i < fingers.count; i++) {
    mRot.makeRotationX((i * TAU) / fingers.count)
    mOut.copy(mRot).multiply(mMove).multiply(mTilt)
    sc.fingers.setMatrixAt(i, mOut)
  }
  sc.fingers.instanceMatrix.needsUpdate = true
}
