import { describe, expect, it } from 'vitest'
import en from './i18n/en.json'
import th from './i18n/th.json'
import { advance, alignedCount, createState, dadKey, setScene } from './model'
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

type Patch = Parameters<typeof setScene>[1]

describe('lock cylinder data', () => {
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

  it('has texts for every dad line, view, control and readout', () => {
    for (const l of [th, en]) {
      for (const k of [
        'rest',
        'inserting',
        'blocked',
        'worn',
        'ready',
        'turning',
        'open',
        'pickRest',
        'pickTension',
        'pickSet',
        'pickOver',
        'pickOpen',
      ])
        expect(get(l, `dad.${k}`), k).toBeTypeOf('string')
      for (const v of VIEWS) expect(get(l, `view.${v.id}`), v.id).toBeTypeOf('string')
    }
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
      for (const k of ['mode', 'keyId', 'insert', 'turn', 'openCmd', 'pickPin', 'pickLift'])
        expect(s.state, `${s.id}.${k}`).toHaveProperty(k)
  })

  it('plays out as the text says', () => {
    const play = (n: number, seconds: number) => {
      const s = createState()
      setScene(s, tour[n].state as Patch)
      // run the step's timeline: actions apply at their time
      const actions = (tour[n].actions ?? []).filter((a) => 'set' in a)
      let t = 0
      while (t < seconds) {
        for (const a of actions)
          if ('set' in a && a.at >= t && a.at < t + 0.05) Object.assign(s, a.set)
        advance(s, 0.05)
        t += 0.05
      }
      return s
    }
    // 1–2: no key, the plug does not move even when turned
    expect(dadKey(play(0, 1))).toBe('rest')
    expect(play(1, 8).plug).toBeLessThanOrEqual(1)
    // 3: the key goes in and the five pins line up
    const k = play(2, 6)
    expect(alignedCount(k)).toBe(5)
    // 4: it turns
    expect(play(3, 8).plug).toBeGreaterThan(20)
    // 5: all the way to 90°
    expect(play(4, 6).plug).toBeCloseTo(90, 3)
    // 6–7: wrong and worn keys stay blocked
    const w = play(5, 6)
    expect(alignedCount(w)).toBe(1)
    expect(w.plug).toBeLessThanOrEqual(1)
    const o = play(6, 6)
    expect(alignedCount(o)).toBe(3)
    expect(o.plug).toBeLessThanOrEqual(1)
    // 8: the pick finishes the job
    const p = play(7, 18)
    expect(p.set.every(Boolean)).toBe(true)
    expect(p.plug).toBeCloseTo(90, 3)
  })

  it('opening a step cold gives the situation the text talks about', () => {
    for (const s of tour) {
      const st = createState()
      setScene(st, s.state as Patch)
      expect(st.plug, s.id).toBeLessThanOrEqual(1)
    }
    const a = createState()
    setScene(a, tour[3].state as Patch)
    expect(alignedCount(a)).toBe(5)
  })
})
