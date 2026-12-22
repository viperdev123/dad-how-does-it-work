import { describe, expect, it } from 'vitest'
import { gearOutline } from '@/kit/gears/involute'
import {
  FORK_LIMIT,
  advance,
  alive,
  beatState,
  createState,
  dadKey,
  flowSet,
  formatClock,
  leverAngle,
  meshPhase,
  poseOf,
  reserveHours,
  setScene,
  stalledState,
  targetAmp,
  torqueFrac,
  trainAngles,
  turnsFrac,
  windAngles,
  BEATS_PER_BARREL_TURN,
} from './model'
import { clearance, escapeWheelOutline, forkPointToWheel, rotatePoly, stoneLocal } from './outline'
import { BEAT, ESC, LEVER, MESH_DIST, MODULE, POS, TEETH, WIND, deg, type V2 } from './spec'

const TAU = Math.PI * 2
const HOUR_BEATS = BEAT.vph // beats in one hour
const MIN_BEATS = BEAT.vph / 60

/** angle change (signed, unwrapped) of a wheel between two beat counts */
const turnsBetween = (pick: (n: number) => number, n0: number, n1: number) =>
  (pick(n1) - pick(n0)) / TAU

describe('beat rate', () => {
  it('28,800 vph is 8 beats per second and a 4 Hz balance', () => {
    expect(BEAT.perSecond).toBe(BEAT.vph / 3600)
    expect(BEAT.hz * 2).toBe(BEAT.perSecond)
  })

  it('the escape wheel has 15 teeth and turns once in 3.75 s', () => {
    expect(TEETH.escape).toBe(15)
    const beatsPerRev = TAU / ESC.stepRad
    expect(beatsPerRev).toBeCloseTo(30, 10)
    expect(beatsPerRev / BEAT.perSecond).toBeCloseTo(3.75, 10)
  })
})

describe('gear train ratios', () => {
  const esc = (n: number) => trainAngles(n).escape
  it('the centre wheel turns once an hour (clockwise)', () => {
    expect(turnsBetween((n) => trainAngles(n).centre, 0, HOUR_BEATS)).toBeCloseTo(-1, 9)
    expect(turnsBetween((n) => trainAngles(n).cannon, 0, HOUR_BEATS)).toBeCloseTo(-1, 9)
  })

  it('the fourth wheel turns once a minute (clockwise)', () => {
    expect(turnsBetween((n) => trainAngles(n).fourth, 0, MIN_BEATS)).toBeCloseTo(-1, 9)
  })

  it('the escape wheel turns 16 times a minute, counter-clockwise', () => {
    expect(turnsBetween(esc, 0, MIN_BEATS)).toBeCloseTo(16, 9)
  })

  it('every stage has the ratio of its teeth and turns the other way', () => {
    const d = (pick: (a: ReturnType<typeof trainAngles>) => number) =>
      pick(trainAngles(1000)) - pick(trainAngles(0))
    expect(d((a) => a.fourth) / d((a) => a.escape)).toBeCloseTo(
      -TEETH.escapePinion / TEETH.fourth,
      12,
    )
    expect(d((a) => a.third) / d((a) => a.fourth)).toBeCloseTo(
      -TEETH.fourthPinion / TEETH.third,
      12,
    )
    expect(d((a) => a.centre) / d((a) => a.third)).toBeCloseTo(
      -TEETH.thirdPinion / TEETH.centre,
      12,
    )
    expect(d((a) => a.barrel) / d((a) => a.centre)).toBeCloseTo(
      -TEETH.centrePinion / TEETH.barrel,
      12,
    )
  })

  it('the barrel turns once in 8 hours (counter-clockwise, driving the centre pinion)', () => {
    expect(turnsBetween((n) => trainAngles(n).barrel, 0, HOUR_BEATS * 8)).toBeCloseTo(1, 9)
    expect(BEATS_PER_BARREL_TURN).toBe(HOUR_BEATS * 8)
  })

  it('the motion works divide the minute hand by exactly 12 in the same direction', () => {
    const cannon = turnsBetween((n) => trainAngles(n).cannon, 0, HOUR_BEATS)
    const minute = turnsBetween((n) => trainAngles(n).minuteWheel, 0, HOUR_BEATS)
    const hour = turnsBetween((n) => trainAngles(n).hourWheel, 0, HOUR_BEATS)
    expect(minute / cannon).toBeCloseTo(-TEETH.cannon / TEETH.minuteWheel, 12)
    expect(hour / cannon).toBeCloseTo(1 / 12, 12)
    expect((TEETH.minuteWheel / TEETH.cannon) * (TEETH.hourWheel / TEETH.minutePinion)).toBe(12)
  })

  it('the winding train gives five crown turns per barrel turn', () => {
    const w0 = windAngles(0)
    const w1 = windAngles(TAU)
    expect((w1.stem - w0.stem) / TAU).toBeCloseTo(-5, 9)
    expect((w1.crownWheel - w0.crownWheel) / TAU).toBeCloseTo(-TEETH.ratchet / TEETH.crownWheel, 9)
  })

  it('the centres are one pitch distance apart', () => {
    const d = (a: V2, b: V2) => Math.hypot(a[0] - b[0], a[1] - b[1])
    expect(d(POS.barrel, POS.centre)).toBeCloseTo(MESH_DIST.barrel, 9)
    expect(d(POS.centre, POS.third)).toBeCloseTo(MESH_DIST.centre, 9)
    expect(d(POS.third, POS.fourth)).toBeCloseTo(MESH_DIST.third, 9)
    expect(d(POS.fourth, POS.escape)).toBeCloseTo(MESH_DIST.fourth, 9)
    expect(d(POS.centre, POS.minuteWheel)).toBeCloseTo(MESH_DIST.minute, 9)
    expect(d(POS.barrel, POS.crownWheel)).toBeCloseTo(MESH_DIST.winding, 9)
    expect(d(POS.centre, POS.centre)).toBe(0)
  })
})

