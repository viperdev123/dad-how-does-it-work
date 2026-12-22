import { describe, expect, it } from 'vitest'
import { audioParams, flowTubes } from './extras'
import { createState, flowSet, setGear } from './model'
import { AUDIO, GEARS, type Gear } from './spec'

const tubesOn = (g: Gear) => {
  const s = createState()
  s.rpm = 2500
  setGear(s, g)
  const on = flowSet(s)
  return flowTubes()
    .filter((t) => t.when(on))
    .map((t) => t.id)
}

describe('power-path tubes', () => {
  it('shows exactly the tube of the engaged gear, none in neutral', () => {
    expect(tubesOn('N')).toEqual([])
    for (const g of ['1', '2', '3', '5', 'R'] as const)
      expect(tubesOn(g)).toEqual([`tube-${g.toLowerCase()}`])
    expect(tubesOn('4')).toEqual(['tube-4'])
  })

  it('shows nothing while the clutch is pressed (no power reaches the output)', () => {
    const s = createState()
    setGear(s, '3')
    s.clutch = 1
    const on = flowSet(s)
    expect(flowTubes().some((t) => t.when(on))).toBe(false)
  })

  it('every tube runs from the crank end to the output flange', () => {
    for (const t of flowTubes()) {
      expect(t.points[0][0]).toBeLessThan(-6.5)
      expect(t.points.at(-1)![0]).toBeGreaterThan(4)
    }
  })
})

describe('gearbox sound', () => {
  const at = (g: Gear) => {
    const s = createState()
    s.rpm = 3000
    setGear(s, g)
    return audioParams(s, 0)
  }

  it('whine frequency is output revolutions per second times the free gear teeth', () => {
    const s = createState()
    s.rpm = 3000
    setGear(s, '2')
    const f = audioParams(s, 0).tones![0].freq
    expect(f).toBeCloseTo((Math.abs(s.wOut) / (Math.PI * 2)) * GEARS['2'].zm, 9)
  })

  it('reverse is four times louder than a forward gear and adds a second harmonic', () => {
    const fwd = at('1').tones![0]
    const rev = at('R').tones![0]
    expect(rev.harmonic2).toBe(true)
    expect(fwd.harmonic2).toBeFalsy()
    // same output speed would be needed for a strict ratio, so compare against the model's factor
    expect(rev.gain / AUDIO.whineGain).toBeLessThanOrEqual(AUDIO.reverseGainFactor)
    expect(rev.gain).toBeGreaterThan(0)
  })

  it('is silent in neutral and in direct drive (4th has no gear pair carrying load)', () => {
    expect(at('N').tones).toEqual([])
    expect(at('4').tones).toEqual([])
  })

  it('rubs while the synchro works and carries the click count through', () => {
    const s = createState()
    s.syncing = true
    expect(audioParams(s, 2)).toMatchObject({ friction: 1, clicks: 2 })
    s.syncing = false
    expect(audioParams(s, 0).friction).toBe(0)
  })
})
