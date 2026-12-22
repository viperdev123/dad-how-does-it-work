import { describe, expect, it } from 'vitest'
import {
  advance,
  bypassTempAt,
  bypassShare,
  coreTempAt,
  createState,
  cycle,
  dadKey,
  egtC,
  engine,
  flowSet,
  glow,
  jetSpeed,
  lag,
  prOfTau,
  setScene,
  spoolingDown,
  spoolingUp,
  targets,
  tauOfPr,
  thrustKn,
} from './model'
import { DESIGN, MODEL, PHYS, SPOOL, STATION_X } from './spec'

const full = () => cycle(1, 1)
const at = (throttle: number) => {
  const s = createState()
  setScene(s, { throttle })
  return s
}
const kC = (PHYS.gammaCold - 1) / PHYS.gammaCold

describe('pressure ratio chain', () => {
  it('the design compressors give the design pressure ratios', () => {
    const c = full()
    expect(c.fanPr).toBeCloseTo(DESIGN.fanPr, 6)
    expect(c.lpcPr).toBeCloseTo(DESIGN.lpcPr, 6)
    expect(c.hpcPr).toBeCloseTo(DESIGN.hpcPr, 6)
    expect(c.opr).toBeCloseTo(DESIGN.fanPr * DESIGN.lpcPr * DESIGN.hpcPr, 6)
    expect(c.opr).toBeGreaterThan(37)
  })

  it('pressure rises through every compressor and falls through the burner and turbines', () => {
    for (const t of [0, 40, 100]) {
      const c = engine(at(t))
      expect(c.p13).toBeGreaterThan(c.p0)
      expect(c.p25).toBeGreaterThan(c.p13)
      expect(c.p3).toBeGreaterThan(c.p25)
      expect(c.p4).toBeCloseTo(c.p3 * (1 - PHYS.burnerLoss), 9)
      expect(c.p45).toBeLessThan(c.p4)
      expect(c.p5).toBeLessThan(c.p45)
      expect(c.p5).toBeGreaterThan(c.p0)
    }
  })

  it('the overall pressure ratio grows steeply with speed', () => {
    const lo = engine(at(0)).opr
    const mid = engine(at(55)).opr
    const hi = engine(at(100)).opr
    expect(lo).toBeLessThan(mid)
    expect(mid).toBeLessThan(hi)
    expect(lo).toBeLessThan(5)
  })

  it('the compressor helpers are inverses of each other', () => {
    for (const pr of [1.2, 1.5, 14]) expect(prOfTau(tauOfPr(pr, 0.88), 0.88)).toBeCloseTo(pr, 9)
  })
})

describe('temperatures', () => {
  it('compressors heat the air as the isentropic formula says', () => {
    const c = full()
    expect(c.t13).toBeCloseTo(PHYS.t0 * (1 + (DESIGN.fanPr ** kC - 1) / PHYS.etaFan), 6)
    expect(c.t25).toBeCloseTo(c.t13 * (1 + (DESIGN.lpcPr ** kC - 1) / PHYS.etaLpc), 6)
    expect(c.t3).toBeCloseTo(c.t25 * (1 + (DESIGN.hpcPr ** kC - 1) / PHYS.etaHpc), 6)
    expect(c.t3).toBeGreaterThan(850)
    expect(c.t3).toBeLessThan(950)
  })

  it('the turbine inlet is the hottest place, about 1750 K at take-off', () => {
    const c = full()
    expect(c.t4).toBeGreaterThan(1650)
    expect(c.t4).toBeLessThan(1850)
    expect(c.t4).toBeGreaterThan(c.t3)
    expect(c.t4).toBeGreaterThan(c.t45)
    expect(c.t45).toBeGreaterThan(c.t5)
    expect(c.t5).toBeGreaterThan(800)
    expect(c.t5).toBeLessThan(1000)
  })

  it('the combustor energy balance holds: fuel heat = enthalpy gained', () => {
    for (const t of [0, 35, 100]) {
      const c = engine(at(t))
      const lhs = c.far * PHYS.lhv * PHYS.etaBurner
      const rhs = (1 + c.far) * PHYS.cpHot * c.t4 - PHYS.cpCold * c.t3
      expect(lhs / rhs).toBeCloseTo(1, 9)
      expect(c.fuel).toBeCloseTo(c.far * c.mdotCore, 9)
    }
  })

  it('more throttle means more fuel and a hotter turbine inlet', () => {
    const a = engine(at(10))
    const b = engine(at(60))
    const d = engine(at(100))
    expect(b.fuel).toBeGreaterThan(a.fuel)
    expect(d.fuel).toBeGreaterThan(b.fuel)
    expect(b.t4).toBeGreaterThan(a.t4)
    expect(d.fuel).toBeGreaterThan(2.5)
    expect(d.fuel).toBeLessThan(4)
  })

  it('the exhaust gas temperature readout is the LPT exit in °C', () => {
    const s = at(100)
    expect(egtC(s)).toBeCloseTo(engine(s).t5 - 273.15, 9)
  })

  it('the streak temperatures follow the stations', () => {
    const c = full()
    expect(coreTempAt(c, STATION_X.inlet)).toBe(c.t0)
    expect(coreTempAt(c, STATION_X.hpcExit)).toBeCloseTo(c.t3, 6)
    expect(coreTempAt(c, STATION_X.burnerExit)).toBeCloseTo(c.t4, 6)
    expect(coreTempAt(c, STATION_X.lptExit)).toBeCloseTo(c.t5, 6)
    expect(bypassTempAt(c, 0)).toBeCloseTo(c.t13, 6)
    expect(bypassTempAt(c, 0)).toBeLessThan(coreTempAt(c, 0.3))
    expect(glow(500)).toBe(0)
    expect(glow(2000)).toBe(1)
  })
})

