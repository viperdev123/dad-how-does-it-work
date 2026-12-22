import { describe, expect, it } from 'vitest'
import en from './i18n/en.json'
import th from './i18n/th.json'
import { LABEL_KINDS, NS, PART_IDS, partMeta } from './parts'
import { VIEWS } from './spec'
import { tour } from './tour'
import { advance, bodyTravel, createState, setScene } from './model'

const get = (o: unknown, path: string): unknown =>
  path.split('.').reduce<unknown>((a, k) => (a as Record<string, unknown> | undefined)?.[k], o)
const local = (key: string) => key.replace(`${NS}.`, '')
const keysOf = (s: (typeof tour)[number]) => {
  const out = [s.titleKey, s.dadKey, s.kidKey, s.detailKey, s.waitFor?.hintKey]
  for (const a of s.actions ?? []) if ('say' in a) out.push(a.key)
  return out.filter((k): k is string => !!k)
}
const flat = (o: unknown, p = ''): string[] =>
  Object.entries(o as object).flatMap(([k, v]) =>
    typeof v === 'object' ? flat(v, p + k + '.') : [p + k],
  )
type Patch = Parameters<typeof setScene>[1]

describe('shock absorber data', () => {
  it('has six steps with unique ids', () => {
    expect(tour).toHaveLength(6)
    expect(new Set(tour.map((s) => s.id)).size).toBe(6)
  })

  it('every tour text key exists in Thai and English', () => {
    for (const s of tour)
      for (const key of keysOf(s)) {
        expect(get(th, local(key)), `th ${key}`).toBeTypeOf('string')
        expect(get(en, local(key)), `en ${key}`).toBeTypeOf('string')
      }
  })

  it('the Thai and English files have the same keys', () => {
    expect(flat(th).sort()).toEqual(flat(en).sort())
  })

  it('every part has a name and a description in both languages', () => {
    for (const kind of LABEL_KINDS)
      for (const l of [th, en]) {
        expect(get(l, `part.${kind}.name`), kind).toBeTypeOf('string')
        expect(get(l, `part.${kind}.desc`), kind).toBeTypeOf('string')
      }
    for (const id of PART_IDS) {
      expect(partMeta(id).labelKey.startsWith(NS)).toBe(true)
      expect(id).toMatch(/^[a-z]+(-[a-z]+)*$/)
    }
  })

  it('the dad lines, views, readouts and controls all have text in both languages', () => {
    for (const k of [
      'rest',
      'road',
      'push',
      'noDamper',
      'noDamperRest',
      'compress',
      'rebound',
      'blowOff',
      'settling',
    ])
      for (const l of [th, en]) expect(get(l, `dad.${k}`), k).toBeTypeOf('string')
    for (const v of VIEWS)
      for (const l of [th, en]) expect(get(l, `view.${v.id}`), v.id).toBeTypeOf('string')
    for (const k of [
      'body',
      'force',
      'wheel',
      'road',
      'zeta',
      'osc',
      'speed',
      'flow',
      'spring',
      'gas',
      'freq',
      'rates',
      'energy',
    ])
      for (const l of [th, en]) expect(get(l, `readout.${k}`), k).toBeTypeOf('string')
  })

  it('refers only to real parts and views', () => {
    const views = new Set<string>(VIEWS.map((v) => v.id))
    const parts = new Set(PART_IDS)
    for (const s of tour) {
      if (typeof s.view === 'string') expect(views.has(s.view), s.id).toBe(true)
      for (const a of s.actions ?? []) {
        if ('view' in a && typeof a.view === 'string') expect(views.has(a.view), s.id).toBe(true)
        if ('focus' in a) for (const id of a.focus) expect(parts.has(id), id).toBe(true)
      }
      for (const id of [...(s.focus ?? []), ...(s.isolate ?? [])])
        expect(parts.has(id), id).toBe(true)
    }
  })

  it('every step sets its own state so #tour-N works from cold', () => {
    for (const s of tour)
      for (const k of ['roadType', 'speedKmh', 'damperOn', 'setting', 'preload', 'lead', 'kickMm'])
        expect(s.state, `${s.id}.${k}`).toHaveProperty(k)
  })

  it('opening each step from cold gives the situation the text talks about', () => {
    // step 1: no damper, the body starts lifted and keeps swinging
    const a = createState()
    setScene(a, tour[0].state as Patch)
    expect(a.damperOn).toBe(false)
    expect(bodyTravel(a)).toBeGreaterThan(0.02)
    advance(a, 10)
    let swing = 0
    for (let i = 0; i < 100; i++) {
      advance(a, 0.01)
      swing = Math.max(swing, Math.abs(bodyTravel(a)))
    }
    expect(swing).toBeGreaterThan(0.02)
    // …and the action turns the damper on later, which stops it
    a.damperOn = true
    advance(a, 4)
    expect(Math.abs(bodyTravel(a))).toBeLessThan(0.003)

    // steps 2–5: a bump or pothole arrives within a few seconds and the wheel reacts
    for (const i of [1, 2, 3, 4]) {
      const b = createState()
      setScene(b, tour[i].state as Patch)
      expect(b.damperOn, tour[i].id).toBe(true)
      let moved = 0
      for (let t = 0; t < 400; t++) {
        advance(b, 0.01)
        moved = Math.max(moved, Math.abs(b.vc))
      }
      expect(moved, tour[i].id).toBeGreaterThan(0.1)
    }

    // step 6: washboard with no damper rocks the car
    const c = createState()
    setScene(c, tour[5].state as Patch)
    advance(c, 8)
    let rock = 0
    for (let i = 0; i < 100; i++) {
      advance(c, 0.01)
      rock = Math.max(rock, Math.abs(bodyTravel(c)))
    }
    expect(rock).toBeGreaterThan(0.005)
  })

  it('the tour actions only set known state', () => {
    for (const s of tour)
      for (const a of s.actions ?? [])
        if ('set' in a)
          for (const k of Object.keys(a.set))
            expect(['damperOn', 'setting', 'roadType', 'speedKmh', 'preload']).toContain(k)
  })
})
