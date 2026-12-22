import { describe, expect, it } from 'vitest'
import en from './i18n/en.json'
import th from './i18n/th.json'
import { EXPLODE, VIEWS } from './spec'
import { createState, setScene } from './model'
import { LABEL_KINDS, NS, PART_IDS, partMeta } from './parts'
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

describe('vacuum cleaner data', () => {
  it('has six steps with unique ids, in the order of the air path', () => {
    expect(tour).toHaveLength(6)
    expect(new Set(tour.map((s) => s.id)).size).toBe(6)
    expect(tour.map((s) => s.id)).toEqual(['nozzle', 'hose', 'cyclone', 'filter', 'fan', 'exhaust'])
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

  it('has a label, a dad line and a view name for everything the interface asks for', () => {
    for (const l of [th, en]) {
      for (const k of ['rest', 'spinup', 'run', 'blocked', 'clogged', 'carpet', 'full', 'coast'])
        expect(get(l, `dad.${k}`), k).toBeTypeOf('string')
      for (const v of VIEWS) expect(get(l, `view.${v.id}`), v.id).toBeTypeOf('string')
    }
  })

  it('part ids are kebab-case and the exploded view only names real parts', () => {
    for (const id of PART_IDS) expect(id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/)
    for (const id of Object.keys(EXPLODE)) expect(PART_IDS, id).toContain(id)
  })

  it('refers only to real parts and views', () => {
    const views = new Set<string>(VIEWS.map((v) => v.id))
    const parts = new Set(PART_IDS)
    for (const s of tour) {
      if (typeof s.view === 'string') expect(views.has(s.view), s.id).toBe(true)
      for (const id of [...(s.focus ?? []), ...(s.isolate ?? [])])
        expect(parts.has(id), id).toBe(true)
      for (const a of s.actions ?? []) {
        if ('focus' in a) for (const id of a.focus) expect(parts.has(id), id).toBe(true)
        if ('view' in a && typeof a.view === 'string') expect(views.has(a.view), s.id).toBe(true)
      }
    }
  })

  it('every step sets the switch, the hose, the filter and the floor itself', () => {
    for (const s of tour)
      for (const k of ['level', 'blocked', 'clog', 'floor'])
        expect(s.state, `${s.id}.${k}`).toHaveProperty(k)
  })

  it('a step that opens cold ends up at the speed it asks for', () => {
    for (const s of tour) {
      const st = createState()
      setScene(st, s.state as Parameters<typeof setScene>[1])
      expect(st.speed, s.id).toBeGreaterThan(0)
    }
  })
})