describe('shaft work balance', () => {
  it('the HP turbine gives the HP compressor exactly what it takes', () => {
    for (const t of [0, 50, 100]) {
      const c = engine(at(t))
      expect(c.workHpt * PHYS.etaMech).toBeCloseTo(c.workHpc, 3)
      expect(c.workHpc).toBeCloseTo(PHYS.cpCold * (c.t3 - c.t25), 6)
    }
  })

  it('the LP turbine gives the fan and the booster what they take', () => {
    for (const t of [0, 50, 100]) {
      const c = engine(at(t))
      const fan = c.mdotFan * PHYS.cpCold * (c.t13 - c.t0)
      const lpc = c.mdotCore * PHYS.cpCold * (c.t25 - c.t13)
      expect(c.workLpt * c.mdotCore * PHYS.etaMech).toBeCloseTo(fan + lpc, 0)
      expect(c.workLp * c.mdotCore).toBeCloseTo(fan + lpc, 0)
    }
  })

  it('the fan takes most of the low-pressure work (most air goes round the core)', () => {
    const c = full()
    const fan = c.mdotFan * PHYS.cpCold * (c.t13 - c.t0)
    const lpc = c.mdotCore * PHYS.cpCold * (c.t25 - c.t13)
    expect(fan / (fan + lpc)).toBeGreaterThan(0.8)
  })
})

describe('thrust', () => {
  it('is mass flow × jet speed, summed over the two streams', () => {
    const c = full()
    expect(c.thrustBypass).toBeCloseTo(c.mdotBypass * c.vBypass, 6)
    expect(c.thrustCore).toBeCloseTo(c.mdotCore * (1 + c.far) * c.vCore, 6)
    expect(c.thrust).toBeCloseTo(c.thrustBypass + c.thrustCore, 6)
  })

  it('jet speed matches the energy of the expansion', () => {
    const c = full()
    const k = (PHYS.gammaCold - 1) / PHYS.gammaCold
    const v = Math.sqrt(2 * PHYS.cpCold * c.t13 * PHYS.etaNozzle * (1 - (c.p0 / c.p13) ** k))
    expect(c.vBypass).toBeCloseTo(v, 6)
    expect(jetSpeed(PHYS.cpCold, 300, PHYS.p0, PHYS.gammaCold, PHYS.p0)).toBe(0)
  })

  it('is a big-engine thrust at take-off and the bypass duct makes most of it', () => {
    const s = at(100)
    expect(thrustKn(s)).toBeGreaterThan(300)
    expect(thrustKn(s)).toBeLessThan(380)
    expect(bypassShare(s)).toBeGreaterThan(70)
    expect(bypassShare(s)).toBeLessThan(90)
  })

  it('grows with the throttle and is small at idle', () => {
    let last = 0
    for (const t of [0, 10, 25, 50, 75, 100]) {
      const f = thrustKn(at(t))
      expect(f).toBeGreaterThan(last)
      last = f
    }
    expect(thrustKn(at(0)) / thrustKn(at(100))).toBeLessThan(0.15)
  })
})

describe('bypass ratio and the mass flow split', () => {
  it('is 8–10 at take-off', () => {
    const c = full()
    expect(c.bpr).toBeGreaterThanOrEqual(8)
    expect(c.bpr).toBeLessThanOrEqual(10)
    expect(c.bpr).toBeCloseTo(DESIGN.bpr, 9)
  })

  it('bypass + core = the air the fan swallows, and the fan flow follows N1', () => {
    for (const [n1, n2] of [
      [1, 1],
      [0.6, 0.8],
      [0.22, 0.58],
    ]) {
      const c = cycle(n1, n2)
      expect(c.mdotBypass + c.mdotCore).toBeCloseTo(c.mdotFan, 9)
      expect(c.mdotFan).toBeCloseTo(DESIGN.mdotFan * n1, 9)
      expect(c.bpr).toBeCloseTo(c.mdotBypass / c.mdotCore, 9)
    }
    expect(full().mdotCore).toBeCloseTo(DESIGN.mdotFan / (1 + DESIGN.bpr), 9)
  })

  it('the bypass ratio is lower at idle, where the core takes a bigger share', () => {
    expect(engine(at(0)).bpr).toBeLessThan(engine(at(100)).bpr)
    expect(engine(at(0)).bpr).toBeGreaterThan(2)
  })
})