describe('tooth meshing', () => {
  const place = (poly: [number, number][], at: V2, a: number): V2[] =>
    rotatePoly(poly, a).map(([x, y]) => [x + at[0], y + at[1]] as V2)

  const pairs: [string, number, number, number, number, V2, V2, (n: number) => [number, number]][] =
    [
      [
        'escape pinion / fourth wheel',
        TEETH.escapePinion,
        TEETH.fourth,
        MODULE.fourth,
        MODULE.fourth,
        POS.escape,
        POS.fourth,
        (n) => [trainAngles(n).escape, trainAngles(n).fourth],
      ],
      [
        'fourth pinion / third wheel',
        TEETH.fourthPinion,
        TEETH.third,
        MODULE.third,
        MODULE.third,
        POS.fourth,
        POS.third,
        (n) => [trainAngles(n).fourth, trainAngles(n).third],
      ],
      [
        'third pinion / centre wheel',
        TEETH.thirdPinion,
        TEETH.centre,
        MODULE.centre,
        MODULE.centre,
        POS.third,
        POS.centre,
        (n) => [trainAngles(n).third, trainAngles(n).centre],
      ],
      [
        'centre pinion / barrel',
        TEETH.centrePinion,
        TEETH.barrel,
        MODULE.barrel,
        MODULE.barrel,
        POS.centre,
        POS.barrel,
        (n) => [trainAngles(n).centre, trainAngles(n).barrel],
      ],
      [
        'cannon pinion / minute wheel',
        TEETH.cannon,
        TEETH.minuteWheel,
        MODULE.cannon,
        MODULE.cannon,
        POS.centre,
        POS.minuteWheel,
        (n) => [trainAngles(n).cannon, trainAngles(n).minuteWheel],
      ],
      [
        'minute pinion / hour wheel',
        TEETH.minutePinion,
        TEETH.hourWheel,
        MODULE.hour,
        MODULE.hour,
        POS.minuteWheel,
        POS.centre,
        (n) => [trainAngles(n).minuteWheel, trainAngles(n).hourWheel],
      ],
      [
        'ratchet / crown wheel',
        TEETH.ratchet,
        TEETH.crownWheel,
        MODULE.winding,
        MODULE.winding,
        POS.barrel,
        POS.crownWheel,
        (w) => [windAngles(w * 0.37).ratchet, windAngles(w * 0.37).crownWheel],
      ],
    ]

  for (const [name, z1, z2, m1, m2, p1, p2, angles] of pairs)
    it(`${name}: tooth against gap, never overlapping`, () => {
      const g1 = gearOutline(z1, m1)
      const g2 = gearOutline(z2, m2)
      // sample the mesh through more than one tooth of the small gear
      for (const n of [0, 0.37, 1, 2.31, 3.9, 7.77]) {
        const [a1, a2] = angles(n)
        const c = clearance(place(g1, p1, a1), place(g2, p2, a2))
        expect(c, `${name} at ${n}`).toBeGreaterThan(-0.0006)
      }
    })

  it('the meshPhase puts a tooth of one gear opposite a gap of the other on the line of centres', () => {
    const a1 = 0.7
    const a2 = meshPhase(a1, 10, [0, 0], 40, [0.3, 0])
    // gear 1 tooth index at the line of centres (angle 0): gear 2 sees the gap, i.e. half a pitch off
    const f1 = (0 - a1) * (10 / TAU)
    const f2 = (Math.PI - a2) * (40 / TAU)
    const frac = (v: number) => v - Math.floor(v)
    expect(frac(f2 - 0.5)).toBeCloseTo(frac(-f1), 9)
  })
})

