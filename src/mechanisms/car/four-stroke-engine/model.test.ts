import { describe, expect, it } from 'vitest'
import {
  advance,
  bar,
  camAngle,
  createState,
  crankPin,
  dadKey,
  displacementM3,
  EVC,
  EVO,
  flowSet,
  gasLook,
  gasTemp,
  gasTorque,
  imep,
  indicatedWork,
  IVC,
  IVO,
  meanTorque,
  pinY,
  pistonDrop,
  powerKw,
  pressure,
  rodAngle,
  setScene,
  sparkOn,
  strokeId,
  strokeIndex,
  valveCentre,
  valveLift,
  volume,
  volumeM3,
  wrap720,
} from './model'
import {
  AREA,
  CAM,
  CAM_PULLEY_R,
  BELT,
  CLEARANCE_VOL,
  CRANK_PULLEY_R,
  DISPLACEMENT,
  ENGINE,
  GAS,
  MODEL,
  STROKE,
  TIMING,
} from './spec'

const peak = (thr: number, fired: boolean) => {
  let best = 0
  let at = 0
  for (let a = 0; a < 720; a += 0.5) {
    const p = pressure(a, thr, fired)
    if (p > best) {
      best = p
      at = a
    }
  }
  return { p: best, at }
}

describe('crank, rod and piston kinematics', () => {
  it('the piston is at the top at 0° and the bottom at 180°, one stroke = 2 × crank radius', () => {
    expect(pistonDrop(0)).toBeCloseTo(0, 12)
    expect(pistonDrop(180)).toBeCloseTo(STROKE, 12)
    expect(pistonDrop(360)).toBeCloseTo(0, 12)
    expect(pinY(0) - pinY(180)).toBeCloseTo(2 * ENGINE.crankR, 12)
  })

  it('the rod keeps its length: the distance from the crank pin to the piston pin is constant', () => {
    for (let a = 0; a < 720; a += 7) {
      const [px, py] = crankPin(a)
      expect(Math.hypot(px, pinY(a) - py)).toBeCloseTo(ENGINE.rodLen, 9)
    }
  })

  it('the rod angle is zero at both dead centres and never more than asin(r/l)', () => {
    expect(rodAngle(0)).toBeCloseTo(0, 12)
    expect(rodAngle(180)).toBeCloseTo(0, 12)
    const limit = Math.asin(ENGINE.crankR / ENGINE.rodLen)
    for (let a = 0; a < 360; a += 3)
      expect(Math.abs(rodAngle(a))).toBeLessThanOrEqual(limit + 1e-12)
    expect(rodAngle(90)).toBeCloseTo(limit, 12)
  })

  it('the piston is slower near the bottom than the top is quick: it is past half stroke at 90°', () => {
    // with a finite rod the piston has moved more than half the stroke when the crank is at 90°
    expect(pistonDrop(90)).toBeGreaterThan(STROKE / 2)
  })

  it('the crank turns clockwise: the pin goes from the top towards +x', () => {
    expect(crankPin(0)[0]).toBeCloseTo(0, 12)
    expect(crankPin(90)[0]).toBeCloseTo(ENGINE.crankR, 12)
    expect(crankPin(180)[1]).toBeCloseTo(-ENGINE.crankR, 12)
  })
})

describe('cylinder volume', () => {
  it('compression ratio = (Vc + Vd) / Vc', () => {
    expect(volume(0)).toBeCloseTo(CLEARANCE_VOL, 12)
    expect(volume(180) / volume(0)).toBeCloseTo(ENGINE.compressionRatio, 10)
    expect(volume(180) - volume(0)).toBeCloseTo(DISPLACEMENT, 10)
    expect(DISPLACEMENT).toBeCloseTo(AREA * STROKE, 12)
  })

  it('the displacement is about 442 cm³ for an 80 × 88 mm cylinder', () => {
    expect(displacementM3() * 1e6).toBeCloseTo(442.4, 0)
    expect(volumeM3(180) * 1e6).toBeCloseTo(491.6, 0)
  })
})

describe('strokes', () => {
  it('four strokes of 180° make the 720° cycle', () => {
    expect(strokeId(0)).toBe('intake')
    expect(strokeId(179.9)).toBe('intake')
    expect(strokeId(180)).toBe('compression')
    expect(strokeId(359.9)).toBe('compression')
    expect(strokeId(360)).toBe('power')
    expect(strokeId(540)).toBe('exhaust')
    expect(strokeId(719.9)).toBe('exhaust')
    expect(strokeId(720)).toBe('intake')
    expect(strokeIndex(-1)).toBe(3)
  })
})

