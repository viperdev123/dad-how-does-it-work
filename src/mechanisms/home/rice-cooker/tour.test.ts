import { describe, expect, it } from 'vitest'
import en from './i18n/en.json'
import th from './i18n/th.json'
import { LABEL_KINDS, NS, PART_IDS, partMeta } from './parts'
import { VIEWS } from './spec'
import { tour } from './tour'
import { advance, createState, phase, setScene } from './model'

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

describe('rice cooker data', () => {
  it('has eight steps with unique ids and ends on the click', () => {
    expect(tour).toHaveLength(8)
    expect(new Set(tour.map((s) => s.id)).size).toBe(8)
    expect(tour[7].id).toBe('click')
    expect(tour[7].focus).toContain('ferrite-disc')
    expect(tour[7].focus).toContain('magnet')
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

  it('part ids are kebab-case', () => {
    for (const id of PART_IDS) expect(id).toMatch(/^[a-z]+(-[a-z]+)*$/)
  })

  it('refers only to real parts and views', () => {
    const views = new Set<string>(VIEWS.map((v) => v.id))
    const parts = new Set(PART_IDS)
    for (const s of tour) {
      if (typeof s.view === 'string') expect(views.has(s.view), s.id).toBe(true)
      for (const id of [...(s.focus ?? []), ...(s.isolate ?? [])])
        expect(parts.has(id), id).toBe(true)
    }
  })

  it('every step sets its own state so #tour-N works from cold', () => {
    for (const s of tour)
      for (const k of ['waterG', 'riceG', 'cook', 'lidOpen', 'tempC', 'absorb', 'gel', 'warm'])
        expect(s.state, `${s.id}.${k}`).toHaveProperty(k)
  })

  it('opening each step from cold gives the situation the text talks about', () => {
    const open = (i: number) => {
      const st = createState()
      setScene(st, tour[i].state as Parameters<typeof setScene>[1])
      return st
    }
    // 4: boiling is about to start
    const boil = open(3)
    advance(boil, 120)
    expect(boil.tempC).toBeCloseTo(100, 1)
    expect(phase(boil)).toBe('boiling')
    // 5: keep-warm mode with the lamp on
    const warm = open(4)
    expect(phase(warm)).toBe('warm')
    // 7: lever held down by the magnet
    expect(open(6).latched).toBe(true)
    // 8: the user (the tour) presses the lever and it clicks off by itself
    const last = open(7)
    expect(last.latched).toBe(false)
    last.cook = true
    let t = 0
    while (!last.tripped && t < 600) {
      advance(last, 1)
      t++
    }
    expect(last.tripped).toBe(true)
    expect(t).toBeLessThan(60)
  })
})
