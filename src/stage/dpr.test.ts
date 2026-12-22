import { describe, expect, it } from 'vitest'
import { AdaptiveDpr } from './dpr'

const run = (d: AdaptiveDpr, frameMs: number, seconds: number) => {
  const out: number[] = []
  for (let t = 0; t < seconds; t += frameMs / 1000) {
    const r = d.update(frameMs / 1000)
    if (r !== null) out.push(r)
  }
  return out
}

describe('AdaptiveDpr', () => {
  it('drops 0.25 per second while frames take more than 22ms, never below 1', () => {
    const d = new AdaptiveDpr(2)
    expect(run(d, 30, 6)).toEqual([1.75, 1.5, 1.25, 1])
    expect(d.dpr).toBe(1)
  })
  it('raises again only after 3 s of fast frames', () => {
    const d = new AdaptiveDpr(2)
    run(d, 30, 2.5)
    expect(d.dpr).toBe(1.5)
    expect(run(d, 8, 2.5)).toEqual([])
    expect(run(d, 8, 1.5)).toEqual([1.75])
  })
  it('stays put in the comfortable band and caps at max', () => {
    const d = new AdaptiveDpr(2)
    expect(run(d, 16, 10)).toEqual([])
    expect(run(d, 8, 10)).toEqual([])
    expect(d.dpr).toBe(2)
  })
})
