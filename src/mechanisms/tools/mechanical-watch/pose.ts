// Applies the pure pose (model.ts) to the scene graph each frame.
import * as THREE from 'three'
import { SPRING_LEVELS, type WatchScene } from './build'
import { FORK_BASE } from './outline'
import { CRYSTAL } from './spec'
import { poseOf, type WatchState } from './model'

/** blur above this hides the hairspring and fades the balance */
const HAIR_HIDE = 0.6
/** the balance and hairspring fade to this opacity at full blur */
const BLUR_KEEP = 0.12
const DISC_OPACITY = 0.5

export function poseWatch(sc: WatchScene, s: WatchState) {
  const p = poseOf(s)

  sc.barrel.rotation.z = p.barrel
  sc.centre.rotation.z = p.centre
  sc.third.rotation.z = p.third
  sc.fourth.rotation.z = p.fourth
  sc.escape.rotation.z = p.escape
  sc.fork.rotation.z = FORK_BASE + p.fork
  sc.balance.rotation.z = p.balance
  sc.ratchet.rotation.z = p.ratchet
  sc.crownWheel.rotation.z = p.crownWheel
  sc.stem.rotation.x = p.stem
  sc.crown.rotation.x = p.stem
  sc.cannon.rotation.z = p.cannon
  sc.minuteWheel.rotation.z = p.minuteWheel
  sc.hourWheel.rotation.z = p.hourWheel
  sc.hourHand.rotation.z = p.hourHand
  sc.minuteHand.rotation.z = p.minuteHand
  sc.secondsHand.rotation.z = p.secondsHand

  // the mainspring: one picture per turn on the arbor
  const level = Math.round(p.spring * (SPRING_LEVELS - 1))
  const geo = sc.springLevels[level]
  if (sc.spring.geometry !== geo) sc.spring.geometry = geo

  // the balance fades to a blur at high speed; the hairspring follows the balance when it is sharp
  const sharp = p.blur < HAIR_HIDE
  if (sharp) sc.writeHair(p.balance)
  const keep = 1 - (1 - BLUR_KEEP) * p.blur
  for (const m of sc.blurMats) {
    m.transparent = p.blur > 0.01
    m.opacity = keep
    m.depthWrite = p.blur < 0.5
  }
  sc.blurDisc.visible = p.blur > 0.02
  const dm = sc.blurDisc.material as THREE.MeshPhysicalMaterial
  dm.opacity = DISC_OPACITY * p.blur
  dm.depthWrite = false

  // the cutaway makes every cut part opaque; the glass has to stay see-through
  const glass = sc.crystalMat
  glass.transparent = true
  glass.opacity = CRYSTAL.opacity
  glass.depthWrite = false

  for (const o of sc.bridgeObjects) o.visible = s.bridges
  return p
}
