import { describe, expect, it } from 'vitest'
import { engineCutoff, engineGain, ignitionHz } from './audio'

describe('engine sound mapping', () => {
  it('fires twice per revolution (four-stroke, four cylinders)', () => {
    expect(ignitionHz(1500)).toBeCloseTo(50, 6)
    expect(ignitionHz(6000)).toBeCloseTo(200, 6)
  })

  it('opens the low-pass from 600 Hz idling to 2200 Hz at 6000 rpm, and clamps', () => {
    expect(engineCutoff(0)).toBe(600)
    expect(engineCutoff(6000)).toBe(2200)
    expect(engineCutoff(9000)).toBe(2200)
    expect(engineCutoff(3000)).toBeCloseTo(1400, 6)
  })

  it('gets louder with revs and 40% quieter with the clutch pressed', () => {
    expect(engineGain(4000, 0)).toBeGreaterThan(engineGain(1500, 0))
    expect(engineGain(3000, 1)).toBeCloseTo(engineGain(3000, 0) * 0.6, 9)
    expect(engineGain(3000, 5)).toBeCloseTo(engineGain(3000, 1), 9) // load is clamped
  })
})
