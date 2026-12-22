// Applies a CvtState to the scene graph each frame (docs/mechanisms/scooter-cvt.md §4).
import * as THREE from 'three'
import { meshAngle } from '@/kit'
import type { CvtScene } from './build'
import { DERIVED } from './build'
import {
  beltAt,
  beltGeom,
  driveBeltY,
  drivenBeltY,
  TAN_FACE,
  driveSlideOffset,
  drivenSlideOffset,
  newBeltPoint,
  rollerRadius,
  shoeExtension,
  snapshot,
  type CvtState,
} from './model'
import { BELT, GEARS, LAYOUT, ROLLER, S, SHOE_TRAVEL } from './spec'
const p = newBeltPoint()
const o = new THREE.Object3D()

/** local (y, z) of a gear centre: local Y points to world −X */
const loc = (c: [number, number]): [number, number] => [-c[0], c[1]]

export function poseCvt(sc: CvtScene, s: CvtState) {
  const k = snapshot(s)
  sc.drive.spin.rotation.x = s.angleCrank
  sc.driven.spin.rotation.x = s.angleDriven
  sc.shaft.spin.rotation.x = s.angleShaft

  // drive pulley: the sliding face closes, the rollers climb the ramp
  const dSlide = driveSlideOffset(k.rDrive)
  sc.driveSliding.position.x = dSlide * S
  const rho = rollerRadius(s.shift)
  const yRoller = DERIVED.rollerY0 + (dSlide - DERIVED.driveSlide0)
  for (let i = 0; i < ROLLER.count; i++) {
    const b = (i / ROLLER.count) * Math.PI * 2
    o.rotation.set(b, 0, 0)
    o.position.set(yRoller * S, rho * S * Math.cos(b), rho * S * Math.sin(b))
    o.updateMatrix()
    sc.rollers.setMatrixAt(i, o.matrix)
  }
  sc.rollers.instanceMatrix.needsUpdate = true

  // driven pulley: the spring pushes the face closed, the cam sleeve turns as it slides
  const vSlide = drivenSlideOffset(k.rDriven)
  sc.drivenSliding.position.x = vSlide * S
  sc.sleeve.position.x = vSlide * S
  sc.sleeve.rotation.x = (vSlide - DERIVED.drivenSlide0) / DERIVED.camK
  const seatTop = vSlide + DERIVED.backDriven
  const seatBottom = LAYOUT.retainerY
  sc.spring.position.x = seatBottom * S
  sc.spring.scale.x = (seatTop - seatBottom) / sc.springBase

  // clutch shoes move out against their springs
  const ext = SHOE_TRAVEL * shoeExtension(k.omegaShoe)
  for (const g of sc.shoes) for (const m of g.children) m.position.y = ext * S
  const ringR = LAYOUT.liningIn + LAYOUT.springRing.wire + 0.3
  const sr = (ringR + ext) / ringR
  sc.clutchSpring.scale.set(1, sr, sr)

  // reduction gears mesh through the kit's tooth-phase function
  const A = loc(sc.gearPos.a)
  const B = loc(sc.gearPos.b)
  const Wp = loc(sc.gearPos.w)
  const a2 = meshAngle(s.angleShaft, GEARS.z1, A, GEARS.z2, B)
  const a4 = meshAngle(a2, GEARS.z3, B, GEARS.z4, Wp)
  sc.counter.spin.rotation.x = a2
  sc.wheel.spin.rotation.x = a4

  poseBelt(sc, s, k.rDrive, k.rDriven)
}

function poseBelt(sc: CvtScene, s: CvtState, r1: number, r2: number) {
  const g = beltGeom(r1, r2)
  const { geo, cogs, samples: N } = sc.belt
  const pos = geo.getAttribute('position') as THREE.BufferAttribute
  const yd = driveBeltY(r1)
  const yv = drivenBeltY(r2)
  const T = BELT.thick
  const wo = BELT.width / 2 + (TAN_FACE * T) / 2
  const wi = BELT.width / 2 - (TAN_FACE * T) / 2
  const yAt = (seg: number, u: number) =>
    seg === 0 ? yd : seg === 2 ? yv : seg === 1 ? yd + (yv - yd) * u : yv + (yd - yv) * u
  const corner = [
    [T / 2, wo],
    [T / 2, -wo],
    [-T / 2, -wi],
    [-T / 2, wi],
  ]
  for (let i = 0; i < N; i++) {
    beltAt(g, (i / N) * g.length, p)
    const yc = yAt(p.seg, p.u)
    for (let fc = 0; fc < 4; fc++) {
      for (let e = 0; e < 2; e++) {
        const [off, w] = corner[(fc + e) % 4]
        const v = 8 * i + 2 * fc + e
        pos.setXYZ(v, (p.x + p.nx * off) * S, (yc + w) * S, (p.z + p.nz * off) * S)
      }
    }
  }
  pos.needsUpdate = true
  geo.computeVertexNormals()

  // cogs on the inside of the belt, running with it
  const n = BELT.cogs
  for (let i = 0; i < n; i++) {
    beltAt(g, (i / n) * g.length - s.beltRun, p)
    const r = T / 2 + BELT.cogH / 2 - 0.4
    o.position.set((p.x - p.nx * r) * S, yAt(p.seg, p.u) * S, (p.z - p.nz * r) * S)
    o.rotation.set(0, Math.atan2(-p.tz, p.tx), 0)
    o.updateMatrix()
    cogs.setMatrixAt(i, o.matrix)
  }
  cogs.instanceMatrix.needsUpdate = true
}
