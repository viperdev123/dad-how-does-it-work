// Applies a ShockState to the scene graph each frame.
import * as THREE from 'three'
import type { ShockScene } from './build'
import { REST, clamp, gasFraction, valveOpen, type ShockState } from './model'
import {
  ARM,
  BASE_VALVE,
  FLOW,
  GUIDE,
  HUB,
  INNER,
  KNUCKLE,
  MODEL,
  OIL,
  PISTON,
  ROD,
  SEATS,
  SHIMS,
  BUMP_STOP,
  TUBE,
  UNITS_PER_M,
  UNIT_MM,
  WHEEL,
} from './spec'

const dummy = new THREE.Object3D()
const frac = (v: number) => v - Math.floor(v)

export function poseShock(sc: ShockScene, s: ShockState) {
  const K = UNITS_PER_M
  const dyB = (s.y - REST.y) * K
  const dyW = (s.u - REST.u) * K
  sc.bodyGrp.position.y = dyB
  sc.wheelGrp.position.y = dyW
  sc.roadBlock.position.y = s.road * K

  // the loaded tyre is squashed against the road, the free tyre keeps its radius
  sc.tyre.scale.y = clamp((HUB.y + dyW - s.road * K) / WHEEL.tyreR, WHEEL.minSquash, 1)
  sc.spokes.rotation.x = s.angle

  // spring between the perch and the cup under the mount
  const dp = (s.preload - MODEL.preloadDefault) / UNIT_MM
  sc.perch.position.y = dp
  sc.spring.update(
    TUBE.y0 + dyW + SEATS.perchY + SEATS.perchT + dp,
    sc.ref.mountY + dyB - SEATS.upperDrop,
  )

  // lower arm: a bar between the body pivot and the ball joint on the knuckle
  const px = ARM.pivotX
  const py = KNUCKLE.ballY + dyB
  const qx = KNUCKLE.ballX
  const qy = KNUCKLE.ballY + dyW
  sc.arm.bush.position.set(px, py, 0)
  sc.arm.joint.position.set(qx, qy, 0)
  sc.arm.bar.position.set((px + qx) / 2, (py + qy) / 2, 0)
  sc.arm.bar.rotation.z = Math.atan2(qy - py, qx - px)
  sc.arm.bar.scale.x = Math.hypot(qx - px, qy - py) / ARM.barLen

  // bump stop squashes once it touches the top of the tube
  const gap = sc.ref.mountY + dyB - SEATS.upperDrop - (TUBE.y0 + dyW + TUBE.len)
  sc.bumpStop.scale.y = clamp(gap / BUMP_STOP.len, 0.45, 1)

  // shim stacks and the base valve
  const openC = valveOpen(s.vc, false, s.damperOn)
  const openR = valveOpen(s.vc, true, s.damperOn)
  const fall = (i: number) => 1 - SHIMS.liftFalloff * i
  sc.topStack.forEach((d, i) => d.setLift(SHIMS.lift * openC * fall(i)))
  sc.bottomStack.forEach((d, i) => d.setLift(-SHIMS.lift * openR * fall(i)))
  sc.baseCheck.setLift(BASE_VALVE.lift * openR)
  sc.baseLower.forEach((d, i) => d.setLift(-BASE_VALVE.lift * openC * fall(i)))

  // oil and gas follow the piston and the rod volume
  const cU = clamp(s.c * K, -0.3, 2.5)
  const pc = ROD.pistonY0 - cU
  const halfP = PISTON.h / 2
  const stack = SHIMS.count * SHIMS.t
  const resize = (m: THREE.Mesh, y0: number, y1: number) => {
    m.position.y = y0
    m.scale.y = Math.max(1e-3, y1 - y0)
  }
  const nutBottom = pc - halfP - stack - ROD.nutH
  resize(sc.oilUpper, pc + halfP + stack, GUIDE.y0 - OIL.eps)
  resize(
    sc.oilLower,
    BASE_VALVE.y1 + BASE_VALVE.discT + BASE_VALVE.headH + BASE_VALVE.lift + OIL.eps,
    nutBottom,
  )
  sc.oilNut.position.y = nutBottom
  const surface = sc.gasTopY - (sc.gasTopY - OIL.surface0) * gasFraction(s)
  resize(sc.oilReservoir, INNER.y0, surface)
  resize(sc.gasColumn, surface, sc.gasTopY)

  // oil dots in the ports: compression goes up through the piston and down through the base valve,
  // rebound the other way round
  const half = FLOW.laneLen / 2
  const bvMid = (BASE_VALVE.y0 + BASE_VALVE.y1) / 2
  const bvHalf = FLOW.baseLaneLen / 2
  const moving = Math.abs(s.vc) > MODEL.moveMin
  const lanes = [
    { x: PISTON.portRingR, lo: pc - half, hi: pc + half, up: true, on: s.vc > 0 },
    { x: -PISTON.portRingR, lo: pc - half, hi: pc + half, up: false, on: s.vc < 0 },
    { x: BASE_VALVE.portRingR, lo: bvMid - bvHalf, hi: bvMid + bvHalf, up: false, on: s.vc > 0 },
    { x: -BASE_VALVE.portRingR, lo: bvMid - bvHalf, hi: bvMid + bvHalf, up: true, on: s.vc < 0 },
  ]
  let k = 0
  for (const lane of lanes)
    for (let i = 0; i < FLOW.perLane; i++) {
      const t = frac(s.phase + i / FLOW.perLane)
      const y = lane.up ? lane.lo + t * (lane.hi - lane.lo) : lane.hi - t * (lane.hi - lane.lo)
      const size = lane.on && moving ? Math.sin(Math.PI * t) : 0
      dummy.position.set(lane.x, y, 0)
      dummy.scale.setScalar(Math.max(1e-4, size))
      dummy.updateMatrix()
      sc.flow.setMatrixAt(k++, dummy.matrix)
    }
  sc.flow.instanceMatrix.needsUpdate = true
}
