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
  it('the ready mechanisms are the gearbox and the disc brake, in card order', () => {
    const ready = mechanisms.filter((m) => m.status === 'ready').map((m) => m.id)
    expect(ready).toEqual(['manual-gearbox', 'disc-brake'])
    expect(
      byCategory('car')
        .map((m) => m.id)
        .slice(0, 2),
    ).toEqual(ready)
  })
})
