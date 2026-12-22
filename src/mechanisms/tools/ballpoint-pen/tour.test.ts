import { describe, expect, it } from 'vitest'
import en from './i18n/en.json'
import th from './i18n/th.json'
import { LABEL_KINDS, NS, PART_IDS, partMeta } from './parts'
import { VIEWS } from './spec'
import { tour } from './tour'
import { advance, createState, penLabel, setScene, type PenKind } from './model'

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

describe('ballpoint pen data', () => {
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
    for (const s of tour) {
      if (typeof s.view === 'string') expect(views.has(s.view), s.id).toBe(true)
      for (const a of s.actions ?? [])
        if ('view' in a && typeof a.view === 'string') expect(views.has(a.view), s.id).toBe(true)
      for (const id of s.focus ?? []) expect(PART_IDS).toContain(id)
    }
  })

  it('every step can be opened cold and the press steps do what they say', () => {
    for (const s of tour) {
      const st = createState()
      setScene(st, {
        pen: s.state?.pen as PenKind,
        write: s.state?.write as number,
        pressing: s.state?.pressing as boolean,
      })
      advance(st, 0.01)
      expect(Number.isFinite(st.p)).toBe(true)
    }
    // step 3: from the bottom of the first press, letting go locks it
    const a = createState()
    setScene(a, { pen: 'bottom-from-retracted', pressing: true })
    a.pressing = false
    advance(a, 2)
    expect(penLabel(a)).toBe('locked')
    // step 6: from the bottom of the second press, letting go retracts it
    const b = createState()
    setScene(b, { pen: 'bottom-from-locked', pressing: true })
    b.pressing = false
    advance(b, 2)
    expect(penLabel(b)).toBe('retracted')
  })
})
