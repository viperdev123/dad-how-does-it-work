import { describe, expect, it } from 'vitest'
import {
  advance,
  clothCount,
  clothPosition,
  createState,
  criticalRpm,
  dadKey,
  drumRpm,
  equilibriumW,
  flowSet,
  gForce,
  gOf,
  heatCap,
  level,
  levelAt,
  motorRpm,
  naturalOmega,
  pressurePa,
  radToRpm,
  rpmToRad,
  setScene,
  step,
  targetLevel,
  timeLeft,
  visRate,
  volumeAt,
  wobbleAt,
  type WasherState,
} from './model'
import { CLOTH, DRUM, MODEL, PHYS, PROGRAMS, PULLEY, RATIO, SPIN, TUB, WOBBLE } from './spec'

const run = (s: WasherState, seconds: number, each?: (s: WasherState) => void) => {
  const n = Math.round(seconds / 0.1)
  for (let i = 0; i < n; i++) {
    step(s, 0.1)
    each?.(s)
  }
}
/** run until a phase is reached (or give up) and return the seconds it took */
const until = (s: WasherState, cond: (s: WasherState) => boolean, max = 6000) => {
  let t = 0
  while (!cond(s) && t < max) {
    step(s, 0.1)
    t += 0.1
  }
  return t
}
const started = (p: Parameters<typeof setScene>[1] = {}) => {
  const s = createState()
  s.running = true
  setScene(s, p)
  return s
}

describe('pulleys and the scene agree', () => {
  it('the ratio is the radius of the drum pulley over the motor pulley', () => {
    expect(RATIO).toBe(PULLEY.drumMm / PULLEY.motorMm)
    expect(RATIO).toBe(8)
  })

  it('the motor turns 8 times as fast as the drum', () => {
    const s = createState()
    s.omega = rpmToRad(52)
    expect(drumRpm(s)).toBeCloseTo(52, 9)
    expect(motorRpm(s)).toBeCloseTo(52 * 8, 9)
    s.omega = rpmToRad(1400)
    expect(motorRpm(s)).toBeCloseTo(MODEL.motorMaxRpm, 6)
  })

  it('physical radii match the scene (1 unit = 100 mm)', () => {
    expect(PHYS.drumR * 10).toBeCloseTo(DRUM.rIn, 9)
    expect(PHYS.tubR * 10).toBeCloseTo(TUB.rOut - TUB.wall, 9)
  })
})

describe('g-force at the drum wall', () => {
  it('is ω²r / g', () => {
    const w = rpmToRad(1000)
    expect(gOf(w)).toBeCloseTo((w * w * PHYS.drumR) / PHYS.g, 9)
    expect(gOf(0)).toBe(0)
  })

  it('is exactly 1 g at the critical speed, about 59 rpm', () => {
    const c = criticalRpm()
    expect(c).toBeGreaterThan(58)
    expect(c).toBeLessThan(59.2)
    expect(gOf(rpmToRad(c))).toBeCloseTo(1, 9)
    expect(radToRpm(rpmToRad(123))).toBeCloseTo(123, 9)
  })

  it('stays under 1 g in every washing program and goes far over at spin speed', () => {
    for (const id of ['cotton', 'delicate'] as const)
      expect(gOf(rpmToRad(PROGRAMS[id].tumbleRpm))).toBeLessThan(1)
    expect(gOf(rpmToRad(1000))).toBeGreaterThan(250)
    expect(gOf(rpmToRad(1400))).toBeGreaterThan(500)
    // it grows with the square of the speed
    expect(gOf(rpmToRad(1000)) / gOf(rpmToRad(500))).toBeCloseTo(4, 9)
  })

  it('the cloth sticks exactly when g reaches 1', () => {
    const below = started({ phase: 'wash', rpm: criticalRpm() - 3, level: 0.1, w: 1.2 })
    const above = started({ phase: 'wash', rpm: criticalRpm() + 3, level: 0.1, w: 1.2 })
    expect(below.stick).toBe(0)
    expect(above.stick).toBe(1)
    expect(gForce(below)).toBeLessThan(1)
    expect(gForce(above)).toBeGreaterThan(1)
  })
})

