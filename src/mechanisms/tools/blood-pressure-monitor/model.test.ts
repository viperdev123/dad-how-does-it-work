import { describe, expect, it } from 'vitest'
import {
  advance,
  amplitudeAt,
  arterialPressure,
  arteryOpen,
  beatOsc,
  computeResult,
  createState,
  dadKey,
  displayRows,
  envelope,
  flowSet,
  mapOf,
  measure,
  regimeOf,
  segmentsOf,
  setScene,
  step,
  type BpState,
} from './model'
import { DEVICE, MODEL, PHYS } from './spec'

const patient = (sbp: number, dbp: number, hr: number, tight = 100) => {
  const s = createState()
  setScene(s, { sbp, dbp, hr, tight })
  return s
}

describe('the envelope (the bell of pulse heights)', () => {
  it('peaks at the mean arterial pressure', () => {
    for (const [sbp, dbp] of [
      [120, 80],
      [150, 95],
      [100, 60],
    ]) {
      const map = mapOf(sbp, dbp)
      expect(envelope(map, sbp, dbp)).toBeCloseTo(1, 10)
      expect(envelope(map - 5, sbp, dbp)).toBeLessThan(1)
      expect(envelope(map + 5, sbp, dbp)).toBeLessThan(1)
      // maximum over a fine scan sits at MAP
      let best = 0
      let at = 0
      for (let p = 20; p < 250; p += 0.1) {
        const e = envelope(p, sbp, dbp)
        if (e > best) {
          best = e
          at = p
        }
      }
      expect(at).toBeCloseTo(map, 0)
    }
  })

  it('passes the fixed ratios exactly at the true systolic and diastolic pressures', () => {
    for (const [sbp, dbp] of [
      [120, 80],
      [165, 100],
      [95, 55],
    ]) {
      expect(envelope(sbp, sbp, dbp)).toBeCloseTo(PHYS.ratioSys, 10)
      expect(envelope(dbp, sbp, dbp)).toBeCloseTo(PHYS.ratioDia, 10)
    }
  })

  it('is never negative and fades far from MAP', () => {
    expect(envelope(0, 120, 80)).toBeGreaterThan(0)
    expect(envelope(240, 120, 80)).toBeLessThan(0.01)
    expect(amplitudeAt(0, { sbp: 120, dbp: 80, tight: 100 })).toBe(0)
  })

  it('maximum pulse height is A0 for a snug cuff and smaller for a loose one', () => {
    const s = patient(120, 80, 72)
    expect(amplitudeAt(mapOf(120, 80), s)).toBeCloseTo(PHYS.amp0, 6)
    const loose = patient(120, 80, 72, 40)
    expect(amplitudeAt(mapOf(120, 80) / 0.91, loose)).toBeLessThan(PHYS.amp0)
  })
})

describe('the artery', () => {
  it('the arterial wave averages MAP', () => {
    for (const [sbp, dbp] of [
      [120, 80],
      [160, 100],
    ]) {
      let sum = 0
      const n = 4000
      for (let i = 0; i < n; i++) sum += arterialPressure((i + 0.5) / n, sbp, dbp)
      expect(sum / n).toBeCloseTo(mapOf(sbp, dbp), 0)
    }
  })

  it('the wave stays between the diastolic and the systolic pressure', () => {
    let lo = Infinity
    let hi = -Infinity
    for (let i = 0; i < 1000; i++) {
      const v = arterialPressure(i / 1000, 120, 80)
      lo = Math.min(lo, v)
      hi = Math.max(hi, v)
    }
    expect(lo).toBeGreaterThanOrEqual(80 - 1e-9)
    expect(hi).toBeCloseTo(120, 3)
  })

  it('the pulse on the cuff has no average', () => {
    let sum = 0
    for (let i = 0; i < 4000; i++) sum += beatOsc((i + 0.5) / 4000)
    expect(Math.abs(sum / 4000)).toBeLessThan(1e-6)
  })

  it('is occluded above systolic, turbulent between, free below diastolic', () => {
    expect(regimeOf(150, 120, 80)).toBe('occluded')
    expect(regimeOf(120, 120, 80)).toBe('occluded')
    expect(regimeOf(100, 120, 80)).toBe('turbulent')
    expect(regimeOf(80, 120, 80)).toBe('turbulent')
    expect(regimeOf(60, 120, 80)).toBe('free')
  })

  it('stays shut at every moment of the beat when the cuff is above systolic', () => {
    for (let i = 0; i < 100; i++) {
      const pa = arterialPressure(i / 100, 120, 80)
      expect(arteryOpen(pa, 150)).toBeLessThan(0.01)
    }
  })

  it('opens only around the peak of the beat in the turbulent range, and stays open below diastolic', () => {
    const openAt = (p: number) =>
      Array.from({ length: 100 }, (_, i) => arteryOpen(arterialPressure(i / 100, 120, 80), p))
    const mid = openAt(105)
    expect(Math.max(...mid)).toBeGreaterThan(0.9)
    expect(Math.min(...mid)).toBeLessThan(0.1)
    expect(Math.min(...openAt(60))).toBeGreaterThan(0.99)
  })
})

