// Applies a BpState to the scene graph each frame. Surfaces are only rebuilt when their input changed.
import * as THREE from 'three'
import type { BpScene } from './build'
import { fillArm, fillArtery, fillBladder, fillCloth } from './fill'
import { arteryRadii, clamp, clothOuter, graphX, graphY, squeezeOf } from './profile'
import { displayRows, type BpState } from './model'
import { ARTERY, BLOOD, BUTTON, CUFF, DEVICE, GRAPH, PHYS, PUMP, SENSOR, VALVE } from './spec'

const dummy = new THREE.Object3D()

export function createPoser(sc: BpScene) {
  let lastP = NaN
  let lastOpen = NaN
  let lastPulse = NaN
  let lastBeats = -1
  let lastLast = NaN
  const plungerBase = sc.plunger.position.x
  const [ax0, ax1] = ARTERY.x
  const aLen = ax1 - ax0
  const ribbonPos = sc.ribbon.getAttribute('position') as THREE.BufferAttribute

  function body(s: BpState) {
    if (!(Math.abs(s.pBase - lastP) > 0.02) && lastP === lastP) return
    lastP = s.pBase
    fillArm(sc.arm, s.pBase)
    fillBladder(sc.bladder, s.pBase)
    fillCloth(sc.cloth, s.pBase)
    // the connector's foot follows the swelling cloth, its top stays put
    const foot = clothOuter(CUFF.port.x, s.pBase) - 0.05
    const top = CUFF.port.topY - CUFF.port.collarLen
    sc.stub.scale.y = Math.max(0.01, top - foot)
    sc.stub.position.y = foot + (top - foot) / 2
  }

  function artery(s: BpState) {
    const pulse = clamp((s.pa - s.dbp) / Math.max(1, s.sbp - s.dbp), 0, 1)
    if (
      Math.abs(s.open - lastOpen) > 1e-3 ||
      Math.abs(pulse - lastPulse) > 1e-3 ||
      lastOpen !== lastOpen
    ) {
      lastOpen = s.open
      lastPulse = pulse
      fillArtery(sc.artery, s.open, pulse)
    }
    // blood cells ride along the artery and follow its radius
    const m = sc.blood.mesh
    for (let i = 0; i < BLOOD.count; i++) {
      const x = ax0 + ((sc.blood.s0[i] * aLen + s.flowPos) % aLen)
      const { ry, rz } = arteryRadii(x, s.open, pulse)
      const sway = BLOOD.sway * s.turb * Math.sin(s.flowPos * 6 + i * 1.7)
      const c = Math.cos(sc.blood.ang[i])
      const sn = Math.sin(sc.blood.ang[i])
      dummy.position.set(
        x,
        ARTERY.y + clamp(sc.blood.rho[i] * c + sway, -0.9, 0.9) * ry,
        sc.blood.rho[i] * sn * rz,
      )
      const k = clamp(ry / (BLOOD.r * 2.4), 0.02, 1)
      dummy.scale.set(1, k, 1)
      dummy.rotation.set(0, 0, 0)
      dummy.updateMatrix()
      m.setMatrixAt(i, dummy.matrix)
    }
    m.instanceMatrix.needsUpdate = true
  }

  function machine(s: BpState) {
    sc.crank.rotation.z = s.crank
    sc.dome.scale.z = 1 + PUMP.domeBreath * s.pump * Math.sin(s.crank)
    sc.plunger.position.x = plungerBase + VALVE.stroke * clamp(s.valve, 0, 1)
    const swell = 1 + SENSOR.swell * squeezeOf(s.pBase)
    sc.sensorDome.scale.set(1, swell, 1)
    sc.button.position.z = s.armed ? -BUTTON.press : 0
    sc.digits.set(displayRows(s))
  }

  function graph(s: BpState) {
    const n = s.beatsA.length
    const lastA = n ? s.beatsA[n - 1] : 0
    if (n !== lastBeats || lastA !== lastLast) {
      lastBeats = n
      lastLast = lastA
      const gy0 = GRAPH.y[0]
      for (let i = 0; i < DEVICE.maxBeats; i++) {
        if (i < n) {
          dummy.position.set(graphX(s.beatsP[i]), gy0, GRAPH.z)
          dummy.scale.set(1, Math.max(0.0001, graphY(s.beatsA[i]) - gy0), 1)
        } else {
          dummy.position.set(0, gy0, GRAPH.z)
          dummy.scale.set(0.0001, 0.0001, 0.0001)
        }
        dummy.rotation.set(0, 0, 0)
        dummy.updateMatrix()
        sc.bars.setMatrixAt(i, dummy.matrix)
      }
      sc.bars.instanceMatrix.needsUpdate = true

      // ribbon through the bar tops
      const hy = GRAPH.ribbon.h / 2
      const hz = GRAPH.ribbon.d / 2
      for (let i = 0; i < n; i++) {
        const x = graphX(s.beatsP[i])
        const y = graphY(s.beatsA[i])
        const z = GRAPH.z
        ribbonPos.setXYZ(i * 4, x, y + hy, z - hz)
        ribbonPos.setXYZ(i * 4 + 1, x, y + hy, z + hz)
        ribbonPos.setXYZ(i * 4 + 2, x, y - hy, z + hz)
        ribbonPos.setXYZ(i * 4 + 3, x, y - hy, z - hz)
      }
      ribbonPos.needsUpdate = true
      sc.ribbon.setDrawRange(0, Math.max(0, n - 1) * 24)
      sc.ribbon.computeVertexNormals()

      // the 55% and 75% lines of the highest pulse so far
      const top = n ? Math.max(...s.beatsA) : 0
      const show = top >= DEVICE.minAmp
      sc.thrSys.visible = show
      sc.thrDia.visible = show
      if (show) {
        sc.thrSys.position.y = graphY(PHYS.ratioSys * top)
        sc.thrDia.position.y = graphY(PHYS.ratioDia * top)
      }
    }
    sc.cursor.visible = s.phase === 'inflate' || s.phase === 'hold' || s.phase === 'deflate'
    sc.cursor.position.x = graphX(s.pBase)

    const r = s.finished ? s.result : null
    for (const [key, v] of [
      ['sys', r?.sys],
      ['map', r?.map],
      ['dia', r?.dia],
    ] as const) {
      const mk = sc.markers[key]
      mk.visible = v !== undefined
      if (v !== undefined) mk.position.x = graphX(v)
    }
  }

  return {
    update(s: BpState) {
      body(s)
      artery(s)
      machine(s)
      graph(s)
    },
    /** forget cached values after a state jump */
    invalidate() {
      lastP = NaN
      lastOpen = NaN
      lastBeats = -1
      lastLast = NaN
    },
  }
}