describe('escapement driven by the balance angle', () => {
  const zone = ESC.zoneRad
  it('the balance swings sinusoidally and crosses zero every beat', () => {
    const amp = deg(280)
    expect(beatState(0, amp).theta).toBeCloseTo(0, 12)
    expect(beatState(0.5, amp).theta).toBeCloseTo(amp, 12)
    expect(beatState(1, amp).theta).toBeCloseTo(0, 12)
    expect(beatState(1.5, amp).theta).toBeCloseTo(-amp, 12)
    // 4 Hz: a full swing is 8 beats per second / 2
    expect(beatState(2, amp).theta).toBeCloseTo(0, 12)
  })

  it('the fork flips from one banking pin to the other at every zero crossing', () => {
    const amp = deg(270)
    const afterEven = beatState(0.5, amp).psi
    const afterOdd = beatState(1.5, amp).psi
    expect(afterEven).toBeCloseTo(-Math.abs(FORK_LIMIT), 12)
    expect(afterOdd).toBeCloseTo(Math.abs(FORK_LIMIT), 12)
    // in the middle of a flip the fork is in the middle
    expect(beatState(1, amp).psi).toBeCloseTo(0, 12)
  })

  it('the fork follows the impulse jewel by geometry inside the zone and stops outside', () => {
    const amp = deg(250)
    for (const th of [-0.5, -0.2, 0.1, 0.4, 0.5]) {
      expect(leverAngle(th)).toBeCloseTo(
        Math.atan2(-LEVER.jewelR * Math.sin(th), LEVER.dFB - LEVER.jewelR * Math.cos(th)),
        12,
      )
    }
    const tb = Math.asin(deg(50) / amp) / Math.PI
    expect(Math.abs(beatState(tb, amp).theta)).toBeGreaterThan(zone)
    expect(beatState(tb, amp).psi).toBeCloseTo(-Math.abs(FORK_LIMIT), 12)
  })

  it('the escape wheel advances exactly half a tooth pitch per beat, one step at each flip', () => {
    const amp = deg(270)
    let prev = beatState(0.2, amp).n
    for (let k = 1; k <= 12; k++) {
      const after = beatState(k + 0.25, amp).n
      expect(after - prev).toBeCloseTo(1, 12)
      prev = after
    }
    // between two flips the wheel does not move
    expect(beatState(3.3, amp).n).toBeCloseTo(beatState(3.7, amp).n, 12)
    // n is continuous across the flip (a smooth step)
    const eps = 1e-4
    expect(Math.abs(beatState(3 + eps, amp).n - beatState(3 - eps, amp).n)).toBeLessThan(0.01)
    expect(Math.abs(beatState(3.5 + eps, amp).n - beatState(3.5 - eps, amp).n)).toBeLessThan(1e-9)
  })

  it('every beat the stones rest on the wheel without cutting into a tooth', () => {
    const wheel = escapeWheelOutline()
    const stones = (side: 1 | -1, psi: number) =>
      stoneLocal(side).map((p) => forkPointToWheel(p, psi))
    for (const tb of [0.4, 1.4, 2.4, 3.4, 10.4, 11.4]) {
      const s = beatState(tb, deg(270))
      const rotated = rotatePoly(wheel, trainAngles(s.n).escape)
      for (const side of [1, -1] as const)
        expect(clearance(stones(side, s.psi), rotated), `tb ${tb} side ${side}`).toBeGreaterThan(
          -0.0005,
        )
    }
  })

  it('the stopped balance rests against the fork', () => {
    const st = stalledState(5)
    expect(Math.abs(st.theta)).toBeCloseTo(ESC.zoneRad, 12)
    expect(st.n).toBe(5)
    expect(Math.abs(st.psi)).toBeCloseTo(Math.abs(FORK_LIMIT), 12)
  })
})