describe('the device cycle', () => {
  it('inflates to systolic + 30 and holds', () => {
    const s = patient(120, 80, 72)
    s.running = true
    let guard = 0
    while (s.phase !== 'hold' && guard++ < 5000) step(s, MODEL.maxStep)
    expect(s.phase).toBe('hold')
    expect(s.pBase).toBeCloseTo(150, 6)
    expect(s.pBase).toBeCloseTo(s.sbp + DEVICE.targetMargin, 6)
    // the inflation rate is the pump rate
    const t = patient(120, 80, 72)
    t.running = true
    advance(t, 2)
    expect(t.pBase).toBeCloseTo(DEVICE.inflateRate * 2, 1)
  })

  it('bleeds at 3 mmHg per second', () => {
    const s = patient(120, 80, 72)
    setScene(s, { cuffP: 140 })
    expect(s.phase).toBe('deflate')
    const p0 = s.pBase
    advance(s, 5)
    expect(p0 - s.pBase).toBeCloseTo(DEVICE.bleedRate * 5, 2)
    expect(DEVICE.bleedRate).toBe(3)
  })

  it('the artery is squeezed shut during the hold and blood stops', () => {
    const s = patient(120, 80, 72)
    setScene(s, { cuffP: 150 })
    expect(s.phase).toBe('hold')
    let flow = 0
    for (let i = 0; i < 200; i++) {
      step(s, MODEL.maxStep)
      flow = Math.max(flow, s.flow)
    }
    expect(flow).toBeLessThan(0.02)
  })

  it('the pulses on the cuff follow the envelope', () => {
    const s = patient(120, 80, 72)
    setScene(s, { cuffP: 125 })
    let peak = 0
    for (let i = 0; i < 100; i++) {
      step(s, MODEL.maxStep)
      peak = Math.max(peak, s.beatsA.at(-1) ?? 0)
    }
    expect(s.beatsA.length).toBeGreaterThan(5)
    // pulses grow as the cuff falls toward MAP
    expect(s.beatsA.at(-1)!).toBeGreaterThan(s.beatsA[0])
    expect(peak).toBeLessThan(PHYS.amp0 * 1.05)
  })

  it('stopping halfway dumps the air and nothing is reported', () => {
    const s = patient(120, 80, 72)
    setScene(s, { cuffP: 140 })
    s.running = false
    advance(s, 8)
    expect(s.phase).toBe('idle')
    expect(s.pBase).toBe(0)
    expect(s.result).toBeNull()
  })

  it('tells the phases apart for dad', () => {
    const s = patient(120, 80, 72)
    expect(dadKey(s)).toBe('rest')
    setScene(s, { cuffP: 90 })
    expect(['pulses', 'peak', 'fade']).toContain(dadKey(s))
    setScene(s, { cuffP: 145 })
    expect(dadKey(s)).toBe('bleed')
    setScene(s, { cuffP: 60, inflating: true })
    expect(s.phase).toBe('inflate')
    expect(dadKey(s)).toBe('inflate')
    expect(flowSet(s).has('inflate')).toBe(true)
    setScene(s, {})
    measure(s)
    expect(dadKey(s)).toBe('done')
  })
})