describe('valve timing and the camshaft', () => {
  const lifts = (v: 'intake' | 'exhaust') =>
    Array.from({ length: 720 }, (_, a) => valveLift(v, a + 0.5))

  it('the intake valve is open from 10° before TDC to 40° after BDC, and only then', () => {
    expect(IVO).toBe(710)
    expect(IVC).toBe(220)
    expect(valveLift('intake', 700)).toBe(0)
    expect(valveLift('intake', 712)).toBeGreaterThan(0)
    expect(valveLift('intake', 100)).toBeGreaterThan(0)
    expect(valveLift('intake', 218)).toBeGreaterThan(0)
    expect(valveLift('intake', 222)).toBe(0)
    for (let a = 222; a < 710; a += 2) expect(valveLift('intake', a)).toBe(0)
  })

  it('the exhaust valve is open from 40° before BDC to 10° after TDC, and only then', () => {
    expect(EVO).toBe(500)
    expect(EVC).toBe(10)
    expect(valveLift('exhaust', 498)).toBe(0)
    expect(valveLift('exhaust', 502)).toBeGreaterThan(0)
    expect(valveLift('exhaust', 718)).toBeGreaterThan(0)
    expect(valveLift('exhaust', 8)).toBeGreaterThan(0)
    expect(valveLift('exhaust', 12)).toBe(0)
    for (let a = 12; a < 498; a += 2) expect(valveLift('exhaust', a)).toBe(0)
  })

  it('both valves are shut through compression and the burn', () => {
    for (let a = 230; a <= 490; a += 2) {
      expect(valveLift('intake', a)).toBe(0)
      expect(valveLift('exhaust', a)).toBe(0)
    }
  })

  it('each valve peaks at the cam lift, in the middle of its window', () => {
    expect(valveCentre('intake')).toBe(825)
    expect(valveCentre('exhaust')).toBe(615)
    expect(valveLift('intake', 825)).toBeCloseTo(CAM.lift, 12)
    expect(valveLift('exhaust', 615)).toBeCloseTo(CAM.lift, 12)
    for (const v of ['intake', 'exhaust'] as const)
      expect(Math.max(...lifts(v))).toBeLessThanOrEqual(CAM.lift + 1e-9)
  })

  it('the open window is the specified 230° of crank angle', () => {
    for (const v of ['intake', 'exhaust'] as const) {
      const open = lifts(v).filter((l) => l > 0).length
      expect(Math.abs(open - TIMING[v].duration)).toBeLessThanOrEqual(1)
    }
  })

  it('there is a short overlap at TDC where both are open, and the lift there is tiny', () => {
    expect(valveLift('intake', 715)).toBeGreaterThan(0)
    expect(valveLift('exhaust', 715)).toBeGreaterThan(0)
    expect(valveLift('intake', 715)).toBeLessThan(CAM.lift * 0.1)
  })

  it('the camshaft turns at half the crank speed', () => {
    expect(camAngle(0)).toBe(0)
    expect(camAngle(360)).toBe(180)
    expect(camAngle(720)).toBe(0)
    expect(camAngle(100) * 2).toBeCloseTo(100, 12)
  })

  it('the valve is always shut at 720° after the same angle: the cycle repeats', () => {
    for (let a = 0; a < 720; a += 13) {
      expect(valveLift('intake', a + 720)).toBeCloseTo(valveLift('intake', a), 12)
      expect(valveLift('exhaust', a)).toBeCloseTo(valveLift('exhaust', wrap720(a)), 12)
    }
  })
})

describe('timing belt ratio', () => {
  it('the cam wheel has twice the teeth and twice the radius', () => {
    expect(BELT.camTeeth / BELT.crankTeeth).toBe(2)
    expect(CAM_PULLEY_R / CRANK_PULLEY_R).toBeCloseTo(2, 12)
  })
  it('the belt moves the same distance at both wheels: ω·R is equal', () => {
    for (const a of [10, 90, 300]) {
      const crankTurn = (a * Math.PI) / 180
      const camTurn = (camAngle(a) * Math.PI) / 180
      expect(crankTurn * CRANK_PULLEY_R).toBeCloseTo(camTurn * CAM_PULLEY_R, 12)
    }
  })
})

