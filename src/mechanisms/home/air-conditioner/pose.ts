// Applies an AcState to the scene graph each frame.
import * as THREE from 'three'
import type { AcScene } from './build'
import { HEAT_IDS, heatMap, type AcState } from './model'
import { DIMS, TINT } from './spec'

const COLD = new THREE.Color(0x2f9bff)
const HOT = new THREE.Color(0xff5a1a)

/** Cold surfaces glow blue, hot ones orange; `heat` is −1 … +1. */
export function tintMaterial(m: THREE.MeshStandardMaterial, heat: number) {
  m.emissive.copy(heat < 0 ? COLD : HOT)
  m.emissiveIntensity = Math.abs(heat) * (heat < 0 ? TINT.coldGain : TINT.hotGain)
}

/** Flap angle below horizontal: shut when off, open and swinging while the fan runs. */
export const flapAngle = (s: AcState) => {
  const k = Math.min(1, s.fanIn * 1.5)
  return k * (DIMS.louvres.open + DIMS.louvres.swing * Math.sin(s.swing))
}

export function poseAc(sc: AcScene, s: AcState) {
  sc.blower.rotation.z = s.angBlower
  sc.fanRotor.rotation.z = s.angFanOut
  sc.compRotor.rotation.y = s.angComp
  sc.flap.rotation.z = -flapAngle(s)

  const heat = heatMap(s)
  for (const id of HEAT_IDS) tintMaterial(sc.heat[id], heat[id])
}
