import { describe, expect, it } from 'vitest'
import en from './i18n/en.json'
import th from './i18n/th.json'
import { LABEL_KINDS, NS, PART_IDS, partMeta } from './parts'
import { VIEWS } from './spec'
import { tour } from './tour'
import { createState, setScene } from './model'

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

describe('air conditioner data', () => {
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
      for (const id of [...(s.focus ?? []), ...(s.isolate ?? [])])
        expect(parts.has(id), id).toBe(true)
    }
  })

  it('every step sets power, set point, outdoor temperature, fan, room temperature and compressor', () => {
    for (const s of tour)
      for (const k of ['power', 'setTemp', 'outTemp', 'fan', 'roomTemp', 'compOn'])
        expect(s.state, `${s.id}.${k}`).toHaveProperty(k)
  })

  it('setScene opens any step from a cold state', () => {
    for (const st of tour) {
      const s = createState()
      s.power = false
      const p = st.state as Parameters<typeof setScene>[1]
      setScene(s, p)
      expect(s.power).toBe(p.power)
      expect(s.roomTemp).toBe(p.roomTemp)
      expect(s.compOn).toBe(p.compOn)
      expect(s.qCool > 0).toBe(!!p.compOn)
    }
  })

  it('the explaining steps keep the compressor running for a while at their slow speed', () => {
    // steps 1-5: room 30 → stops at set − hyst; at the step speed this takes more than 20 s of display time
    for (const st of tour.slice(0, 5)) {
      const p = st.state as { roomTemp: number; setTemp: number }
      expect(p.roomTemp - p.setTemp).toBeGreaterThan(8)
      expect(st.timeScale).toBeLessThanOrEqual(0.3)
    }
  })
})
