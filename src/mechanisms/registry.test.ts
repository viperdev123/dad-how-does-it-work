import { describe, expect, it } from 'vitest'
import { byCategory, categories, mechanisms } from './registry'

describe('registry', () => {
  it('has unique kebab-case ids', () => {
    const ids = mechanisms.map((m) => m.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const id of ids) expect(id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/)
  })
  it('every mechanism belongs to a known category', () => {
    for (const m of mechanisms) expect(categories.map((c) => c.id)).toContain(m.category)
  })
  it('the ready mechanisms are listed in card order per category', () => {
    const ready = (c: 'car' | 'home' | 'aircraft' | 'tools') =>
      byCategory(c)
        .filter((m) => m.status === 'ready')
        .map((m) => m.id)
    expect(ready('car')).toEqual([
      'manual-gearbox',
      'disc-brake',
      'four-stroke-engine',
      'shock-absorber',
      'scooter-cvt',
    ])
    expect(ready('home')).toEqual([
      'air-conditioner',
      'electric-fan',
      'air-fryer',
      'washing-machine',
      'lock-cylinder',
      'rice-cooker',
      'water-heater',
      'hair-dryer',
      'vacuum-cleaner',
      'led-dimmer',
      'water-dispenser',
    ])
    expect(ready('aircraft')).toEqual(['turbofan-engine'])
    expect(ready('tools')).toEqual(['mechanical-watch', 'ballpoint-pen', 'blood-pressure-monitor'])
  })
})