describe('water level', () => {
  it('volume rises with level and the inverse recovers it', () => {
    let last = 0
    for (let h = 0.01; h < 0.5; h += 0.01) {
      const v = volumeAt(h)
      expect(v).toBeGreaterThan(last)
      last = v
      expect(levelAt(v)).toBeCloseTo(h, 5)
    }
    expect(volumeAt(0)).toBe(0)
    expect(levelAt(0)).toBe(0)
  })

  it('matches a cylinder: half full is half the volume, and 13 cm is about 18 litres', () => {
    const full = Math.PI * PHYS.tubR ** 2 * PHYS.tubLen * 1000
    expect(volumeAt(PHYS.tubR)).toBeCloseTo(full / 2, 6)
    expect(volumeAt(2 * PHYS.tubR)).toBeCloseTo(full, 6)
    expect(volumeAt(0.13)).toBeGreaterThan(17)
    expect(volumeAt(0.13)).toBeLessThan(18.5)
  })

  it('pressure is ρ g h, and the target level rises with the load', () => {
    expect(pressurePa(0.13)).toBeCloseTo(1275.3, 1)
    expect(pressurePa(0)).toBe(0)
    let last = 0
    for (let kg = 1; kg <= MODEL.loadMax; kg++) {
      expect(targetLevel(kg)).toBeGreaterThan(last)
      last = targetLevel(kg)
    }
    expect(last).toBeLessThan(2 * PHYS.tubR)
  })
})

describe('phase machine', () => {
  it('goes through fill, wash, drain, spin and then stops by itself', () => {
    const s = started({ program: 'delicate', loadKg: 2 })
    const seen: string[] = []
    let bell = 0
    run(s, 4000, (st) => {
      if (seen[seen.length - 1] !== st.phase) seen.push(st.phase)
      bell = Math.max(bell, st.ding)
    })
    expect(seen).toEqual(['fill', 'wash', 'drain', 'spin', 'done'])
    expect(s.running).toBe(false)
    expect(s.omega).toBeCloseTo(0, 2)
    expect(s.waterL).toBeLessThan(PHYS.emptyL + 1e-6)
    expect(bell).toBeGreaterThan(0.9)
  })

  it('spin only skips fill and wash (and the drain is over at once with an empty tub)', () => {
    const s = started({ program: 'spin' })
    const seen: string[] = []
    run(s, 2000, (st) => {
      if (seen[seen.length - 1] !== st.phase) seen.push(st.phase)
    })
    expect(seen).toEqual(['spin', 'done'])
  })

  it('pausing freezes the phase and the timers, and starting again carries on', () => {
    const s = started({ program: 'cotton' })
    run(s, 300)
    expect(s.phase).toBe('wash')
    const t = s.phaseTime
    s.running = false
    run(s, 60)
    expect(s.phase).toBe('wash')
    expect(s.phaseTime).toBe(t)
    expect(s.valve).toBe(false)
    expect(s.heater).toBe(false)
    expect(drumRpm(s)).toBeLessThan(0.5)
    expect(dadKey(s)).toBe('paused')
    s.running = true
    run(s, 20)
    expect(s.phase).toBe('wash')
    expect(s.phaseTime).toBeGreaterThan(t)
  })

  it('the wash reverses the drum and never exceeds its speed', () => {
    const s = started({ phase: 'wash', level: 0.12, w: 1.2, tempC: 40 })
    let plus = false
    let minus = false
    let top = 0
    run(s, 200, (st) => {
      if (st.omega > 1) plus = true
      if (st.omega < -1) minus = true
      top = Math.max(top, drumRpm(st))
    })
    expect(plus && minus).toBe(true)
    expect(top).toBeLessThanOrEqual(PROGRAMS.cotton.tumbleRpm + 0.01)
    expect(top).toBeGreaterThan(PROGRAMS.cotton.tumbleRpm - 1)
  })

  it('changing the program in the middle starts that program from its first phase', () => {
    const s = started({ program: 'cotton' })
    run(s, 400)
    expect(s.phase).toBe('wash')
    s.program = 'spin'
    run(s, 1)
    expect(s.phase).toBe('drain')
  })

  it('the spin schedule spreads the cloth, ramps, holds and brakes', () => {
    const s = started({ phase: 'drain', program: 'spin', spinRpm: 1000, w: 1.2 })
    const stages: string[] = []
    run(s, 2500, (st) => {
      if (st.phase === 'spin' && stages[stages.length - 1] !== st.spinStage)
        stages.push(st.spinStage)
    })
    expect(stages).toEqual(['dist', 'ramp', 'hold', 'brake'])
  })

  it('the program caps the spin speed', () => {
    const s = started({ program: 'delicate', spinRpm: 1400, phase: 'spin', rpm: 100, w: 1 })
    let top = 0
    run(s, 800, (st) => (top = Math.max(top, drumRpm(st))))
    expect(top).toBeLessThanOrEqual(PROGRAMS.delicate.spinMax + 5)
    expect(top).toBeGreaterThan(PROGRAMS.delicate.spinMax - 20)
  })
})

