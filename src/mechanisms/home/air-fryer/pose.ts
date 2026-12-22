// Applies a FryerState to the scene graph each frame.
import * as THREE from 'three'
import type { FryerScene } from './build'
import { clamp, dryness, glow, timerSeconds, type FryerState } from './model'
import { BASKET, COIL, DIAL, FOOD, MODEL, SWITCH } from './spec'

const GLOW = new THREE.Color(COIL.glowColor)
const RAW = new THREE.Color(FOOD.rawColor)
const DONE = new THREE.Color(FOOD.doneColor)

/** a dial position −1..1 → the pointer angle (clockwise as seen from the front, +X) */
const dialAngle = (k: number) => -k * DIAL.sweep

export function poseFryer(sc: FryerScene, s: FryerState) {
  sc.fan.rotation.y = s.angle

  // the basket (and the chips in it) slide out along +X
  const x = BASKET.travel * s.basketPos
  sc.basket.position.x = x
  sc.food.position.x = x

  // the safety plunger follows the back of the basket and springs out when it leaves
  const face = -BASKET.halfX + x
  const tip = clamp(face, SWITCH.tipPressed, SWITCH.tipReleased)
  sc.plunger.position.x = tip - SWITCH.plunger.len / 2

  // dials: temperature setting, and the timer counting down
  const midT = (MODEL.tempMin + MODEL.tempMax) / 2
  sc.tempDial.rotation.x = dialAngle((s.setC - midT) / ((MODEL.tempMax - MODEL.tempMin) / 2))
  const minutes = clamp(timerSeconds(s) / 60, 0, MODEL.timerMax)
  sc.timerDial.rotation.x = dialAngle((minutes / MODEL.timerMax) * 2 - 1)

  // the element glows with its temperature
  sc.coilMaterial.emissive.copy(GLOW)
  sc.coilMaterial.emissiveIntensity = glow(s) * COIL.glowGain

  // chips go from pale to brown (the blueprint look keeps its own colours)
  if (sc.looks.look === 'studio') {
    const t = clamp(FOOD.dryTint * dryness(s) + FOOD.brownTint * s.brown, 0, 1)
    sc.foodMaterial.color.copy(RAW).lerp(DONE, t)
  }
}
