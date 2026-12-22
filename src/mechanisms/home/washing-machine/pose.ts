// Applies a WasherState to the scene graph each frame.
import * as THREE from 'three'
import type { WasherScene } from './build'
import {
  clamp,
  clothCount,
  clothPosition,
  heaterGlow,
  level,
  progress,
  wetness,
  wobbleAmp,
  type WasherState,
} from './model'
import {
  CLOTH,
  DAMPER,
  DIAL,
  DRIVE,
  DRUM,
  HEATER,
  M_TO_U,
  PUMP,
  PULLEY,
  SPRING,
  TUB,
  UNIT_MM,
  VALVE,
  WATER,
  WOBBLE,
} from './spec'

const DRY = new THREE.Color(CLOTH.dryTint)
const WET = new THREE.Color(CLOTH.wetTint)
const WHITE = new THREE.Color(0xffffff)
const HEAT = new THREE.Color(HEATER.glowColor)
const BLUE = new THREE.Color(VALVE.glow)
const tmp = new THREE.Object3D()
const lastLook = new WeakMap<WasherScene, string>()

/** the belt marks ride the loop; find the point at distance d along it */
function onLoop(sc: WasherScene, d: number) {
  const loop = sc.beltLoop
  let lo = 0
  let hi = loop.length - 1
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1
    if (loop[mid].at <= d) lo = mid
    else hi = mid - 1
  }
  return loop[lo]
}

export function poseWasher(sc: WasherScene, s: WasherState) {
  // the whole tub assembly shakes on its springs
  const draw = clamp(wobbleAmp(s) * WOBBLE.gain, 0, WOBBLE.maxDraw)
  const dy = draw * Math.sin(s.angle)
  const dz = draw * Math.cos(s.angle)
  sc.swing.position.set(0, dy, dz)
  for (const spring of sc.springs) spring.scale.y = (SPRING.len - dy) / SPRING.len
  sc.rods.forEach((rod) => (rod.position.y = DAMPER.rodTopY - DAMPER.rodLen / 2 + dy))
  const sumpLen = PUMP.sump.y[1] - PUMP.sump.y[0]
  sc.sump.scale.y = (sumpLen + dy) / sumpLen

  // rotating things
  for (const o of [sc.drum, sc.lifters, sc.shaft, sc.drumPulley]) o.rotation.x = s.angle
  sc.motorPulley.rotation.x = s.motorAngle
  sc.impeller.rotation.x = s.pumpAngle
  sc.dial.rotation.x = -progress(s) * DIAL.sweep

  // water lining
  const levelRel = -(TUB.rOut - TUB.wall) + level(s) * M_TO_U
  const floor = -(DRUM.rIn - WATER.inset)
  sc.water.visible = levelRel > floor + WATER.minDepth
  if (sc.water.visible && Math.abs(levelRel - sc.waterBuilt.level) > WATER.rebuild)
    sc.rebuildWater(levelRel)

  // glowing coil of the valve and the heater element
  sc.valveCoil.emissive.copy(BLUE)
  sc.valveCoil.emissiveIntensity = s.valve ? VALVE.glowGain : 0
  sc.heaterMaterial.emissive.copy(HEAT)
  sc.heaterMaterial.emissiveIntensity = heaterGlow(s) * HEATER.glowGain

  // cloth
  const n = clothCount(s.loadKg)
  sc.clothes.count = n
  const R = DRUM.rIn
  for (let i = 0; i < n; i++) {
    const p = clothPosition(i, s)
    tmp.position.set(p.x * CLOTH.spread, p.y * R, p.z * R)
    tmp.rotation.set(p.roll, 0, 0)
    tmp.updateMatrix()
    sc.clothes.setMatrixAt(i, tmp.matrix)
  }
  sc.clothes.instanceMatrix.needsUpdate = true
  // wet cloth is darker (the blueprint look keeps its own colours)
  const look = sc.looks.look
  if (look === 'studio') sc.clothMaterial.color.copy(DRY).lerp(WET, wetness(s))
  if (lastLook.get(sc) !== look) {
    lastLook.set(sc, look)
    sc.clothColors.forEach((c, i) => sc.clothes.setColorAt(i, look === 'studio' ? c : WHITE))
    if (sc.clothes.instanceColor) sc.clothes.instanceColor.needsUpdate = true
  }

  // marks on the belt
  const travel = (s.belt * PULLEY.drumMm) / UNIT_MM
  const xMid = (DRIVE.beltX[0] + DRIVE.beltX[1]) / 2
  for (let i = 0; i < DRIVE.ribs; i++) {
    const f = (((i / DRIVE.ribs + travel / sc.beltLength) % 1) + 1) % 1
    const p = onLoop(sc, f * sc.beltLength)
    const lift = DRIVE.rib.h / 2
    tmp.position.set(xMid, p.y + p.ny * lift, p.z + p.nz * lift)
    tmp.rotation.set(Math.atan2(p.nz, p.ny), 0, 0)
    tmp.updateMatrix()
    sc.ribs.setMatrixAt(i, tmp.matrix)
  }
  sc.ribs.instanceMatrix.needsUpdate = true
}