describe('filling and draining', () => {
  it('opens the valve until the pressure switch is satisfied, then goes on to wash', () => {
    const s = started({ program: 'cotton', loadKg: 4 })
    const t = until(s, (st) => st.phase === 'wash')
    expect(t).toBeGreaterThan(60)
    expect(t).toBeLessThan(300)
    expect(level(s)).toBeGreaterThan(targetLevel(4) - 0.006)
    expect(level(s)).toBeLessThan(targetLevel(4) + 0.006)
    expect(s.w).toBeGreaterThan(PHYS.wSoak * PHYS.soakStart - 0.01)
  })

  it('closes the valve at the target level and fills at the inlet rate', () => {
    const s = started({ phase: 'fill', level: 0.02, loadKg: 4, w: PHYS.wSoak })
    const before = s.waterL
    run(s, 10)
    expect(s.valve).toBe(true)
    expect(s.waterL - before).toBeCloseTo(PHYS.inflowLps * 10, 6)
    until(s, (st) => !st.valve)
    expect(level(s)).toBeGreaterThan(targetLevel(4) - 0.005)
  })

  it('tops up the water as the clothes soak it up', () => {
    const s = started({ program: 'cotton', loadKg: 6 })
    const t = until(s, (st) => st.phase === 'wash')
    // the clothes took some, so the machine put in more than the tub holds
    expect(s.litersIn).toBeGreaterThan(volumeAt(targetLevel(6)) + 4)
    expect(t).toBeGreaterThan(0)
    expect(s.waterL + s.loadKg * s.w).toBeCloseTo(s.litersIn, 6)
  })

  it('conserves water: in = in the tub + in the clothes + pumped out', () => {
    const s = started({ program: 'cotton', loadKg: 5 })
    run(s, 1800, () => {})
    // fill → wash → drain
    expect(s.litersIn).toBeCloseTo(s.waterL + s.loadKg * s.w + s.litersOut, 5)
  })

  it('the pump runs while draining and stops when the tub is empty', () => {
    const s = started({ phase: 'drain', level: 0.12, w: 1.2 })
    expect(s.pump).toBe(true)
    const t = until(s, (st) => st.phase === 'spin')
    expect(s.waterL).toBeLessThan(PHYS.emptyL + 0.01)
    expect(t).toBeGreaterThan(30)
    expect(t).toBeLessThan(90)
  })
})