describe('the oscillometric result', () => {
  const cases: [string, number, number, number][] = [
    ['normal', 120, 80, 72],
    ['high', 160, 100, 80],
    ['very high', 190, 115, 95],
    ['low', 100, 60, 65],
    ['wide pulse pressure', 150, 60, 70],
    ['narrow pulse pressure', 110, 90, 70],
    ['slow heart', 125, 78, 50],
    ['fast heart', 130, 85, 110],
  ]
  for (const [name, sbp, dbp, hr] of cases) {
    it(`reads back the true values within ±3 mmHg: ${name} (${sbp}/${dbp}, ${hr}/min)`, () => {
      const s = patient(sbp, dbp, hr)
      const r = measure(s)
      expect(r, 'no result').not.toBeNull()
      expect(Math.abs(r!.sys - sbp)).toBeLessThanOrEqual(3)
      expect(Math.abs(r!.dia - dbp)).toBeLessThanOrEqual(3)
      expect(Math.abs(r!.map - mapOf(sbp, dbp))).toBeLessThanOrEqual(3)
      expect(r!.sys).toBeGreaterThan(r!.map)
      expect(r!.map).toBeGreaterThan(r!.dia)
      expect(Math.abs(r!.pulse - hr)).toBeLessThanOrEqual(1.5)
    })
  }

  it('the maximum of the recorded pulses sits at MAP', () => {
    const s = patient(130, 85, 72)
    measure(s)
    let idx = 0
    for (let i = 1; i < s.beatsA.length; i++) if (s.beatsA[i] > s.beatsA[idx]) idx = i
    expect(Math.abs(s.beatsP[idx] - mapOf(130, 85))).toBeLessThan(3)
  })

  it('the beats are recorded in order of falling pressure', () => {
    const s = patient(120, 80, 72)
    measure(s)
    for (let i = 1; i < s.beatsP.length; i++) expect(s.beatsP[i]).toBeLessThan(s.beatsP[i - 1])
    expect(s.beatsA.length).toBeGreaterThan(15)
  })

  it('a loose cuff over-reads', () => {
    const snug = measure(patient(120, 80, 72, 100))!
    const loose = measure(patient(120, 80, 72, 40))!
    expect(loose.sys).toBeGreaterThan(snug.sys + 3)
    expect(loose.dia).toBeGreaterThan(snug.dia + 2)
  })

  it('computeResult gives null when there is no crossing', () => {
    expect(computeResult([100, 99, 98], [1, 2, 3], [0, 1, 2])).toBeNull()
    // maximum on the very first beat: no systolic crossing
    expect(
      computeResult([100, 98, 96, 94, 92, 90], [3, 2.8, 2.5, 2, 1.5, 1], [0, 1, 2, 3, 4, 5]),
    ).toBeNull()
  })

  it('the display shows the result, dashes at rest and Err on a failure', () => {
    const s = patient(120, 80, 72)
    expect(displayRows(s)).toEqual(['---', '---', '---'])
    setScene(s, { cuffP: 100 })
    expect(displayRows(s)[0]).toBe(String(Math.round(s.pCuff)).padStart(3, ' '))
    measure(s)
    const rows = displayRows(s)
    expect(Number(rows[0])).toBe(Math.round(s.result!.sys))
    expect(Number(rows[1])).toBe(Math.round(s.result!.dia))
    expect(Number(rows[2])).toBe(Math.round(s.result!.pulse))
    s.result = null
    s.error = true
    expect(displayRows(s)[0]).toBe('Err')
  })
})

describe('setScene', () => {
  it('clamps the patient and keeps the diastolic below the systolic', () => {
    const s = createState()
    setScene(s, { sbp: 95, dbp: 115, hr: 300, tight: 10 })
    expect(s.hr).toBe(MODEL.hrMax)
    expect(s.tight).toBe(MODEL.tightMin)
    expect(s.dbp).toBeLessThanOrEqual(s.sbp - PHYS.minPulsePressure)
  })

  it('opens at any pressure and holds the beats so far', () => {
    const states: BpState[] = [0, 1, 2].map(() => createState())
    setScene(states[0], { sbp: 128, dbp: 82, cuffP: 100 })
    setScene(states[1], { sbp: 128, dbp: 82, cuffP: 100 })
    expect(states[0].phase).toBe('deflate')
    expect(states[0].pBase).toBeLessThanOrEqual(100)
    expect(states[0].beatsA.length).toBeGreaterThan(3)
    // deterministic: the same scene twice is the same
    expect(states[0].beatsA).toEqual(states[1].beatsA)
    setScene(states[2], { cuffP: undefined })
    expect(states[2].phase).toBe('idle')
    expect(states[2].beatsA).toHaveLength(0)
  })

  it('segments of the 7-segment characters', () => {
    expect(segmentsOf('8')).toEqual([true, true, true, true, true, true, true])
    expect(segmentsOf('1')).toEqual([false, true, true, false, false, false, false])
    expect(segmentsOf(' ').some(Boolean)).toBe(false)
    expect(segmentsOf('-')).toEqual([false, false, false, false, false, false, true])
  })
})
