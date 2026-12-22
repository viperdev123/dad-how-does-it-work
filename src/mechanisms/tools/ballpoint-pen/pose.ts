// Applies a PenState to the scene graph each frame.
import * as THREE from 'three'
import type { PenScene } from './build'
import { camAngle, clamp, type PenState } from './model'
import { PEN, PHYS, SPRING, TIP, U } from './spec'

const TILT = (PEN.tiltDeg * Math.PI) / 180
const AXIS = new THREE.Vector2(Math.cos(TILT), -Math.sin(TILT))
/** the ball centre in the inner frame (the ball front touches the paper when locked) */
const BALL_LOCKED_X = U(TIP.ballA + PHYS.lockTravel - PEN.frontLockedA)
const BALL_R = U(PHYS.ball.d / 2)
const BASE_X = -BALL_LOCKED_X * Math.cos(TILT)
const BASE_Y = BALL_R + BALL_LOCKED_X * Math.sin(TILT)
const SPRING_REST = SPRING.a1 - SPRING.a0

const FLAT = new THREE.Matrix4().makeScale(0, 0, 0)
const _m = new THREE.Matrix4()
const _s = new THREE.Vector3()
const _q = new THREE.Quaternion()
const _p = new THREE.Vector3()
/** the last ink runs drawn, per scene */
const drawn = new WeakMap<PenScene, string>()

export function posePen(sc: PenScene, s: PenState) {
  // the pen leans on the paper; once the tip is on the paper a harder press pushes the barrel back
  const back = U(Math.max(0, s.p - PHYS.lockTravel))
  sc.pen.rotation.z = -TILT
  sc.pen.position.set(BASE_X - AXIS.x * back, BASE_Y - AXIS.y * back, 0)

  // everything the button pushes travels with it
  for (const r of sc.riders) r.object.position.x = r.restX + U(s.p)

  // the cam turns as well
  sc.cam.rotation.x = camAngle(s)

  // the spring is compressed between the collar (moving) and the nose-cone shoulder (fixed)
  const k = clamp((SPRING_REST - s.p) / SPRING_REST, 0.05, 1)
  sc.spring.scale.x = k
  sc.spring.position.x = U(SPRING.a1) * (1 - k)

  // the ball rolls
  sc.ballSpin.rotation.z = s.ballAngle

  // the paper slides toward −X under the nib; the ink is drawn in the paper's own coordinates
  sc.paper.position.x = -U(s.writePos)
  const sig = s.runs.map((r) => `${r[0].toFixed(2)}:${r[1].toFixed(2)}`).join('|')
  if (sig !== drawn.get(sc)) {
    drawn.set(sc, sig)
    for (let i = s.runs.length; i < PHYS.maxRuns; i++) sc.inkLines.setMatrixAt(i, FLAT)
    s.runs.forEach((r, i) => {
      _p.set(U(r[0]), 0, 0)
      _s.set(Math.max(U(r[1] - r[0]), 1e-4), 1, 1)
      sc.inkLines.setMatrixAt(i, _m.compose(_p, _q.identity(), _s))
    })
    sc.inkLines.instanceMatrix.needsUpdate = true
  }
}
