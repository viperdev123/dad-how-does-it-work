import { describe, expect, it } from 'vitest'
import en from './i18n/en.json'
import th from './i18n/th.json'
import { advance, createState, setScene } from './model'
import { LABEL_KINDS, NS, PART_IDS, partMeta } from './parts'
import { VIEWS } from './spec'
import { tour } from './tour'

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

describe('water dispenser data', () => {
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

  it('the Thai and English files have the same keys and no empty text', () => {
    expect(flat(th).sort()).toEqual(flat(en).sort())
    for (const key of flat(th)) {
      expect(get(th, key) as string, key).not.toBe('')
      expect(get(en, key) as string, key).not.toBe('')
    }
  })

  it('every part has a name and a description in both languages', () => {
    for (const kind of LABEL_KINDS)
      for (const l of [th, en]) {
        expect(get(l, `part.${kind}.name`), kind).toBeTypeOf('string')
        expect(get(l, `part.${kind}.desc`), kind).toBeTypeOf('string')
      }
    for (const id of PART_IDS) expect(partMeta(id).labelKey.startsWith(NS)).toBe(true)
  })

  it('every view has a label, and the tour refers only to real parts and views', () => {
    const views = new Set<string>(VIEWS.map((v) => v.id))
    for (const v of views) {
      expect(get(th, `view.${v}`), v).toBeTypeOf('string')
      expect(get(en, `view.${v}`), v).toBeTypeOf('string')
    }
    for (const s of tour) {
      if (typeof s.view === 'string') expect(views.has(s.view), s.id).toBe(true)
      for (const id of s.focus ?? []) expect(PART_IDS.includes(id), `${s.id}:${id}`).toBe(true)
      for (const a of s.actions ?? []) {
        if ('view' in a && typeof a.view === 'string') expect(views.has(a.view)).toBe(true)
        if ('focus' in a) for (const id of a.focus) expect(PART_IDS.includes(id)).toBe(true)
      }
    }
  })

  it('every step sets its own state so #tour-N works from cold', () => {
    for (const s of tour)
      for (const k of [
        'ambientC',
        'hotC',
        'coldC',
        'bottleL',
        'coldOpen',
        'hotOpen',
        'lockReleased',
        'stuck',
      ])
        expect(s.state, `${s.id}.${k}`).toHaveProperty(k)
  })

  it('the steps open in the situation the text talks about', () => {
    const open = (i: number) => {
      const st = createState()
      setScene(st, tour[i].state as Parameters<typeof setScene>[1])
      return st
    }
    // 2: the compressor is on; 3: the heater is on
    expect(open(1).compOn).toBe(true)
    expect(open(2).heaterOn).toBe(true)
    // 5: the lock is still in
    expect(open(4).lockReleased).toBe(false)
    // 6: a welded thermostat keeps the heater on until the fuse goes
    const f = open(5)
    expect(f.heaterOn).toBe(true)
    advance(f, 300)
    expect(f.fuseBlown).toBe(true)
    // 1: pouring cold water brings bubbles
    const b = open(0)
    b.coldOpen = true
    advance(b, 10)
    expect(b.bub).toBeGreaterThan(1)
  })
})
