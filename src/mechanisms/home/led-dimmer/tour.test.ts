import { describe, expect, it } from 'vitest'
import en from './i18n/en.json'
import th from './i18n/th.json'
import { LABEL_KINDS, NS, PART_IDS } from './parts'
import { VIEWS } from './spec'
import { tour } from './tour'

const get = (o: unknown, path: string): unknown =>
  path.split('.').reduce<unknown>((a, k) => (a as Record<string, unknown> | undefined)?.[k], o)
const local = (key: string) => key.replace(`${NS}.`, '')
const flat = (o: unknown, p = ''): string[] =>
  Object.entries(o as object).flatMap(([k, v]) =>
    typeof v === 'object' ? flat(v, p + k + '.') : [p + k],
  )

describe('led dimmer data', () => {
  it('every tour text key exists in both languages', () => {
    for (const s of tour) {
      const keys = [s.titleKey, s.dadKey, s.kidKey, s.detailKey]
      for (const a of s.actions ?? []) if ('say' in a) keys.push(a.key)
      for (const key of keys.filter((k): k is string => !!k))
        for (const l of [th, en]) expect(get(l, local(key)), key).toBeTypeOf('string')
    }
  })

  it('Thai and English have the same keys', () => {
    expect(flat(th).sort()).toEqual(flat(en).sort())
  })

  it('has names for all parts and refers only to real parts and views', () => {
    for (const kind of LABEL_KINDS)
      for (const l of [th, en]) expect(get(l, `part.${kind}.name`), kind).toBeTypeOf('string')
    const views = new Set<string>(VIEWS.map((v) => v.id))
    for (const s of tour) {
      if (typeof s.view === 'string') expect(views.has(s.view), s.id).toBe(true)
      for (const id of s.focus ?? []) expect(PART_IDS).toContain(id)
      for (const a of s.actions ?? []) {
        if ('view' in a && typeof a.view === 'string') expect(views.has(a.view)).toBe(true)
        if ('focus' in a) for (const id of a.focus) expect(PART_IDS).toContain(id)
      }
    }
  })
  it('views have labels', () => {
    for (const v of VIEWS) expect(get(en, `view.${v.id}`)).toBeTypeOf('string')
  })
})
