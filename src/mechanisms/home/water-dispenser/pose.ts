// Applies a DispenserState to the scene graph each frame.
import * as THREE from 'three'
import { heightForShare, type DispenserScene, type TapRig } from './build'
import { bottleFrac, clamp, coldFill, hotFill, type DispenserState } from './model'
import {
  BOTTLE,
  BOTTLE_SHAPE,
  BUBBLES,
  COMP,
  ELEMENT,
  FLOAT,
  FUSE,
  HOT_SHAPE,
  LAMP,
  LOCK,
  MODEL,
  TAP,
  WATER_TINT,
} from './spec'

const GLOW = new THREE.Color(ELEMENT.glowColor)
const COLORS = {
  coldLo: new THREE.Color(WATER_TINT.coldLo),
  coldHi: new THREE.Color(WATER_TINT.coldHi),
  hotLo: new THREE.Color(WATER_TINT.hotLo),
  hotHi: new THREE.Color(WATER_TINT.hotHi),
  evapOn: new THREE.Color(WATER_TINT.evapOn),
  evapOff: new THREE.Color(WATER_TINT.evapOff),
  condOn: new THREE.Color(WATER_TINT.condOn),
  condOff: new THREE.Color(WATER_TINT.condOff),
  fuseOk: new THREE.Color(FUSE.okColor),
  fuseBlown: new THREE.Color(FUSE.blownColor),
  lampHot: new THREE.Color(LAMP.hotColor),
  lampCold: new THREE.Color(LAMP.coldColor),
}
const tmp = new THREE.Object3D()

const mixTemp = (t: number, from: number, to: number) => clamp((t - from) / (to - from), 0, 1)
const lerp = (a: number, b: number, k: number) => a + (b - a) * k

/** how high the bottle is lifted by a swap in progress */
export const swapLift = (s: DispenserState) =>
  s.swapT > 0 ? BOTTLE.swapLift * Math.sin((Math.PI * s.swapT) / BOTTLE.swapDur) : 0

function poseTap(rig: TapRig, level: number, flow: number) {
  rig.lever.rotation.z = -TAP.lever.press * level
  rig.stream.visible = flow > 0.05
  const w = 0.6 + 0.4 * flow
  rig.stream.scale.set(w, rig.streamLen, w)
}

export function poseDispenser(sc: DispenserScene, s: DispenserState) {
  const studio = sc.looks.look === 'studio'

  // ---- bottle, its water and the air bubbles ----
  const lift = swapLift(s)
  for (const o of sc.bottleObjects) o.position.y = lift
  const share = bottleFrac(s)
  const top = heightForShare(sc.bottleTable, share)
  sc.bottleWater.set(top)
  sc.bottleWater.mesh.visible = share > 0.001

  const y0 = BOTTLE_SHAPE.neckTipY
  const span = Math.max(0.01, top - BUBBLES.topPad - y0)
  const showBubbles = s.airIn > 0.02 && share > 0.001
  sc.bubbles.visible = showBubbles
  if (showBubbles) {
    for (let i = 0; i < BUBBLES.count; i++) {
      const k = ((((s.bub + i) / BUBBLES.count) % 1) + 1) % 1
      // narrow neck first, then a lazy wobble up the body
      const sway = k < 0.12 ? 0.3 : 1
      tmp.position.set(
        BUBBLES.wobble * sway * Math.sin(k * 14 + i * 2.1),
        y0 + k * span + lift,
        BUBBLES.wobble * sway * Math.cos(k * 11 + i * 1.3),
      )
      const size = s.airIn * (0.55 + 0.45 * k) * Math.min(1, k * 10)
      tmp.scale.setScalar(Math.max(0.001, size))
      tmp.updateMatrix()
      sc.bubbles.setMatrixAt(i, tmp.matrix)
    }
    sc.bubbles.instanceMatrix.needsUpdate = true
  }

  // ---- the tanks ----
  const c = sc.coldWater
  c.set(lerp(c.yMin, c.yMax, coldFill(s)))
  c.mesh.visible = s.coldV > 0.01
  const h = sc.hotWater
  h.set(lerp(HOT_SHAPE.emptyY, HOT_SHAPE.fullY, hotFill(s)))
  h.mesh.visible = s.hotV > 0.01
  if (studio) {
    const cm = sc.coldWater.mesh.material as THREE.MeshPhysicalMaterial
    cm.color
      .copy(COLORS.coldLo)
      .lerp(COLORS.coldHi, mixTemp(s.coldC, WATER_TINT.coldFrom, WATER_TINT.coldTo))
    const hm = sc.hotWater.mesh.material as THREE.MeshPhysicalMaterial
    hm.color
      .copy(COLORS.hotLo)
      .lerp(COLORS.hotHi, mixTemp(s.hotC, WATER_TINT.hotFrom, WATER_TINT.hotTo))
    sc.evapMaterial.color.copy(s.compOn ? COLORS.evapOn : COLORS.evapOff)
    sc.condMaterial.color.copy(s.compOn ? COLORS.condOn : COLORS.condOff)
    sc.fuseMaterial.color.copy(s.fuseBlown ? COLORS.fuseBlown : COLORS.fuseOk)
  }

  // ---- compressor shakes while it runs ----
  sc.compressorBody.position.x = COMP.x + (s.compOn ? MODEL.shake * Math.sin(s.shakePhase) : 0)

  // ---- the element glows ----
  sc.elementMaterial.emissive.copy(GLOW)
  sc.elementMaterial.emissiveIntensity = s.glow * ELEMENT.glowGain

  // ---- the float follows the water in the hot tank ----
  const surfaceY = lerp(HOT_SHAPE.emptyY, HOT_SHAPE.fullY, hotFill(s))
  const ballY = surfaceY - FLOAT.ballR * 0.6
  const sin = clamp((ballY - FLOAT.pivot[1]) / FLOAT.arm, FLOAT.minSin, FLOAT.maxSin)
  sc.floatArm.rotation.z = Math.asin(sin)

  // ---- taps, lock, lamps ----
  poseTap(sc.coldTap, s.coldLever, s.coldFlow)
  poseTap(sc.hotTap, s.hotLever, s.hotFlow)
  sc.lock.position.y = TAP.hot.y + LOCK.y + LOCK.lift * s.lockPos

  const steam = sc.hotTap.steam
  if (steam) {
    const on = s.hotFlow > 0.05 && s.hotC > TAP.steam.minC
    steam.visible = on
    if (on) {
      const base = sc.hotTap.stream.position.y - sc.hotTap.streamLen
      for (let i = 0; i < TAP.steam.count; i++) {
        const k = (((s.time * 0.06 + i / TAP.steam.count) % 1) + 1) % 1
        tmp.position.set(
          TAP.nozzle.x + 0.07 * Math.sin(k * 6 + i),
          base + k * TAP.steam.rise,
          0.05 * Math.cos(i * 2 + k * 4),
        )
        tmp.scale.setScalar(Math.max(0.001, s.hotFlow * (0.5 + k) * (1 - k)))
        tmp.updateMatrix()
        steam.setMatrixAt(i, tmp.matrix)
      }
      steam.instanceMatrix.needsUpdate = true
    }
  }

  if (studio) {
    sc.lampHot.emissive.copy(COLORS.lampHot)
    sc.lampHot.emissiveIntensity = s.heaterOn ? LAMP.gain : 0
    sc.lampCold.emissive.copy(COLORS.lampCold)
    sc.lampCold.emissiveIntensity = s.compOn ? LAMP.gain : 0
  }
}
