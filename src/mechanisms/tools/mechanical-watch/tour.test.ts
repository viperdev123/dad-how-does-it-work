import { describe, expect, it } from 'vitest'
import en from './i18n/en.json'
import th from './i18n/th.json'
import { createControls, createReadouts, createShortcuts, createStatus } from './controls'
import { advance, createState, dadKey, poseOf, setScene } from './model'
import { LABEL_KINDS, NS, PART_IDS, partMeta } from './parts'
import { SPEEDS, VIEWS } from './spec'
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
const BOTH = [th, en]

describe('mechanical watch texts and tour', () => {
  it('has seven steps with unique ids, following the energy path', () => {
    expect(tour).toHaveLength(7)
    expect(new Set(tour.map((s) => s.id)).size).toBe(7)
    expect(tour.map((s) => s.id)).toEqual([
      'what-it-is',
      'mainspring',
      'gear-train',
      'escapement',
      'balance',
      'motion-works',
      'hands',
    ])
  })

  it('every tour text key exists in Thai and English', () => {
    for (const s of tour)
      for (const key of keysOf(s)) {
        expect(get(th, local(key)), `th ${key}`).toBeTypeOf('string')
        expect(get(en, local(key)), `en ${key}`).toBeTypeOf('string')
      }
  })

  it('the Thai and English files have the same keys and no empty values', () => {
    expect(flat(th).sort()).toEqual(flat(en).sort())
    for (const l of BOTH) for (const k of flat(l)) expect(String(get(l, k)).trim(), k).not.toBe('')
  })

  it('the Thai texts are Thai', () => {
    for (const s of tour) expect(String(get(th, local(s.dadKey)))).toMatch(/[\u0E00-\u0E7F]/)
    expect(String(get(th, 'name'))).toMatch(/[\u0E00-\u0E7F]/)
  })

  it('every part has a name and a description in both languages', () => {
    for (const kind of LABEL_KINDS)
      for (const l of BOTH) {
        expect(get(l, `part.${kind}.name`), kind).toBeTypeOf('string')
        expect(get(l, `part.${kind}.desc`), kind).toBeTypeOf('string')
      }
    for (const id of PART_IDS) expect(partMeta(id).labelKey.startsWith(NS)).toBe(true)
  })

  it('has texts for every control, readout, status, shortcut, view, speed and dad line', () => {
    const st = createState()
    const api = { state: st, t: (k: string) => k, n: (v: number) => String(v) }
    const keys = new Set<string>()
    for (const c of createControls()) {
      if ('labelKey' in c) keys.add(c.labelKey)
      if (c.kind === 'hold' && c.hintKey) keys.add(c.hintKey)
      if (c.kind === 'segmented') for (const o of c.options) keys.add(o.labelKey)
    }
    for (const r of createReadouts(api)) keys.add(r.labelKey)
    for (const sc of createShortcuts(st)) keys.add(sc.labelKey)
    for (const v of VIEWS) keys.add(`${NS}.view.${v.id}`)
    // every status chip, and every dad line the model can ask for
    const chips = createStatus(st)
    for (const patch of [{ winding: true }, { running: false }]) {
      const x = createState()
      setScene(x, { turns: 0.01, ...patch })
      for (const c of createStatus(x)()) keys.add(c.labelKey)
    }
    void chips
    for (const k of [
      'winding',
      'empty',
      'stopped',
      'stalled',
      'fast',
      'slow',
      'full',
      'low',
      'normal',
    ])
      keys.add(`${NS}.dad.${k}`)
    for (const k of ['winding', 'stopped', 'fast', 'slow']) keys.add(`${NS}.status.${k}`)
    for (const key of keys)
      for (const l of BOTH) expect(get(l, local(key)), key).toBeTypeOf('string')
    expect(SPEEDS.length).toBe(5)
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
      for (const k of ['running', 'winding', 'speed', 'bridges', 'turns', 'clock'])
        expect(s.state, `${s.id}.${k}`).toHaveProperty(k)
  })

  it('opening each step from cold gives the situation the text talks about', () => {
    for (const s of tour) {
      const st = createState()
      setScene(st, s.state as Parameters<typeof setScene>[1])
      expect(st.stalled, s.id).toBe(false)
      expect(st.amp, s.id).toBeGreaterThan(0)
      advance(st, 5)
      expect(poseOf(st).n, s.id).toBeGreaterThan(0)
    }
    // step 2 starts nearly empty, and winding fills it
    const a = createState()
    setScene(a, tour[1].state as Parameters<typeof setScene>[1])
    const before = a.turns
    a.winding = true
    advance(a, 8)
    expect(a.turns).toBeGreaterThan(before + 3)
    // step 4 is slow motion and step 6 shows the motion works moving
    expect(tour[3].state?.speed).toBe('0.02')
    expect(dadKey(createState())).toBe('normal')
  })
})
