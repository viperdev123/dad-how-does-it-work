import { describe, expect, it } from 'vitest'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

type Json = { [k: string]: Json } | string

function flatten(o: Json, prefix = ''): Record<string, string> {
  if (typeof o === 'string') return { [prefix]: o }
  return Object.entries(o).reduce(
    (acc, [k, v]) => Object.assign(acc, flatten(v, prefix ? `${prefix}.${k}` : k)),
    {} as Record<string, string>,
  )
}

// every pair of th.json / en.json under src (web-level and per-mechanism)
function findPairs(dir: string, out: [string, string][] = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) findPairs(p, out)
    else if (name === 'th.json') out.push([p, join(dir, 'en.json')])
  }
  return out
}

const pairs = findPairs('src')

describe('i18n key parity', () => {
  it('finds the web-level and mechanism locale pairs', () => {
    expect(pairs.length).toBeGreaterThanOrEqual(2)
  })
  for (const [th, en] of pairs) {
    it(`${th} matches ${en} and has no empty values`, () => {
      const a = flatten(JSON.parse(readFileSync(th, 'utf8')))
      const b = flatten(JSON.parse(readFileSync(en, 'utf8')))
      expect(Object.keys(a).sort()).toEqual(Object.keys(b).sort())
      for (const [k, v] of [...Object.entries(a), ...Object.entries(b)]) {
        expect(v.trim(), k).not.toBe('')
      }
    })
  }
})