describe('heater', () => {
  it('does not switch on when the heater is not covered by water', () => {
    const s = started({ phase: 'wash', level: 0.01, w: 1.2, tempC: 15 })
    run(s, 5)
    expect(s.heater).toBe(false)
    const t = started({ phase: 'wash', level: 0.1, w: 1.2, tempC: 15 })
    expect(t.heater).toBe(true)
  })

  it('balances energy: C ΔT = heat in − heat lost', () => {
    const s = started({ phase: 'wash', level: 0.12, w: 1.2, tempC: 20 })
    const c = heatCap(s)
    const t0 = s.tempC
    run(s, 120)
    expect(s.eHeat).toBeCloseTo(PHYS.heaterW * 120, 6)
    // the capacity does not change while no water moves
    expect(c * (s.tempC - t0)).toBeCloseTo(s.eHeat - s.eLoss, 0)
    expect(s.tempC).toBeGreaterThan(t0)
  })

  it('stops at the program temperature (hysteresis) and holds it', () => {
    const s = started({ phase: 'wash', level: 0.12, w: 1.2, tempC: 38 })
    run(s, 900)
    expect(s.tempC).toBeGreaterThan(PROGRAMS.cotton.targetC - PHYS.heatBand - 0.2)
    expect(s.tempC).toBeLessThan(PROGRAMS.cotton.targetC + 0.5)
  })

  it('delicates stay cooler than cotton', () => {
    const a = started({ program: 'cotton', phase: 'wash', level: 0.12, w: 1.2, tempC: 20 })
    const b = started({ program: 'delicate', phase: 'wash', level: 0.12, w: 1.2, tempC: 20 })
    run(a, 1500)
    run(b, 1500)
    expect(b.tempC).toBeLessThan(a.tempC)
    expect(b.tempC).toBeLessThan(PROGRAMS.delicate.targetC + 0.5)
  })
})

describe('spinning out water', () => {
  it('does nothing below 1 g', () => {
    const s = started({ phase: 'wash', level: 0, w: 1.2, rpm: 50 })
    s.omega = rpmToRad(50)
    const w0 = s.w
    // the wash holds the speed; nothing is thrown out
    run(s, 30)
    expect(s.w).toBe(w0)
  })

  it('a faster spin leaves the cloth drier', () => {
    const wet = (rpm: number) => {
      const s = started({
        program: 'spin',
        spinRpm: rpm,
        phase: 'spin',
        rpm,
        w: PHYS.wSoak,
        level: 0,
      })
      run(s, 700)
      return s.w
    }
    const a = wet(600)
    const b = wet(1000)
    const c = wet(1400)
    expect(a).toBeGreaterThan(b)
    expect(b).toBeGreaterThan(c)
    expect(b).toBeGreaterThan(0.4)
    expect(b).toBeLessThan(0.65)
    expect(equilibriumW(gOf(rpmToRad(1000)))).toBeCloseTo(b, 1)
  })

  it('the water thrown out is pumped away', () => {
    const s = started({ program: 'spin', spinRpm: 1000, phase: 'spin', rpm: 1000, w: PHYS.wSoak })
    const held = s.loadKg * s.w
    run(s, 300)
    expect(s.litersOut).toBeGreaterThan(0.5 * held - 1)
    expect(s.waterL).toBeLessThan(0.5)
  })
})

