import { describe, expect, it } from 'vitest'
import en from './i18n/en.json'
import th from './i18n/th.json'
import { LABEL_KINDS, NS, PART_IDS, partMeta } from './parts'
import { VIEWS } from './spec'
import { tour } from './tour'
import { advance, createState, gForce, level, setScene } from './model'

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

describe('washing machine data', () => {
  it('has eight steps with unique ids', () => {
    expect(tour).toHaveLength(8)
    expect(new Set(tour.map((s) => s.id)).size).toBe(8)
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
      for (const k of [
        'running',
        'program',
        'loadKg',
        'spinRpm',
        'unbalanced',
        'phase',
        'level',
        'rpm',
        'w',
        'tempC',
      ])
        expect(s.state, `${s.id}.${k}`).toHaveProperty(k)
  })

  it('opening each step from cold gives the situation the text talks about', () => {
    const open = (i: number) => {
      const st = createState()
      setScene(st, tour[i].state as Patch)
      return st
    }
    expect(open(1).valve).toBe(true)
    expect(open(2).heater).toBe(true)
    const tumble = open(3)
    expect(gForce(tumble)).toBeGreaterThan(0.7)
    expect(gForce(tumble)).toBeLessThan(1)
    expect(open(4).phase).toBe('wash')
    const drain = open(5)
    expect(drain.pump).toBe(true)
    advance(drain, 20)
    expect(level(drain)).toBeLessThan(0.12)
    const spin = open(6)
    expect(gForce(spin)).toBeGreaterThan(250)
    expect(spin.stick).toBe(1)
    const wob = open(7)
    expect(wob.unbalanced).toBe(true)
    expect(wob.phase).toBe('spin')
  })
})
