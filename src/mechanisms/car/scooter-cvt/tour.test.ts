import { describe, expect, it } from 'vitest'
import en from './i18n/en.json'
import th from './i18n/th.json'
import { LABEL_KINDS, NS, PART_IDS, partMeta } from './parts'
import { EXPLODE, VIEWS } from './spec'
import { tour } from './tour'
import { DAD_KEYS } from './model'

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

describe('scooter CVT data', () => {
  it('has seven steps with unique ids', () => {
    expect(tour).toHaveLength(7)
    expect(new Set(tour.map((s) => s.id)).size).toBe(7)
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
    for (const k of flat(th)) expect((get(th, k) as string).length, k).toBeGreaterThan(0)
  })
  it('every part has a name and a description, every dad line and view a text', () => {
    for (const kind of LABEL_KINDS)
      for (const l of [th, en]) {
        expect(get(l, `part.${kind}.name`), kind).toBeTypeOf('string')
        expect(get(l, `part.${kind}.desc`), kind).toBeTypeOf('string')
      }
    for (const id of PART_IDS) expect(partMeta(id).labelKey.startsWith(NS)).toBe(true)
    for (const d of DAD_KEYS) expect(get(en, `dad.${d}`), d).toBeTypeOf('string')
    for (const v of VIEWS) expect(get(en, `view.${v.id}`), v.id).toBeTypeOf('string')
  })
  it('refers only to real parts and views; part ids are kebab-case', () => {
    const views = new Set<string>(VIEWS.map((v) => v.id))
    const parts = new Set(PART_IDS)
    for (const id of PART_IDS) expect(id).toMatch(/^[a-z]+(-[a-z]+)*$/)
    for (const id of Object.keys(EXPLODE)) expect(parts.has(id), id).toBe(true)
    for (const s of tour) {
      if (typeof s.view === 'string') expect(views.has(s.view), s.id).toBe(true)
      for (const id of s.focus ?? []) expect(parts.has(id), id).toBe(true)
    }
  })
  it('every step sets its own speed, throttle, hill and grip', () => {
    for (const s of tour)
      for (const k of ['speed', 'throttle', 'slope', 'boost'])
        expect(s.state, `${s.id}.${k}`).toHaveProperty(k)
  })
})
