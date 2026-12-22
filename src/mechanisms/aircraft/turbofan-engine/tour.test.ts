import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import type { LookSystem } from '@/stage/looks'
import { buildEngine } from './build'
import en from './i18n/en.json'
import th from './i18n/th.json'
import { createState, setScene } from './model'
import { LABEL_KINDS, NS, PART_IDS, partMeta } from './parts'
import { poseEngine, streakColor } from './pose'
import { STREAKS, VIEWS } from './spec'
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

/** just enough of the look system to build the scene without a renderer */
const stubLooks = () =>
  ({
    look: 'studio',
    material: () => new THREE.MeshStandardMaterial(),
    mesh(geo: THREE.BufferGeometry) {
      return new THREE.Mesh(geo, new THREE.MeshStandardMaterial())
    },
    adopt() {},
  }) as unknown as LookSystem

describe('turbofan data', () => {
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
    for (const id of PART_IDS) {
      expect(partMeta(id).labelKey.startsWith(NS)).toBe(true)
      expect(id).toMatch(/^[a-z]+(-[a-z]+)*$/)
    }
  })

  it('every view and readout label exists in both languages', () => {
    for (const v of VIEWS)
      for (const l of [th, en]) expect(get(l, `view.${v.id}`), v.id).toBeTypeOf('string')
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

  it('every step sets its own throttle and switches', () => {
    for (const s of tour)
      for (const k of ['throttle', 'highlightBypass', 'showAirflow'])
        expect(s.state, `${s.id}.${k}`).toHaveProperty(k)
  })

  it('opening a step from any state gives a settled engine', () => {
    const s = createState()
    setScene(s, { throttle: 100, highlightBypass: true })
    expect(s.n1).toBeCloseTo(1, 9)
    expect(s.highlightBypass).toBe(true)
  })
})

describe('scene', () => {
  it('has every part once, all attached to the root, each with a real size', () => {
    const sc = buildEngine(stubLooks())
    expect(sc.parts.map((p) => p.id).sort()).toEqual([...PART_IDS].sort())
    sc.root.updateMatrixWorld(true)
    for (const p of sc.parts) {
      let o: THREE.Object3D | null = p.object
      let attached = false
      while (o) {
        if (o === sc.root) attached = true
        o = o.parent
      }
      expect(attached, p.id).toBe(true)
      const b = new THREE.Box3().setFromObject(p.object)
      expect(b.isEmpty(), p.id).toBe(false)
      for (const v of [b.min, b.max]) expect(Number.isFinite(v.x + v.y + v.z), p.id).toBe(true)
    }
  })

  it('keeps the draw calls low and uses instancing for the blade rows', () => {
    const sc = buildEngine(stubLooks())
    let calls = 0
    let instanced = 0
    sc.root.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) calls++
      if ((o as THREE.InstancedMesh).isInstancedMesh) instanced++
    })
    expect(calls).toBeLessThan(90)
    expect(instanced).toBeGreaterThan(20)
  })

  it('the engine sits along X inside the nacelle, fan 3 m across', () => {
    const sc = buildEngine(stubLooks())
    sc.root.updateMatrixWorld(true)
    const box = (id: string) =>
      new THREE.Box3().setFromObject(sc.parts.find((p) => p.id === id)!.object)
    const fan = box('fan-blades')
    expect(fan.max.y - fan.min.y).toBeGreaterThan(5.8)
    expect(fan.max.y - fan.min.y).toBeLessThan(6.2)
    const nac = box('nacelle')
    expect(nac.min.y).toBeLessThan(fan.min.y)
    expect(nac.max.y).toBeGreaterThan(fan.max.y)
    expect(nac.max.x).toBeGreaterThan(box('core-casing').max.x - 1.5)
    // the core never pokes out of the nacelle
    const core = box('core-casing')
    expect(core.max.y).toBeLessThan(nac.max.y)
  })

  it('poses without errors and the glow follows the gas temperature', () => {
    const sc = buildEngine(stubLooks())
    const cold = createState()
    setScene(cold, { throttle: 0 })
    poseEngine(sc, cold)
    const liner = () =>
      (sc.materials.get('combustor-liner') as THREE.MeshStandardMaterial).emissiveIntensity
    const idle = liner()
    const hot = createState()
    setScene(hot, { throttle: 100 })
    poseEngine(sc, hot)
    expect(liner()).toBeGreaterThan(idle)
    expect(sc.streaks.lane.length).toBe(STREAKS.core + STREAKS.bypass)
    expect(sc.streaks.mesh.visible).toBe(true)
  })

  it('the streak colour runs cold blue to hot orange', () => {
    const c = new THREE.Color()
    streakColor(288, c)
    expect(c.b).toBeGreaterThan(c.r)
    streakColor(1500, c)
    expect(c.r).toBeGreaterThan(c.b)
  })
})