describe('spools', () => {
  it('the targets run from idle to 100% and N2 is above N1 part-way', () => {
    expect(targets(0)).toEqual({ n1: SPOOL.n1Idle, n2: SPOOL.n2Idle })
    expect(targets(100).n1).toBeCloseTo(1, 9)
    expect(targets(100).n2).toBeCloseTo(1, 9)
    for (const t of [10, 40, 70]) expect(targets(t).n2).toBeGreaterThan(targets(t).n1)
    expect(targets(-5)).toEqual(targets(0))
    expect(targets(500).n1).toBeCloseTo(1, 9)
  })

  it('the high-pressure spool spools up faster than the fan', () => {
    const s = at(0)
    s.throttle = 100
    advance(s, 2)
    const gain2 = (s.n2 - SPOOL.n2Idle) / (1 - SPOOL.n2Idle)
    const gain1 = (s.n1 - SPOOL.n1Idle) / (1 - SPOOL.n1Idle)
    expect(gain2).toBeGreaterThan(gain1)
    expect(s.n2).toBeLessThan(1)
    expect(s.n1).toBeLessThan(1)
  })

  it('never overshoots the target, and settles within twenty seconds', () => {
    const s = at(0)
    s.throttle = 100
    let prev1 = s.n1
    for (let i = 0; i < 200; i++) {
      advance(s, 0.1)
      expect(s.n1).toBeLessThanOrEqual(1)
      expect(s.n2).toBeLessThanOrEqual(1)
      expect(s.n1).toBeGreaterThanOrEqual(prev1)
      prev1 = s.n1
    }
    expect(s.n1).toBeGreaterThan(0.97)
    expect(s.n2).toBeGreaterThan(0.99)
  })

  it('slows down more gently than it speeds up', () => {
    const up = at(0)
    up.throttle = 100
    advance(up, 1)
    const upFrac = (up.n2 - SPOOL.n2Idle) / (1 - SPOOL.n2Idle)
    const down = at(100)
    down.throttle = 0
    advance(down, 1)
    const downFrac = (1 - down.n2) / (1 - SPOOL.n2Idle)
    expect(upFrac).toBeGreaterThan(downFrac)
  })

  it('advance equals many small steps', () => {
    const a = at(20)
    const b = at(20)
    a.throttle = b.throttle = 90
    advance(a, 1.2)
    for (let i = 0; i < 72; i++) advance(b, 1 / 60)
    expect(a.n1).toBeCloseTo(b.n1, 9)
    expect(a.n2).toBeCloseTo(b.n2, 9)
    expect(a.angle2).toBeCloseTo(b.angle2, 6)
  })

  it('the high-pressure spool shows as spinning faster on screen', () => {
    const s = at(100)
    advance(s, 1)
    expect(s.angle2 / s.angle1).toBeCloseTo(MODEL.rev2 / MODEL.rev1, 6)
  })
})

describe('accelerating', () => {
  it('the exhaust gets hotter while accelerating, and not when steady', () => {
    const s = at(40)
    const steady = egtC(s)
    expect(lag(s)).toBe(0)
    s.throttle = 100
    expect(lag(s)).toBeGreaterThan(0.5)
    const burst = egtC(s)
    expect(burst).toBeGreaterThan(steady + 50)
    advance(s, 40)
    expect(lag(s)).toBeCloseTo(0, 3)
    expect(egtC(s)).toBeLessThan(burst + 100)
  })

  it('the exhaust gets cooler while the engine slows down', () => {
    const s = at(100)
    const steady = egtC(s)
    s.throttle = 0
    expect(egtC(s)).toBeLessThan(steady - 100)
  })
})

describe('scene and dad', () => {
  it('setScene jumps to a settled state at the target speeds', () => {
    const s = createState()
    setScene(s, { throttle: 100, highlightBypass: true, showAirflow: false })
    expect(s.n1).toBeCloseTo(1, 9)
    expect(s.n2).toBeCloseTo(1, 9)
    expect(s.highlightBypass).toBe(true)
    expect(s.showAirflow).toBe(false)
    expect(spoolingUp(s)).toBe(false)
  })

  it('flowSet lights the spools and fuel while the engine changes speed, and bypass on request', () => {
    const s = createState()
    expect([...flowSet(s)]).toEqual([])
    s.throttle = 100
    expect([...flowSet(s)].sort()).toEqual(['fuel', 'hp', 'lp'])
    s.highlightBypass = true
    expect(flowSet(s).has('bypass')).toBe(true)
    s.n2 = 0
    expect(flowSet(s).has('lp')).toBe(false)
  })

  it("dad's line follows what the engine does", () => {
    const s = at(0)
    expect(dadKey(s)).toBe('idle')
    s.throttle = 100
    expect(spoolingUp(s)).toBe(true)
    expect(dadKey(s)).toBe('spoolUp')
    setScene(s, { throttle: 100 })
    expect(dadKey(s)).toBe('full')
    s.throttle = 0
    expect(dadKey(s)).toBe('spoolDown')
    expect(spoolingDown(s)).toBe(true)
    setScene(s, { throttle: 50 })
    expect(dadKey(s)).toBe('steady')
    s.highlightBypass = true
    expect(dadKey(s)).toBe('bypass')
  })
})