describe('gas pressure (ideal gas model)', () => {
  it('during compression it follows p·V^γ = constant (motored, no heat)', () => {
    const pm = pressure(IVC, 100, false)
    for (const a of [250, 300, 340, 360]) {
      const exact = pm * (volume(IVC) / volume(a)) ** GAS.gamma
      expect(pressure(a, 100, false) / exact).toBeCloseTo(1, 3)
    }
  })

  it('the motored curve is symmetric about TDC and reaches 10–20 bar at full throttle', () => {
    for (const d of [10, 40, 90]) {
      expect(pressure(360 - d, 100, false) / pressure(360 + d, 100, false)).toBeCloseTo(1, 2)
    }
    const top = bar(pressure(360, 100, false))
    expect(top).toBeGreaterThan(10)
    expect(top).toBeLessThan(20)
  })

  it('firing: the peak is 35–70 bar, a few degrees after TDC, and far above the motored peak', () => {
    const f = peak(100, true)
    expect(bar(f.p)).toBeGreaterThan(35)
    expect(bar(f.p)).toBeLessThan(70)
    expect(f.at).toBeGreaterThan(365)
    expect(f.at).toBeLessThan(385)
    expect(f.p).toBeGreaterThan(2.5 * pressure(360, 100, false))
  })

  it('with the throttle shut the pressures are much lower, in proportion to the intake pressure', () => {
    const full = peak(100, true).p
    const shut = peak(0, true).p
    expect(shut / full).toBeCloseTo(GAS.mapIdle, 1)
  })

  it('the intake stroke sits near the manifold pressure and the exhaust near the back pressure', () => {
    expect(pressure(90, 100, true)).toBeGreaterThan(0.88 * GAS.pAtm)
    expect(pressure(90, 100, true)).toBeLessThan(GAS.pAtm)
    expect(pressure(90, 0, true)).toBeCloseTo(GAS.pAtm * GAS.mapIdle * 0.92, -3)
    expect(pressure(620, 100, true)).toBeCloseTo(GAS.pExhaust, -2)
  })

  it('the pressure is continuous over the whole cycle (no jumps bigger than a few percent per degree of the range)', () => {
    let prev = pressure(0, 100, true)
    for (let a = 0.5; a <= 720; a += 0.5) {
      const p = pressure(a, 100, true)
      expect(Math.abs(p - prev)).toBeLessThan(0.12 * 50e5)
      prev = p
    }
    expect(pressure(719.999, 100, true)).toBeCloseTo(pressure(0, 100, true), -3)
  })

  it('the exhaust valve opening lets the pressure drop away', () => {
    expect(pressure(EVO + 80, 100, true)).toBeLessThan(1.1 * GAS.pExhaust)
    expect(pressure(EVO + 80, 100, true)).toBeGreaterThanOrEqual(GAS.pExhaust)
  })

  it('ideal gas law: temperature rises on compression and the intake charge starts at the intake temperature', () => {
    expect(gasTemp(IVC, 100, false)).toBeCloseTo(GAS.tIntake, 6)
    expect(gasTemp(360, 100, false)).toBeGreaterThan(550)
    expect(gasTemp(360, 100, false)).toBeLessThan(750)
    const hot = Math.max(...Array.from({ length: 720 }, (_, a) => gasTemp(a, 100, true)))
    expect(hot).toBeGreaterThan(1800)
    expect(hot).toBeLessThan(2600)
    // p·V = nRT holds at every closed angle
    const nr = (pressure(IVC, 80, true) * volumeM3(IVC)) / GAS.tIntake
    for (const a of [260, 340, 380, 450]) {
      expect(pressure(a, 80, true) * volumeM3(a)).toBeCloseTo(nr * gasTemp(a, 80, true), 3)
    }
  })
})

describe('work, torque and power', () => {
  it('the mean pressure on the piston is 7–10 bar at full throttle (gasoline engine)', () => {
    const p = imep(100, true) / 1e5
    expect(p).toBeGreaterThan(7)
    expect(p).toBeLessThan(10)
  })

  it('without a spark there is no net work: pumping and friction only', () => {
    expect(imep(100, false)).toBeLessThanOrEqual(0)
    expect(meanTorque(100, false)).toBeLessThan(0)
  })

  it('the mean torque equals the average of the instantaneous gas torque (the rod geometry is consistent)', () => {
    for (const thr of [30, 100]) {
      let sum = 0
      const n = 720 * 4
      for (let i = 0; i < n; i++) sum += gasTorque((i + 0.5) / 4, thr, true)
      const mean = sum / n
      expect(mean).toBeCloseTo(indicatedWork(thr, true) / (4 * Math.PI), 0)
    }
  })

  it('power = torque × speed, and more throttle gives more of both', () => {
    const t = meanTorque(100, true)
    expect(powerKw(3000, 100, true)).toBeCloseTo((t * ((3000 * 2 * Math.PI) / 60)) / 1000, 9)
    expect(meanTorque(100, true)).toBeGreaterThan(meanTorque(50, true))
    expect(meanTorque(50, true)).toBeGreaterThan(meanTorque(10, true))
    expect(powerKw(4000, 100, true)).toBeGreaterThan(8)
    expect(powerKw(4000, 100, true)).toBeLessThan(15)
  })

  it('the gas torque pulses: it is big in the power stroke and small or negative elsewhere', () => {
    expect(gasTorque(400, 100, true)).toBeGreaterThan(100)
    expect(gasTorque(100, 100, true)).toBeLessThan(5)
    expect(gasTorque(250, 100, true)).toBeLessThan(0)
  })
})

