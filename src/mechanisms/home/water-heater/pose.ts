// Applies a HeaterState to the scene graph each frame.
import * as THREE from 'three'
import type { HeaterScene } from './build'
import { HEAT_IDS, heatMap, type HeaterState } from './model'
import { DIMS, PHYS, TINT } from './spec'

const COLD = new THREE.Color(0x2f9bff)
const HOT = new THREE.Color(0xff5a1a)
const GLOW = new THREE.Color(0xff3d0a)

/** Cold surfaces glow blue, hot ones orange; `heat` is −1 … +1. */
export function tintMaterial(m: THREE.MeshStandardMaterial, heat: number) {
  m.emissive.copy(heat < 0 ? COLD : HOT)
  m.emissiveIntensity = Math.abs(heat) * (heat < 0 ? TINT.coldGain : TINT.hotGain)
}

/** Number of drops that fall for a given flow. */
export const dropCount = (flow: number) =>
  flow <= 0 ? 0 : Math.max(1, Math.round(DIMS.drops.count * Math.min(1, flow / PHYS.qMax)))

const dummy = new THREE.Object3D()
const GOLDEN = 2.399963

/** A spray that widens as it falls; each drop has its own phase. */
function poseDrops(im: THREE.InstancedMesh, s: HeaterState) {
  const { drops: dr, head: hd } = DIMS
  const n = dropCount(s.flow)
  for (let i = 0; i < dr.count; i++) {
    if (i >= n) {
      dummy.scale.set(0, 0, 0)
      dummy.position.set(hd.x, hd.y + hd.faceY, hd.z)
    } else {
      const phi = (s.dropPhase + ((i * 0.6180339) % 1)) % 1
      const a = i * GOLDEN
      const rad = dr.startR * Math.sqrt((i + 0.5) / dr.count) * (1 + phi * dr.spread * 2)
      dummy.position.set(
        hd.x + rad * Math.cos(a),
        hd.y + hd.faceY - phi * dr.fall,
        hd.z + rad * Math.sin(a),
      )
      dummy.scale.set(1, dr.stretch, 1)
    }
    dummy.updateMatrix()
    im.setMatrixAt(i, dummy.matrix)
  }
  im.instanceMatrix.needsUpdate = true
}

export function poseHeater(sc: HeaterScene, s: HeaterState) {
  const S = DIMS.sensor
  sc.tapHandle.rotation.y = (1 - s.tapShown / 100) * (Math.PI / 2)
  sc.piston.position.y = S.piston.y + s.piston
  sc.magnet.position.y = S.piston.y - S.magnet.h / 2 + s.piston
  const springBase = S.piston.y + S.piston.h + s.piston
  sc.spring.position.y = springBase
  sc.spring.scale.y = Math.max(0.05, S.spring.top - springBase)
  sc.reedLower.position.y = DIMS.reed.gap * s.reedAnim
  sc.knob.rotation.y = s.knobAng
  sc.disc.scale.x = 1 - 2 * s.discAnim
  sc.poppet.position.y = DIMS.relief.nutH + DIMS.relief.bodyH + DIMS.relief.lift * s.reliefAnim
  const tilt = DIMS.elcb.lever.tilt
  sc.lever.rotation.x = -tilt + 2 * tilt * s.lever
  sc.testButton.position.z = -DIMS.elcb.button.press * s.testAnim
  sc.earthWire.visible = s.earthed
  poseDrops(sc.drops, s)

  const heat = heatMap(s)
  for (const id of HEAT_IDS) tintMaterial(sc.heat[id], heat[id])
  sc.elementMat.emissive.copy(GLOW)
  sc.elementMat.emissiveIntensity = s.glow * TINT.elementGain
}
