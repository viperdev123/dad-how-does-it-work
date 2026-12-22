import { describe, expect, it } from 'vitest'
import { TourEngine } from './TourEngine'
import type { TourHost, TourSnapshot, TourStep } from './types'

function fakeHost() {
  const log: string[] = []
  const state: Record<string, unknown> = {}
  const host: TourHost = {
    applyState: (p, instant) => {
      Object.assign(state, p)
      log.push(`state:${JSON.stringify(p)}:${instant ? 'i' : 'a'}`)
    },
    getState: (k) => state[k],
    view: (v, instant) =>
      log.push(`view:${typeof v === 'string' ? v : 'pose'}:${instant ? 'i' : 'a'}`),
    focus: (ids) => log.push(`focus:${ids.join(',')}`),
    dim: (on) => log.push(`dim:${on}`),
    isolate: (ids) => log.push(`isolate:${ids ? ids.join(',') : 'null'}`),
    caseMode: (m) => log.push(`case:${m}`),
    explode: (on) => log.push(`explode:${on}`),
    timeScale: (v) => log.push(`ts:${v}`),
  }
  return { host, log, state }
}

const steps: TourStep[] = [
  {
    id: 'a',
    titleKey: 'a.title',
    view: 'overview',
    state: { gear: 'N' },
    kidKey: 'a.kid',
    dadKey: 'a.dad',
    actions: [
      { at: 2, set: { gear: '1' } },
      { at: 3, say: 'dad', key: 'a.dad2' },
    ],
    waitFor: { key: 'gear', equals: '1', hintKey: 'a.hint' },
  },
  {
    id: 'b',
    titleKey: 'b.title',
    view: 'top',
    caseMode: 'closed',
    dadKey: 'b.dad',
    timeScale: 0.5,
  },
]

function setup(reduced = false) {
  const h = fakeHost()
  const snaps: TourSnapshot[] = []
  const engine = new TourEngine(steps, h.host, (s) => snaps.push(s), reduced)
  return { ...h, engine, snaps, last: () => snaps[snaps.length - 1] }
}

describe('TourEngine', () => {
  it('opens any step from its own state alone (instant jump)', () => {
    const t = setup()
    t.engine.start(1)
    expect(t.last().index).toBe(1)
    expect(t.log).toContain('case:closed')
    expect(t.log).toContain('view:top:i')
    expect(t.log).toContain('dim:false')
    expect(t.last().bubbles.map((b) => b.key)).toEqual(['b.dad'])
  })

  it('shows the kid first, then dad, then timed actions; never advances by itself', () => {
    const t = setup()
    t.engine.start(0)
    expect(t.last().bubbles.map((b) => b.key)).toEqual(['a.kid'])
    t.engine.update(1.5)
    expect(t.last().bubbles.map((b) => b.key)).toEqual(['a.kid', 'a.dad'])
    t.engine.update(0.6) // t = 2.1 → animated state change
    expect(t.log).toContain('state:{"gear":"1"}:a')
    t.engine.update(1)
    expect(t.last().bubbles.at(-1)?.key).toBe('a.dad2')
    t.engine.update(60)
    expect(t.last().index).toBe(0)
  })

  it('waits for the user, and the wait clears once the state matches', () => {
    const t = setup()
    t.engine.start(0)
    expect(t.last().waiting).toBe(true)
    expect(t.last().hintKey).toBe('a.hint')
    t.engine.update(2.1) // the step's own action does the shift
    expect(t.last().waiting).toBe(false)
    expect(t.last().hintKey).toBeNull()
  })

  it('goes back and forth, and replays a step from its start', () => {
    const t = setup()
    t.engine.start(0)
    t.engine.next()
    expect(t.last().index).toBe(1)
    t.engine.next() // clamped
    expect(t.last().index).toBe(1)
    t.engine.prev()
    expect(t.last().index).toBe(0)
    t.engine.update(5)
    t.engine.replay()
    expect(t.last().bubbles.map((b) => b.key)).toEqual(['a.kid'])
  })

  it('leaves the scene as it is on exit, but restores the user speed and clears effects', () => {
    const t = setup()
    t.engine.start(1)
    t.log.length = 0
    t.engine.stop()
    expect(t.last().active).toBe(false)
    expect(t.log).toContain('ts:null')
    expect(t.log).toContain('dim:false')
    expect(t.log.some((l) => l.startsWith('case:'))).toBe(false)
  })

  it('caps the speed and cuts the camera with reduced motion', () => {
    const t = setup(true)
    t.engine.start(1, false)
    expect(t.log).toContain('ts:0.3')
    expect(t.log).toContain('view:top:i')
  })
})