describe('burn, spark and the look of the gas', () => {
  it('the spark fires 25° before TDC of the power stroke, only with ignition on', () => {
    expect(sparkOn(334, true)).toBe(false)
    expect(sparkOn(336, true)).toBe(true)
    expect(sparkOn(336, false)).toBe(false)
    expect(sparkOn(340 + TIMING.sparkDur, true)).toBe(false)
  })

  it('the gas is fresh before the spark, burning after it, and grey in the exhaust', () => {
    expect(gasLook(300, 100, true).burnt).toBe(0)
    expect(gasLook(380, 100, true).burnt).toBeGreaterThan(0.9)
    expect(gasLook(380, 100, true).glow).toBeGreaterThan(0.5)
    expect(gasLook(620, 100, true).glow).toBeLessThan(0.05)
    expect(gasLook(620, 100, true).burnt).toBe(1)
    expect(gasLook(100, 100, true).burnt).toBe(0)
    expect(gasLook(380, 100, false)).toEqual({ burnt: 0, glow: 0 })
  })
})

describe('running and stepping', () => {
  const at = (angle: number, extra: Partial<Parameters<typeof setScene>[1]> = {}) => {
    const s = createState()
    setScene(s, { angle, rpm: 1200, ...extra })
    return s
  }

  it('run mode turns at rpm × 6 × visualFactor degrees per second and wraps at 720°', () => {
    const s = at(0)
    advance(s, 1)
    expect(s.angle).toBeCloseTo(1200 * 6 * MODEL.visualFactor, 6)
    const w = at(700)
    advance(w, 0.2)
    expect(w.angle).toBeCloseTo(wrap720(700 + 0.2 * 1200 * 6 * MODEL.visualFactor), 6)
    expect(w.angle).toBeLessThan(720)
  })

  it('advance(dt) equals many small steps', () => {
    const a = at(10)
    const b = at(10)
    advance(a, 0.5)
    for (let i = 0; i < 50; i++) advance(b, 0.01)
    expect(a.angle).toBeCloseTo(b.angle, 6)
  })

  it('step mode plays to the end of the stroke and holds there exactly', () => {
    const s = at(25, { mode: 'step' })
    expect(s.stepLeft).toBe(155)
    advance(s, 10)
    expect(s.angle).toBe(180)
    expect(s.stepLeft).toBe(0)
    advance(s, 10)
    expect(s.angle).toBe(180)
  })

  it('pressing "next" plays the next stroke and stops at its end', () => {
    const s = at(180, { mode: 'step' })
    expect(s.stepLeft).toBe(0)
    s.next = true
    advance(s, 0.01)
    s.next = false
    advance(s, 20)
    expect(s.angle).toBe(360)
    expect(strokeId(s.angle)).toBe('power')
    // holding the button down counts once
    s.next = true
    advance(s, 20)
    expect(s.angle).toBe(540)
  })

  it('switching to step mode by the control finishes the current stroke first', () => {
    const s = at(100)
    s.mode = 'step'
    advance(s, 20)
    expect(s.angle).toBe(180)
  })

  it('"next" while running switches to stroke mode and stops at the next boundary', () => {
    const s = at(100)
    s.next = true
    advance(s, 20)
    expect(s.mode).toBe('step')
    expect(s.angle).toBe(180)
  })

  it('setScene clamps the settings and can start a one-stroke play', () => {
    const s = createState()
    setScene(s, { rpm: 99999, throttle: 150, mode: 'step', angle: 320, stepLeft: 220 })
    expect(s.rpm).toBe(MODEL.rpmMax)
    expect(s.throttle).toBe(100)
    advance(s, 30)
    expect(s.angle).toBe(540)
  })
})

describe('power flow and dad lines', () => {
  it('lights the intake path in the intake stroke, the power path in the power stroke, the exhaust path in the exhaust stroke', () => {
    const s = createState()
    setScene(s, { angle: 100 })
    expect(flowSet(s).has('intake')).toBe(true)
    expect(flowSet(s).has('exhaust')).toBe(false)
    setScene(s, { angle: 420 })
    expect([...flowSet(s)]).toEqual(['power'])
    setScene(s, { angle: 600 })
    expect(flowSet(s).has('exhaust')).toBe(true)
    setScene(s, { angle: 420, ignition: false })
    expect(flowSet(s).has('power')).toBe(false)
  })

  it('dad says something for each stroke and for a misfire', () => {
    const s = createState()
    setScene(s, { angle: 50 })
    expect(dadKey(s)).toBe('intake')
    setScene(s, { angle: 400, ignition: false })
    expect(dadKey(s)).toBe('misfire')
  })
})
