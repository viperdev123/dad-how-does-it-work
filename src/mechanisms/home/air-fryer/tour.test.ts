import { describe, expect, it } from 'vitest'
import en from './i18n/en.json'
import th from './i18n/th.json'
import { LABEL_KINDS, NS, PART_IDS, partMeta } from './parts'
import { VIEWS } from './spec'
import { tour } from './tour'
import { advance, createState, doneness, setScene } from './model'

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

describe('air fryer data', () => {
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
    for (const id of PART_IDS) expect(partMeta(id).labelKey.startsWith(NS)).toBe(true)
  })

  it('refers only to real parts and views', () => {
    const views = new Set<string>(VIEWS.map((v) => v.id))
    const parts = new Set(PART_IDS)
    for (const s of tour) {
      if (typeof s.view === 'string') expect(views.has(s.view), s.id).toBe(true)
      for (const a of s.actions ?? [])
        if ('view' in a && typeof a.view === 'string') expect(views.has(a.view), s.id).toBe(true)
      for (const id of [...(s.focus ?? []), ...(s.isolate ?? [])])
        expect(parts.has(id), id).toBe(true)
    }
  })

  it('every step sets its own state so #tour-N works from cold', () => {
    for (const s of tour)
      for (const k of ['running', 'setC', 'timerMin', 'basketIn', 'airC', 'foodC', 'dry', 'brown'])
        expect(s.state, `${s.id}.${k}`).toHaveProperty(k)
  })

  it('opening each step from cold gives the situation the text talks about', () => {
    for (const s of tour) {
      const st = createState()
      setScene(st, s.state as Parameters<typeof setScene>[1])
      expect(st.airC, s.id).toBeGreaterThanOrEqual(25)
    }
    // step 4: the surface is wet and still below boiling
    const a = createState()
    setScene(a, tour[3].state as Parameters<typeof setScene>[1])
    expect(a.surfC).toBeLessThan(100)
    expect(doneness(a)).toBe(0)
    advance(a, 60)
    expect(a.surfC).toBeGreaterThanOrEqual(99)
    // step 5: it starts mostly dry and browns within a couple of minutes
    const b = createState()
    setScene(b, tour[4].state as Parameters<typeof setScene>[1])
    advance(b, 180)
    expect(b.brown).toBeGreaterThan(0.2)
  })
})