describe('the tub shaking on its springs', () => {
  const lumpy = (kg = 4) => {
    const s = createState()
    s.loadKg = kg
    s.w = 0.8
    s.unbalanced = true
    return s
  }
  const peakRpm = (s: WasherState) => {
    let best = 0
    let at = 0
    for (let r = 30; r <= 1400; r += 5) {
      const a = wobbleAt(s, rpmToRad(r))
      if (a > best) {
        best = a
        at = r
      }
    }
    return { best, at }
  }

  it('is zero for a balanced load', () => {
    const s = lumpy()
    s.unbalanced = false
    expect(wobbleAt(s, rpmToRad(200))).toBe(0)
  })

  it('peaks near the natural speed (about 200 rpm) and is smaller on both sides', () => {
    const s = lumpy()
    const { best, at } = peakRpm(s)
    const natural = radToRpm(naturalOmega(s))
    expect(Math.abs(at - natural)).toBeLessThan(natural * 0.15)
    expect(at).toBeGreaterThan(150)
    expect(at).toBeLessThan(260)
    expect(wobbleAt(s, rpmToRad(60))).toBeLessThan(best / 3)
    expect(wobbleAt(s, rpmToRad(1000))).toBeLessThan(best / 2)
  })

  it('the peak is of the order of centimetres and the high-speed shake of millimetres', () => {
    const s = lumpy()
    const { best } = peakRpm(s)
    expect(best).toBeGreaterThan(0.01)
    expect(best).toBeLessThan(0.05)
    expect(wobbleAt(s, rpmToRad(1000))).toBeLessThan(0.01)
    expect(wobbleAt(s, rpmToRad(1000))).toBeGreaterThan(0.001)
  })

  it('a heavier load shakes at a lower speed', () => {
    expect(peakRpm(lumpy(8)).at).toBeLessThan(peakRpm(lumpy(1)).at)
  })

  it('the natural frequency is 3.3 Hz at the reference mass', () => {
    const s = createState()
    s.loadKg = WOBBLE.refMass - WOBBLE.massBase
    s.w = 0
    expect(naturalOmega(s) / (2 * Math.PI)).toBeCloseTo(WOBBLE.hz, 6)
  })
})

describe('time left', () => {
  it('estimates the whole program before it starts', () => {
    const s = createState()
    const t = timeLeft(s)
    expect(t).toBeGreaterThan(20 * 60)
    expect(t).toBeLessThan(60 * 60)
    s.program = 'spin'
    expect(timeLeft(s)).toBeLessThan(t / 2)
  })

  it('goes down as the program runs and ends close to the simulated time', () => {
    for (const program of ['cotton', 'delicate', 'spin'] as const) {
      const s = createState()
      s.program = program
      s.loadKg = 3
      s.spinRpm = 1000
      const estimate = timeLeft(s)
      s.running = true
      let t = 0
      let last = estimate + 1
      let rises = 0
      while (s.phase !== 'done' && t < 8000) {
        step(s, 0.1)
        t += 0.1
        const left = timeLeft(s)
        if ((s.phase as string) !== 'done' && left > last + 5) rises++
        last = left
      }
      expect(s.phase).toBe('done')
      expect(Math.abs(t - estimate) / t, program).toBeLessThan(0.12)
      expect(rises, program).toBe(0)
    }
  })
})

