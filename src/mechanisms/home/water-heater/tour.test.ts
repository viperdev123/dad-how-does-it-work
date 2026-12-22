import { describe, expect, it } from 'vitest'
import en from './i18n/en.json'
import th from './i18n/th.json'
import { LABEL_KINDS, NS, PART_IDS, partMeta } from './parts'
import { VIEWS } from './spec'
import { tour } from './tour'
import { advance, createState, setScene, type ScenePatch } from './model'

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

describe('water heater tour data', () => {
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
    for (const key of flat(th)) {
      expect(String(get(th, key)).length, `th ${key}`).toBeGreaterThan(0)
      expect(String(get(en, key)).length, `en ${key}`).toBeGreaterThan(0)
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

  it('has i18n for controls, readouts, status chips, views, dad lines and spec lines', () => {
    const need = [
      ...['tap', 'knob', 'knob_off', 'knob_low', 'knob_mid', 'knob_high', 'inlet', 'elcb', 'test'],
      ...['testHint', 'earth', 'fault', 'jam'],
    ].map((k) => `ctrl.${k}`)
    need.push(
      ...[
        'out',
        'flow',
        'power',
        'current',
        'rise',
        'switch',
        'chamber',
        'ohm',
        'leak',
        'touch',
      ].map((k) => `readout.${k}`),
      'readout.body',
      ...['heating', 'lowflow', 'cutout', 'tripped', 'danger'].map((k) => `status.${k}`),
      ...VIEWS.map((v) => `view.${v.id}`),
      ...[
        'danger',
        'tripped',
        'cutout',
        'jam',
        'closed',
        'cold',
        'lowflow',
        'scald',
        'heating',
      ].map((k) => `dad.${k}`),
      ...['powerA', 'powerB', 'switchOn', 'cutout', 'relief', 'trip'].map((k) => `spec.${k}`),
      'switchState.open',
      'switchState.closed',
      'shortcut.tap',
      'name',
      'blurb',
    )
    for (const key of need) {
      expect(get(th, key), `th ${key}`).toBeTypeOf('string')
      expect(get(en, key), `en ${key}`).toBeTypeOf('string')
    }
  })

  it('refers only to real parts and views', () => {
    const views = new Set<string>(VIEWS.map((v) => v.id))
    const parts = new Set(PART_IDS)
    for (const s of tour) {
      if (typeof s.view === 'string') expect(views.has(s.view), s.id).toBe(true)
      for (const id of [...(s.focus ?? []), ...(s.isolate ?? [])])
        expect(parts.has(id), id).toBe(true)
      for (const a of s.actions ?? [])
        if ('focus' in a) for (const id of a.focus) expect(parts.has(id), id).toBe(true)
    }
  })

  it('every step sets every input, so #tour-N opens from any state', () => {
    for (const s of tour)
      for (const k of [
        'tap',
        'knob',
        'inletTemp',
        'elcbOn',
        'earthed',
        'fault',
        'jammed',
        'testHeld',
      ])
        expect(s.state, `${s.id}.${k}`).toHaveProperty(k)
  })

  it('setScene opens every step from a messy state', () => {
    for (const st of tour) {
      const s = createState()
      s.chamberTemp = 95
      s.cutoutOpen = true
      s.elcbOn = false
      setScene(s, st.state as ScenePatch)
      expect(s.elcbOn).toBe((st.state as ScenePatch).elcbOn)
      expect(s.cutoutOpen).toBe(false)
    }
  })

  it('step 2: the tap starts below the switching flow and the action opens it past it', () => {
    const st = tour[1]
    const s = createState()
    setScene(s, st.state as ScenePatch)
    expect(s.reed).toBe(false)
    expect(s.heating).toBe(false)
    const set = st.actions!.find((a) => 'set' in a) as { set: ScenePatch }
    setScene(s, { ...(st.state as ScenePatch), ...set.set })
    expect(s.reed).toBe(true)
    expect(s.heating).toBe(true)
  })

  it('step 4 goes from scalding to lukewarm', () => {
    const st = tour[3]
    const s = createState()
    setScene(s, st.state as ScenePatch)
    expect(s.chamberTemp).toBeGreaterThan(50)
    const set = st.actions!.find((a) => 'set' in a) as { set: ScenePatch }
    setScene(s, { ...(st.state as ScenePatch), ...set.set })
    expect(s.chamberTemp).toBeLessThan(38)
  })

  it('step 5 trips the cut-out within the step time at its slow speed', () => {
    const st = tour[4]
    const s = createState()
    setScene(s, st.state as ScenePatch)
    expect(s.heating).toBe(true)
    // 8 model seconds per real second at the default 0.5× animation speed, scaled by the step speed
    const modelPerSecond = 8 * (st.timeScale ?? 0.5)
    let t = 0
    while (!s.cutoutOpen && t < 20) {
      advance(s, modelPerSecond * 0.1, 0.1 * (st.timeScale ?? 0.5))
      t += 0.1
    }
    expect(s.cutoutOpen).toBe(true)
    expect(t).toBeLessThan(8)
  })

  it('step 6: the test button trips the breaker; the lever can be put back', () => {
    const st = tour[5]
    const s = createState()
    setScene(s, st.state as ScenePatch)
    s.testHeld = true
    advance(s, 1, 0.01)
    expect(s.elcbOn).toBe(false)
    s.testHeld = false
    s.elcbOn = true
    advance(s, 1, 0.01)
    expect(s.elcbOn).toBe(true)
  })

  it('step 7: no earth means a live body and no trip; adding the earth trips at once', () => {
    const st = tour[6]
    const s = createState()
    setScene(s, st.state as ScenePatch)
    advance(s, 20, 0.5)
    expect(s.elcbOn).toBe(true)
    expect(s.touchV).toBe(230)
    s.earthed = true
    advance(s, 1, 0.01)
    expect(s.elcbOn).toBe(false)
  })
})
