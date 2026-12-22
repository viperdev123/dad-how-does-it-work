// Applies a CookerState to the scene graph each frame.
import * as THREE from 'three'
import type { CookerScene } from './build'
import { clamp, riceVolume, soak, type CookerState } from './model'
import {
  BIMETAL,
  CONTACTS,
  HEATER,
  LAMP,
  LEVER,
  LID,
  MAGNET,
  MAGNET_BODY,
  MODEL,
  PHYS,
  RELEASE_SPRING,
  RICE,
  STEAM,
  UNIT_MM,
  VENT,
  WATER,
} from './spec'

const HEAT = new THREE.Color(HEATER.glowColor)
const LAMP_COLOR = new THREE.Color(LAMP.color)
const RAW = new THREE.Color(RICE.rawColor)
const DONE = new THREE.Color(RICE.cookedColor)
const FERRITE_GLOW = new THREE.Color(HEATER.glowColor)

/** pot cross-section in scene units², for turning millilitres into a level */
const AREA = Math.PI * WATER.r * WATER.r
const CM_PER_UNIT = UNIT_MM / 10
/** ml → height in scene units (1 ml = 1 cm³) */
export const levelOf = (ml: number) => ml / (AREA * CM_PER_UNIT ** 3)

const tmp = new THREE.Object3D()
const mat = new THREE.Matrix4()

/** how much the lever has turned: 0 = up (rest) .. 1 = pressed */
export const leverAngle = (k: number) => LEVER.rest + (LEVER.pressed - LEVER.rest) * k
/** how far the magnet sits below its latched position at this lever angle */
export const magnetDrop = (phi: number) => LEVER.inner * (Math.sin(phi) - Math.sin(LEVER.pressed))

/** 0..1 how strongly steam shows */
export function steamLevel(s: CookerState) {
  const faint =
    STEAM.faintShare * clamp((s.tempC - STEAM.startC) / (PHYS.boilC - STEAM.startC), 0, 1)
  return Math.max(faint, clamp(s.evapW / STEAM.fullW, 0, 1))
}

export function poseCooker(sc: CookerScene, s: CookerState) {
  // lever and the magnet it carries
  const phi = leverAngle(s.lever)
  sc.lever.rotation.z = phi
  const drop = magnetDrop(phi)
  sc.magnet.position.y = -drop
  const carrierTop = MAGNET_BODY.topLatched - MAGNET_BODY.h - drop
  sc.releaseSpring.scale.y = clamp(
    (RELEASE_SPRING.topY - carrierTop) / RELEASE_SPRING.free,
    0.05,
    1,
  )
  // the contact leaf follows the carrier; the contacts touch when it is up
  const tipY = carrierTop + CONTACTS.leafLift
  sc.leaf.rotation.z = Math.atan2(tipY - CONTACTS.anchor.y, CONTACTS.fixed.x - CONTACTS.anchor.x)

  // lid and the vent cap
  sc.lidPivot.rotation.z = LID.openAngle * s.lid
  const boil = clamp(s.evapW / STEAM.fullW, 0, 1)
  const jiggle = 0.6 + 0.4 * Math.sin(s.clock * STEAM.jiggleHz * Math.PI * 2)
  sc.ventCap.position.y = VENT.lift * boil * jiggle

  // bimetal bends as the pot warms
  const k = clamp((s.tempC - BIMETAL.coldC) / (BIMETAL.hotC - BIMETAL.coldC), 0, 1)
  sc.bimetal.rotation.z = BIMETAL.bend * k

  // element glow, ferrite glow near the Curie point, warm lamp
  sc.heaterMaterial.emissive.copy(HEAT)
  sc.heaterMaterial.emissiveIntensity = s.glow * HEATER.glowGain
  const near = clamp(
    (s.senseC - (MAGNET.curieC - MODEL.ferriteGlowBand)) / MODEL.ferriteGlowBand,
    0,
    1,
  )
  sc.ferriteMaterial.emissive.copy(FERRITE_GLOW)
  sc.ferriteMaterial.emissiveIntensity = near * near * HEATER.glowGain
  const lampOn = s.warmMode && !s.latched ? 1 : 0
  sc.lampMaterial.emissive.copy(LAMP_COLOR)
  sc.lampMaterial.emissiveIntensity = lampOn * LAMP.glowGain

  // water, rice bed and grains
  const riceMl = riceVolume(s)
  const layer = levelOf(riceMl)
  const top = levelOf(riceMl + s.freeG)
  sc.water.visible = s.freeG > 0.5
  sc.water.scale.y = Math.max(top, WATER.minH)
  sc.riceBed.visible = s.riceG > 0
  sc.riceBed.scale.y = Math.max(layer * RICE.bedShare, WATER.minH)
  const sk = soak(s)
  const swell = 1 + (RICE.swell - 1) * sk
  const count = Math.ceil((RICE.count * s.riceG) / MODEL.riceMax)
  sc.grains.count = count
  for (let i = 0; i < count; i++) {
    const d = sc.grainData[i]
    tmp.position.set(
      d.r * Math.cos(d.a),
      WATER.floorY + RICE.thick / 2 + d.u * Math.max(0, layer - RICE.thick),
      d.r * Math.sin(d.a),
    )
    tmp.rotation.set(d.rx, d.ry, 0)
    tmp.scale.set(RICE.len * swell, RICE.thick * swell, RICE.thick * swell)
    tmp.updateMatrix()
    sc.grains.setMatrixAt(i, tmp.matrix)
  }
  sc.grains.instanceMatrix.needsUpdate = true
  if (sc.looks.look === 'studio') sc.riceMaterial.color.copy(RAW).lerp(DONE, clamp(s.gel, 0, 1))

  poseSteam(sc, s, top)
}

function poseSteam(sc: CookerScene, s: CookerState, level: number) {
  const level01 = steamLevel(s)
  const n = Math.ceil(STEAM.count * level01)
  sc.steam.count = n
  if (n === 0) return
  const surface = WATER.floorY + level
  const ventX = LID.hinge.x + LID.centreX + VENT.x
  const ventBottom = LID.hinge.y + VENT.y[0]
  const ventTop = LID.hinge.y + VENT.y[1]
  const open = s.lid > 0.5
  const rimY = LID.hinge.y
  for (let i = 0; i < n; i++) {
    const st = sc.steamStart[i]
    const u = (s.clock / STEAM.cycleS + st.phase) % 1
    const size = STEAM.minSize + (1 - STEAM.minSize) * Math.sin(Math.PI * u)
    if (open) {
      tmp.position.set(
        st.x * (1 - 0.3 * u),
        surface + u * (rimY + STEAM.openRise - surface),
        st.z * (1 - 0.3 * u),
      )
    } else if (u < STEAM.inside) {
      const k = u / STEAM.inside
      tmp.position.set(
        st.x + (ventX - st.x) * k,
        surface + (ventBottom - surface) * k,
        st.z * (1 - k),
      )
    } else {
      const k = (u - STEAM.inside) / (1 - STEAM.inside)
      tmp.position.set(
        ventX + st.x * STEAM.drift * k,
        ventTop + k * STEAM.rise,
        st.z * STEAM.drift * k,
      )
    }
    tmp.rotation.set(0, 0, 0)
    tmp.scale.setScalar(size)
    tmp.updateMatrix()
    mat.copy(tmp.matrix)
    sc.steam.setMatrixAt(i, mat)
  }
  sc.steam.instanceMatrix.needsUpdate = true
}
