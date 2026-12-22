// Applies a DimmerState to the scene graph each frame.
import * as THREE from 'three'
import type { LampScene } from './build'
import { clamp, currentAt, frac, mainsDrawn, shownBrightness, type DimmerState } from './model'
import { DIMMER, LOOK, MODEL, WAVES } from './spec'

const C = {
  led: new THREE.Color(LOOK.glow.led),
  cfl: new THREE.Color(LOOK.glow.cfl),
  incOn: new THREE.Color(LOOK.glow.incOn),
  incDim: new THREE.Color(LOOK.glow.incDim),
  mains: new THREE.Color(WAVES.glowMains),
  current: new THREE.Color(WAVES.glowCurrent),
}
const tmp = new THREE.Color()

/** colour of the light: a filament goes orange as it dims */
export function glowColor(s: DimmerState, out: THREE.Color) {
  if (s.bulb === 'led') return out.copy(C.led)
  if (s.bulb === 'cfl') return out.copy(C.cfl)
  return out.copy(C.incDim).lerp(C.incOn, clamp(frac(s), 0, 1))
}

const mains = new Float32Array(WAVES.samples + 1)
const ghost = new Float32Array(WAVES.samples + 1)
const current = new Float32Array(WAVES.samples + 1)

export function poseLamp(sc: LampScene, s: DimmerState) {
  // knob
  sc.knob.rotation.x = DIMMER.sweep * (2 * clamp(s.level, 0, 1) - 1)

  // light
  const b = Math.pow(shownBrightness(s), MODEL.glowGamma)
  glowColor(s, tmp)
  sc.chipsMaterial.emissive.copy(tmp)
  sc.chipsMaterial.emissiveIntensity = b * LOOK.chipsGain
  sc.domeMaterial.emissive.copy(tmp)
  sc.domeMaterial.emissiveIntensity = b * LOOK.domeGain

  // waveforms
  const n = WAVES.samples
  for (let i = 0; i <= n; i++) {
    const u = i / n
    mains[i] = mainsDrawn(u, s.phase, s) * WAVES.mains.amp
    const theta = 2 * Math.PI * MODEL.mainsCycles * u + s.phase
    ghost[i] = Math.sin(theta) * WAVES.mains.amp
    current[i] = currentAt(u, s.phase, s) * WAVES.current.amp
  }
  sc.mainsRibbon.set(mains)
  sc.ghostRibbon.set(ghost)
  sc.currentRibbon.set(current)
  const on = s.on ? 1 : 0.15
  sc.mainsMaterial.emissive.copy(C.mains)
  sc.mainsMaterial.emissiveIntensity = WAVES.glowGain * on
  sc.currentMaterial.emissive.copy(C.current)
  sc.currentMaterial.emissiveIntensity = WAVES.glowGain * on
}
