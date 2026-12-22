import { describe, expect, it } from 'vitest'
import en from './i18n/en.json'
import th from './i18n/th.json'
import { LABEL_KINDS, NS, PART_IDS, partMeta } from './parts'
import { createState, setScene } from './model'
import { EXPLODE, VIEWS } from './spec'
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

describe('four-stroke engine data', () => {
  it('has ten steps with unique ids', () => {
    expect(tour).toHaveLength(10)
    expect(new Set(tour.map((s) => s.id)).size).toBe(10)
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
    for (const key of flat(th)) expect(get(th, key) as string, key).not.toBe('')
  })

  it('every part has a name and a description in both languages', () => {
    for (const kind of LABEL_KINDS)
      for (const l of [th, en]) {
        expect(get(l, `part.${kind}.name`), kind).toBeTypeOf('string')
        expect(get(l, `part.${kind}.desc`), kind).toBeTypeOf('string')
      }
    for (const id of PART_IDS) expect(partMeta(id).labelKey.startsWith(NS)).toBe(true)
  })

  it('part ids are kebab-case and the exploded view only names real parts', () => {
    for (const id of PART_IDS) expect(id).toMatch(/^[a-z]+(-[a-z]+)*$/)
    for (const id of Object.keys(EXPLODE)) expect(PART_IDS).toContain(id)
  })

  it('the controls, readouts, views, strokes and statuses have text', () => {
    for (const key of [
      'ctrl.rpm',
      'ctrl.throttle',
      'ctrl.ignition',
      'ctrl.mode',
      'ctrl.modeRun',
      'ctrl.modeStep',
      'ctrl.next',
      'ctrl.nextHint',
      'status.noSpark',
      'shortcut.next',
      'shortcut.rpm',
      'stroke.intake',
      'stroke.compression',
      'stroke.power',
      'stroke.exhaust',
      'dad.intake',
      'dad.compression',
      'dad.power',
      'dad.exhaust',
      'dad.misfire',
    ])
      for (const l of [th, en]) expect(get(l, key), key).toBeTypeOf('string')
    for (const v of VIEWS)
      for (const l of [th, en]) expect(get(l, `view.${v.id}`)).toBeTypeOf('string')
  })

  it('refers only to real parts and views', () => {
    const views = new Set<string>(VIEWS.map((v) => v.id))
    const parts = new Set(PART_IDS)
    for (const s of tour) {
      if (typeof s.view === 'string') expect(views.has(s.view), s.id).toBe(true)
      for (const a of s.actions ?? [])
        if ('view' in a && typeof a.view === 'string') expect(views.has(a.view)).toBe(true)
      for (const id of [...(s.focus ?? []), ...(s.isolate ?? [])])
        expect(parts.has(id), id).toBe(true)
    }
  })

  it('every step sets its own speed, throttle, spark, mode and crank angle', () => {
    for (const s of tour)
      for (const k of ['rpm', 'throttle', 'ignition', 'mode', 'angle'])
        expect(s.state, `${s.id}.${k}`).toHaveProperty(k)
  })

  it('each stroke step plays exactly one stroke and stops at its end', () => {
    const ends = { intake: 180, compression: 360, power: 540, exhaust: 0 }
    for (const id of Object.keys(ends) as (keyof typeof ends)[]) {
      const step = tour.find((s) => s.id === id)!
      const s = createState()
      setScene(s, step.state as Parameters<typeof setScene>[1])
      expect(s.mode).toBe('step')
      expect(s.angle + s.stepLeft).toBe(ends[id] === 0 ? 720 : ends[id])
    }
  })
})
