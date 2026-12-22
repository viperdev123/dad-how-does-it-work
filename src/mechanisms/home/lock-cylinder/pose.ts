// Applies a LockState to the scene graph each frame.
import type { LockScene } from './build'
import { boltBack, clamp, rad, stackPose, tipX, type LockState } from './model'
import { HOUSING, KEY_IDS, PICK, PINS, REST_Y, SPRING } from './spec'

export function poseLock(sc: LockScene, s: LockState) {
  const a = -rad(s.plug)
  const keyMode = s.mode === 'key'

  // everything that is fixed to the plug turns with it
  sc.plug.rotation.x = a
  sc.cam.rotation.x = a
  sc.wrench.rotation.x = a
  sc.key.rotation.x = a
  sc.keyPins[0].parent!.rotation.x = a

  // the bolt is pulled back by the cam pin riding in its slot (scotch yoke)
  sc.bolt.position.y = -boltBack(s)

  // key
  sc.key.visible = keyMode
  sc.key.position.x = tipX(s.insertPos)
  for (const id of KEY_IDS) sc.keyMeshes[id].visible = id === s.keyId
  sc.wrench.visible = !keyMode
  sc.pick.visible = !keyMode

  // pin stacks
  for (let i = 0; i < PINS.count; i++) {
    const p = stackPose(s, i, HOUSING.chamberTop, PINS.driverLen)
    sc.keyPins[i].position.y = p.keyBottom
    sc.driverPins[i].position.y = p.driverBottom
    sc.springs[i].position.y = p.driverTop
    sc.springs[i].scale.y = clamp(p.springLen / SPRING.free, 0.05, 2)
  }

  // pick: the tip stands under the chosen pin and pushes it
  const k = clamp(Math.round(s.pickPin), 1, PINS.count) - 1
  sc.pick.position.x = PINS.x[k]
  sc.pickPost.scale.y = Math.max(0.01, REST_Y + s.lift[k] - (PICK.y + PICK.r))
}