describe('running the watch', () => {
  it('one hour of model time is 28,800 beats and moves the hands one hour', () => {
    const s = createState()
    s.turns = WIND.fullTurns
    s.amp = targetAmp(1)
    const tb0 = s.tb
    const c0 = poseOf(s).clock
    advance(s, 3600)
    expect(s.tb - tb0).toBeCloseTo(28800, 6)
    const c1 = poseOf(s).clock
    expect(c1 - c0).toBeCloseTo(3600, 0)
  })

  it('the seconds hand sweeps 6° per second and steps 0.75° per beat', () => {
    const a = (t: number) => {
      const x = createState()
      setScene(x, { clock: 0, turns: 5, running: true })
      advance(x, t)
      return poseOf(x).secondsHand
    }
    // after 15 s the seconds hand points at 3 o'clock (90° clockwise)
    expect(Math.abs(a(15.125) + deg(90)) < deg(1)).toBe(true)
    expect(((a(30.125) % TAU) + TAU) % TAU).toBeCloseTo(TAU - Math.PI, 1)
    // a single beat moves the hand 0.75°: 12° / 16
    const sec0 = poseOf(Object.assign(createState(), { tb: 0.4 })).secondsHand
    const sec1 = poseOf(Object.assign(createState(), { tb: 1.4 })).secondsHand
    expect(((sec0 - sec1) * 180) / Math.PI).toBeCloseTo(0.75, 9)
  })

  it('the hour hand is the minute hand divided by 12', () => {
    for (const c of [0, 1234, 5000, 20000, 40000]) {
      const s = createState()
      setScene(s, { clock: c })
      const p = poseOf(s)
      expect(p.hourHand / -TAU).toBeCloseTo((c % 43200) / 43200, 6)
      expect(p.minuteHand / -TAU).toBeCloseTo((c % 3600) / 3600, 6)
    }
    expect(formatClock(10 * 3600 + 8 * 60 + 36)).toBe('10:08:36')
    expect(formatClock(0)).toBe('12:00:00')
  })

  it('a full spring runs about 40 hours, then the watch stops with the balance resting', () => {
    const s = createState()
    setScene(s, { turns: WIND.fullTurns })
    expect(reserveHours(s)).toBeCloseTo(40, 9)
    advance(s, 39 * 3600)
    expect(s.stalled).toBe(false)
    expect(reserveHours(s)).toBeCloseTo(1, 1)
    advance(s, 2 * 3600)
    expect(s.stalled).toBe(true)
    expect(alive(s)).toBe(false)
    expect(s.turns).toBeCloseTo(WIND.fullTurns * 0.02 - 0, 1) // stops at the "empty" fraction
    const before = poseOf(s).clock
    advance(s, 600)
    expect(poseOf(s).clock).toBe(before)
    expect(flowSet(s).size).toBe(0)
    expect(dadKey(s)).toBe('empty')
  })

  it('torque and amplitude fall as the spring runs down', () => {
    expect(torqueFrac(1)).toBeCloseTo(1, 12)
    expect(torqueFrac(0.5)).toBeLessThan(torqueFrac(0.9))
    expect(torqueFrac(0.1)).toBeLessThan(torqueFrac(0.5))
    expect(targetAmp(1)).toBeCloseTo(deg(300), 12)
    expect(targetAmp(0.5)).toBeLessThan(targetAmp(1))
    expect(targetAmp(0)).toBe(0)
    const s = createState()
    setScene(s, { turns: WIND.fullTurns })
    advance(s, 20 * 3600)
    expect(s.amp).toBeLessThan(deg(300))
    expect(s.amp).toBeGreaterThan(deg(200))
  })

  it('stopping lets the swing die, and winding wakes it again', () => {
    const s = createState()
    setScene(s, { turns: 3 })
    s.running = false
    advance(s, 10)
    expect(s.stalled).toBe(true)
    const n = poseOf(s).n
    advance(s, 5)
    expect(poseOf(s).n).toBe(n)
    s.running = true
    advance(s, 0.1)
    expect(s.stalled).toBe(false)
    advance(s, 5)
    expect(poseOf(s).n).toBeGreaterThan(n + 20)
  })

  it('winding adds spring turns at the set speed, stops when full, and restarts an empty watch', () => {
    const s = createState()
    setScene(s, { turns: 0 })
    expect(alive(s)).toBe(false)
    s.winding = true
    advance(s, 1)
    expect(s.turns).toBeCloseTo(WIND.turnsPerSecond, 3) // the watch also runs, a hair less
    expect(s.windPos).toBeCloseTo(WIND.turnsPerSecond * TAU, 9)
    advance(s, 20)
    expect(s.turns).toBeCloseTo(WIND.fullTurns, 3)
    const wp = s.windPos
    advance(s, 5)
    expect(s.windPos).toBeCloseTo(wp, 2) // only replaces what the running movement uses
    expect(turnsFrac(s)).toBeGreaterThan(0.999)
    s.winding = false
    expect(alive(s)).toBe(true)
    advance(s, 5)
    expect(s.stalled).toBe(false)
  })

  it('fast time (600×) keeps everything consistent', () => {
    const s = createState()
    setScene(s, { turns: 5, clock: 0, speed: '600' })
    advance(s, 3600) // 6 real seconds at 600× = 1 hour of watch time
    const p = poseOf(s)
    expect(p.clock).toBeCloseTo(3600, -1)
    expect(p.blur).toBe(1)
  })
})
