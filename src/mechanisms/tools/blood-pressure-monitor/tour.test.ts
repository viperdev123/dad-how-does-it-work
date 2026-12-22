import { describe, expect, it } from 'vitest'
import en from './i18n/en.json'
import th from './i18n/th.json'
import { LABEL_KINDS, NS, PART_IDS, partMeta } from './parts'
import { VIEWS } from './spec'
import { tour } from './tour'
import { advance, createState, mapOf, regimeNow, setScene } from './model'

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
const scene = (patch: object) => {
  const s = createState()
  setScene(s, patch as Parameters<typeof setScene>[1])
  return s
}

describe('blood pressure monitor data', () => {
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
      for (const a of s.actions ?? []) {
        if ('view' in a && typeof a.view === 'string') expect(views.has(a.view), s.id).toBe(true)
        if ('focus' in a) for (const id of a.focus) expect(parts.has(id), id).toBe(true)
      }
      for (const id of [...(s.focus ?? []), ...(s.isolate ?? [])])
        expect(parts.has(id), id).toBe(true)
    }
  })

  it('every step sets the patient so #tour-N works from cold', () => {
    for (const s of tour)
      for (const k of ['sbp', 'dbp', 'hr', 'tight'])
        expect(s.state, `${s.id}.${k}`).toHaveProperty(k)
  })

  it('the dad lines and readout texts used by the model exist in both languages', () => {
    for (const k of [
      'rest',
      'inflate',
      'squeezed',
      'bleed',
      'pulses',
      'peak',
      'fade',
      'open',
      'release',
      'done',
      'error',
    ])
      for (const l of [th, en]) expect(get(l, `dad.${k}`), k).toBeTypeOf('string')
    for (const k of ['occluded', 'turbulent', 'free'])
      for (const l of [th, en]) expect(get(l, `readout.flowState.${k}`), k).toBeTypeOf('string')
    for (const k of ['idle', 'inflate', 'hold', 'deflate', 'release', 'done'])
      for (const l of [th, en]) expect(get(l, `readout.phaseName.${k}`), k).toBeTypeOf('string')
  })

  it('opening each step from cold gives the situation the text talks about', () => {
    const st = tour.map((s) => scene(s.state!))
    // 1: at rest with the cuff empty, the artery open
    expect(st[0].phase).toBe('idle')
    expect(st[0].pBase).toBe(0)
    // 2: cuff above systolic, artery shut
    expect(regimeNow(st[1])).toBe('occluded')
    advance(st[1], 0.5)
    expect(st[1].flow).toBeLessThan(0.02)
    // 3: still above systolic, bleeding
    expect(regimeNow(st[2])).toBe('occluded')
    expect(st[2].phase).toBe('deflate')
    // 4: just above systolic, the first small pulses are in the graph
    expect(st[3].pBase).toBeGreaterThan(st[3].sbp)
    expect(st[3].beatsA.length).toBeGreaterThan(0)
    advance(st[3], 6)
    expect(regimeNow(st[3])).toBe('turbulent')
    // 5: above MAP, and reaches it while the step plays
    const map = mapOf(st[4].sbp, st[4].dbp)
    expect(st[4].pBase).toBeGreaterThan(map)
    const top = Math.max(...st[4].beatsA)
    advance(st[4], 4)
    expect(Math.max(...st[4].beatsA)).toBeGreaterThan(top)
    // 6: runs to a result
    advance(st[5], 20)
    expect(st[5].finished).toBe(true)
    expect(st[5].result).not.toBeNull()
  })
})
