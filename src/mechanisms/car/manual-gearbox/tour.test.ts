import { describe, expect, it } from 'vitest'
import th from './i18n/th.json'
import en from './i18n/en.json'
import { NS, PART_IDS } from './parts'
import { VIEWS } from './spec'
import { tour } from './tour'
import { advance, createState, requestGear, setGear } from './model'

const get = (o: unknown, path: string): unknown =>
  path.split('.').reduce<unknown>((a, k) => (a as Record<string, unknown> | undefined)?.[k], o)
const local = (key: string) => key.replace(`${NS}.`, '')
const keysOf = (s: (typeof tour)[number]) => {
  const out = [s.titleKey, s.dadKey, s.kidKey, s.detailKey, s.waitFor?.hintKey]
  for (const a of s.actions ?? []) if ('say' in a) out.push(a.key)
  return out.filter((k): k is string => !!k)
}

describe('manual gearbox tour data', () => {
  it('has nine steps with unique ids', () => {
    expect(tour).toHaveLength(9)
    expect(new Set(tour.map((s) => s.id)).size).toBe(9)
  })

  it('every text key exists in Thai and English', () => {
    for (const s of tour)
      for (const key of keysOf(s)) {
        expect(get(th, local(key)), `th ${key}`).toBeTypeOf('string')
        expect(get(en, local(key)), `en ${key}`).toBeTypeOf('string')
      }
  })

  it('refers only to real parts and views', () => {
    const views = new Set(VIEWS.map((v) => v.id))
    const parts = new Set(PART_IDS)
    for (const s of tour) {
      if (typeof s.view === 'string') expect(views.has(s.view as never), s.id).toBe(true)
      for (const id of [...(s.focus ?? []), ...(s.isolate ?? [])])
        expect(parts.has(id), id).toBe(true)
      for (const a of s.actions ?? []) {
        if ('focus' in a) for (const id of a.focus) expect(parts.has(id), id).toBe(true)
        if ('view' in a && typeof a.view === 'string') expect(views.has(a.view as never)).toBe(true)
      }
    }
  })

  it('every step sets gear and rpm itself, so #tour-N works from a cold start', () => {
    for (const s of tour) {
      expect(s.state, s.id).toHaveProperty('gear')
      expect(s.state, s.id).toHaveProperty('rpm')
    }
  })

  it('setGear jumps straight to a settled gear at the right speed', () => {
    const s = createState()
    s.rpm = 2500
    setGear(s, '3')
    expect(s.engaged).toBe('3')
    expect(s.clutch).toBe(0)
    advance(s, 0.5)
    expect(s.engaged).toBe('3')
    setGear(s, 'N')
    expect(s.engaged).toBe('N')
    expect(s.wOut).toBe(0)
  })

  it('step 5 (N → 1 from rest) completes on its own', () => {
    const s = createState()
    s.rpm = 1500
    setGear(s, 'N')
    requestGear(s, '1')
    advance(s, 6)
    expect(s.engaged).toBe('1')
  })

  it('step 7 shifts 1→2→3→4→5 at its action times', () => {
    const s = createState()
    s.rpm = 2500
    setGear(s, '1')
    let t = 0
    for (const [at, g] of [
      [1.5, '2'],
      [4.5, '3'],
      [7.5, '4'],
      [11.5, '5'],
    ] as const) {
      advance(s, at - t)
      t = at
      requestGear(s, g)
    }
    advance(s, 3 / 2) // actions run in tour time; the model runs ×timeBase while the user speed is 0.5
    expect(['4', '5']).toContain(s.engaged)
  })
})