describe('setScene, flowSet, dadKey, cloth', () => {
  it('jumps to a settled situation', () => {
    const s = createState()
    setScene(s, { running: true, phase: 'spin', rpm: 1000, level: 0, w: 1.2, spinRpm: 1000 })
    expect(s.phase).toBe('spin')
    expect(drumRpm(s)).toBeCloseTo(1000, 6)
    expect(s.spinStage).toBe('hold')
    expect(s.stick).toBe(1)
    expect(gForce(s)).toBeGreaterThan(250)
    setScene(s, { phase: 'fill', level: 0.03, rpm: 0 })
    expect(s.valve).toBe(true)
    expect(level(s)).toBeCloseTo(0.03, 6)
  })

  it('shows the flows that are on', () => {
    expect([...flowSet(started({ phase: 'fill', level: 0.03 }))].sort()).toEqual(['fill'])
    expect(flowSet(started({ phase: 'drain', level: 0.1, w: 1.2 })).has('drain')).toBe(true)
    expect(flowSet(started({ phase: 'wash', level: 0.12, w: 1.2, tempC: 20, rpm: 52 }))).toEqual(
      new Set(['heat', 'drive']),
    )
    expect(flowSet(createState()).size).toBe(0)
  })

  it('picks the dad line for the situation', () => {
    expect(dadKey(createState())).toBe('rest')
    expect(dadKey(started({ phase: 'fill', level: 0.02 }))).toBe('fill')
    expect(dadKey(started({ phase: 'wash', level: 0.12, w: 1.2, tempC: 40, rpm: 52 }))).toBe('wash')
    expect(dadKey(started({ phase: 'wash', level: 0.12, w: 1.2, tempC: 20 }))).toBe('heat')
    expect(dadKey(started({ phase: 'drain', level: 0.1 }))).toBe('drain')
    expect(dadKey(started({ phase: 'spin', rpm: 40, w: 1 }))).toBe('spin')
    expect(dadKey(started({ phase: 'spin', rpm: 1000, w: 1 }))).toBe('stick')
    expect(dadKey(started({ phase: 'spin', rpm: 200, w: 1, unbalanced: true }))).toBe('wobble')
    const done = started({ phase: 'spin', rpm: 0, w: 0.5, program: 'spin' })
    done.phase = 'done'
    expect(dadKey(done)).toBe('done')
  })

  it('the drawn speed saturates so 1000 rpm does not strobe', () => {
    expect(visRate(rpmToRad(1400))).toBeLessThan(MODEL.visMax)
    expect(visRate(rpmToRad(1000))).toBeGreaterThan(visRate(rpmToRad(52)))
    expect(visRate(rpmToRad(1000))).toBeLessThan(1.0)
    expect(visRate(-rpmToRad(52))).toBeLessThan(0)
  })

  it('cloth stays inside the drum, sticks to the wall in a spin and falls in a tumble', () => {
    const tumble = started({ phase: 'wash', level: 0.1, w: 1, rpm: 52, loadKg: 8 })
    for (let k = 0; k < 400; k++) {
      step(tumble, 0.1)
      for (let i = 0; i < clothCount(8); i++) {
        const p = clothPosition(i, tumble)
        expect(Math.hypot(p.y, p.z)).toBeLessThanOrEqual(0.95)
        expect(Math.abs(p.x)).toBeLessThanOrEqual(1)
        expect(p.z).toBeLessThanOrEqual(1e-9)
      }
    }
    // in the tumble some cloth is high up and some is low
    const ys = Array.from({ length: clothCount(8) }, (_, i) => clothPosition(i, tumble).y)
    expect(Math.max(...ys)).toBeGreaterThan(Math.min(...ys) + 0.5)

    const spin = started({ phase: 'spin', rpm: 1000, w: 1, loadKg: 8 })
    for (let i = 0; i < clothCount(8); i++) {
      const p = clothPosition(i, spin)
      const r = Math.hypot(p.y, p.z)
      expect(r).toBeGreaterThan(CLOTH.rho.inner - 1e-6)
      expect(r).toBeLessThanOrEqual(CLOTH.rho.outer + 1e-6)
    }
    const rest = started({ phase: 'idle', loadKg: 4 })
    for (let i = 0; i < clothCount(4); i++) expect(clothPosition(i, rest).y).toBeLessThan(-0.3)
  })

  it('the number of cloth items grows with the load and is capped', () => {
    expect(clothCount(1)).toBeLessThan(clothCount(4))
    expect(clothCount(MODEL.loadMax)).toBeLessThanOrEqual(CLOTH.max)
    expect(clothCount(1)).toBeGreaterThanOrEqual(2)
  })

  it('advance equals many small steps', () => {
    const a = started({ program: 'cotton' })
    const b = started({ program: 'cotton' })
    advance(a, 100)
    for (let i = 0; i < 1000; i++) step(b, 0.1)
    expect(a.waterL).toBeCloseTo(b.waterL, 9)
    expect(a.phase).toBe(b.phase)
  })

  it('spin schedule numbers are consistent', () => {
    expect(SPIN.distRpm).toBeGreaterThan(criticalRpm())
    expect(SPIN.distRpm).toBeLessThan(radToRpm(naturalOmega(started({ loadKg: 1 }))) * 2)
  })
})
