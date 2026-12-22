import { describe, expect, it } from 'vitest'
import {
  BIND_ORDER,
  advance,
  alignedCount,
  bindingPin,
  boltBack,
  boltFrac,
  canTurn,
  createState,
  dadKey,
  flowSet,
  gapOf,
  keyDepth,
  keyLift,
  keyPinLen,
  keyProfile,
  pickPercent,
  pinTarget,
  setScene,
  stackPose,
  tipX,
  type LockState,
} from './model'
import {
  BOLT,
  CAM,
  HOUSING,
  KEYS,
  KEY,
  KEY_TIP_FULL,
  MODEL,
  PICK,
  PINS,
  REST_Y,
  SHEAR_Y,
  TOL,
} from './spec'

/** a lock with the key fully in */
const withKey = (keyId: keyof typeof KEYS, extra: Parameters<typeof setScene>[1] = {}) => {
  const s = createState()
  setScene(s, { keyId, insert: 100, ...extra })
  return s
}

describe('the pins and the shear line', () => {
  it('the right pin lengths put the top of the key pin on the shear line when the key is in', () => {
    for (let i = 0; i < PINS.count; i++) {
      const lift = pinTarget(i)
      const top = REST_Y + lift + keyPinLen(i)
      expect(top).toBeCloseTo(SHEAR_Y, 9)
    }
  })

  it('the correct key lifts every pin exactly to its target', () => {
    const s = withKey('correct')
    for (let i = 0; i < PINS.count; i++) {
      expect(s.lift[i]).toBeCloseTo(pinTarget(i), 9)
      expect(gapOf(s, i)).toBeCloseTo(0, 9)
    }
    expect(alignedCount(s)).toBe(PINS.count)
  })

  it('the key cuts do not disturb their neighbours', () => {
    for (let i = 0; i < PINS.count; i++) {
      const u = KEY_TIP_FULL - PINS.x[i]
      expect(keyDepth(KEYS.correct, u)).toBeCloseTo(KEYS.correct[i] * PINS.step, 9)
    }
  })

  it('a lock with no key has every pin at rest and nothing aligned', () => {
    const s = createState()
    advance(s, 1)
    expect(s.lift.every((l) => l === 0)).toBe(true)
    expect(alignedCount(s)).toBe(0)
    expect(canTurn(s)).toBe(false)
  })

  it('at rest the driver pins sit across the shear line (inside the plug)', () => {
    const s = createState()
    for (let i = 0; i < PINS.count; i++) {
      const p = stackPose(s, i, HOUSING.chamberTop, PINS.driverLen)
      expect(p.driverBottom).toBeLessThan(SHEAR_Y)
      expect(p.driverTop).toBeGreaterThan(SHEAR_Y)
      expect(p.springLen).toBeGreaterThanOrEqual(0.2)
    }
  })

  it('with the right key the gap between key pin and driver pin is on the shear line', () => {
    const s = withKey('correct')
    for (let i = 0; i < PINS.count; i++) {
      const p = stackPose(s, i, HOUSING.chamberTop, PINS.driverLen)
      expect(p.keyTop).toBeCloseTo(SHEAR_Y, 9)
      expect(p.driverBottom).toBeCloseTo(SHEAR_Y, 9)
    }
  })

  it('the springs never go below solid height whatever the key', () => {
    for (const id of Object.keys(KEYS) as (keyof typeof KEYS)[]) {
      const s = withKey(id)
      for (let i = 0; i < PINS.count; i++)
        expect(
          stackPose(s, i, HOUSING.chamberTop, PINS.driverLen).springLen,
        ).toBeGreaterThanOrEqual(0.2)
    }
  })
})

describe('keys', () => {
  it('the profile points describe the same height as keyLift', () => {
    for (const cuts of Object.values(KEYS)) {
      const pts = keyProfile(cuts)
      expect(pts[0]).toEqual([0, 0])
      expect(pts[pts.length - 1][0]).toBeCloseTo(KEY.length, 9)
      for (let n = 1; n < pts.length; n++) {
        const [u0, h0] = pts[n - 1]
        const [u1, h1] = pts[n]
        const mid = (u0 + u1) / 2
        // the polyline follows the true profile closely (the tip chamfer is sampled densely)
        expect(Math.abs(keyLift(cuts, mid) - (h0 + h1) / 2)).toBeLessThan(0.01)
        expect(keyLift(cuts, u1)).toBeCloseTo(h1, 9)
      }
    }
  })

  it('a deeper cut means a lower key and a lower lift', () => {
    expect(keyLift([5, 5, 5, 5, 5], 1)).toBeLessThan(keyLift([0, 0, 0, 0, 0], 1))
  })
})

describe('turning with a key', () => {
  it('the correct key opens: plug turns to 90° and the bolt is fully back', () => {
    const s = withKey('correct')
    expect(canTurn(s)).toBe(true)
    expect(dadKey(s)).toBe('ready')
    s.openCmd = true
    advance(s, 3)
    expect(s.plug).toBeCloseTo(90, 6)
    expect(boltFrac(s)).toBeCloseTo(1, 9)
    expect(boltBack(s)).toBeCloseTo(BOLT.travel, 9)
    expect(dadKey(s)).toBe('open')
    expect(flowSet(s).has('turn')).toBe(true)
  })

  it('the bolt moves back by r × sin(angle)', () => {
    const s = withKey('correct', { turn: 30 })
    expect(s.plug).toBeCloseTo(30, 6)
    expect(boltBack(s)).toBeCloseTo(CAM.r * Math.sin(Math.PI / 6), 9)
    expect(BOLT.travel).toBe(CAM.r)
  })

  it('the wrong key aligns fewer than 5 pins and the plug is blocked', () => {
    const s = withKey('wrong', { turn: 90 })
    expect(alignedCount(s)).toBe(1)
    expect(canTurn(s)).toBe(false)
    expect(s.plug).toBeLessThanOrEqual(MODEL.blockedLash + 1e-9)
    expect(boltBack(s)).toBeLessThan(0.05)
    expect(dadKey(s)).toBe('blocked')
  })

  it('the worn key lines up 3 of 5 pins and still blocks', () => {
    const s = withKey('worn', { turn: 90 })
    expect(alignedCount(s)).toBe(3)
    expect(s.plug).toBeLessThanOrEqual(MODEL.blockedLash + 1e-9)
    expect(dadKey(s)).toBe('worn')
  })

  it('a cut off by 0.29 step still opens, 0.31 step does not', () => {
    const fit = (err: number) => {
      const saved = [...KEYS.correct]
      ;(KEYS as unknown as Record<string, number[]>).correct = saved.map((c, i) =>
        i === 2 ? c - err : c,
      )
      try {
        return withKey('correct', { turn: 90 })
      } finally {
        ;(KEYS as unknown as Record<string, number[]>).correct = saved
      }
    }
    expect(fit(0.29).plug).toBeCloseTo(90, 6)
    expect(fit(-0.29).plug).toBeCloseTo(90, 6)
    expect(fit(0.31).plug).toBeLessThanOrEqual(MODEL.blockedLash + 1e-9)
    expect(fit(-0.31).plug).toBeLessThanOrEqual(MODEL.blockedLash + 1e-9)
  })

  it('a shallow cut pushes its key pin above the line (positive gap), a deep one leaves it below', () => {
    const shallow = fit(0.6)
    const deep = fit(-0.6)
    expect(gapOf(shallow, 1)).toBeCloseTo(0.6 * PINS.step, 9)
    expect(gapOf(deep, 1)).toBeCloseTo(-0.6 * PINS.step, 9)
    function fit(err: number) {
      const saved = [...KEYS.correct]
      ;(KEYS as unknown as Record<string, number[]>).correct = saved.map((c, i) =>
        i === 1 ? c - err : c,
      )
      try {
        return withKey('correct')
      } finally {
        ;(KEYS as unknown as Record<string, number[]>).correct = saved
      }
    }
  })

  it('half-way in, the pins are not lined up and the plug cannot turn', () => {
    const s = createState()
    s.insert = 60
    s.turn = 90
    advance(s, 2)
    expect(alignedCount(s)).toBeLessThan(PINS.count)
    expect(s.plug).toBeLessThanOrEqual(MODEL.blockedLash + 1e-9)
    expect(dadKey(s)).toBe('inserting')
  })

  it('pushing the key in lifts the pins one after another, nearest the face first', () => {
    const s = createState()
    let prev = -1
    for (let p = 0; p <= 100; p += 5) {
      s.insert = p
      advance(s, 1)
      const lifted = s.lift.filter((l) => l > 0).length
      expect(lifted).toBeGreaterThanOrEqual(prev)
      prev = lifted
    }
    expect(prev).toBe(PINS.count)
    expect(tipX(1)).toBeCloseTo(KEY_TIP_FULL, 9)
  })

  it('the key is trapped once the plug has turned', () => {
    const s = withKey('correct', { turn: 45 })
    s.insert = 0
    advance(s, 2)
    expect(s.insertPos).toBeCloseTo(1, 9)
    expect(s.insert).toBe(100)
    // turn back, then the key may leave
    s.turn = 0
    advance(s, 3)
    s.insert = 0
    advance(s, 2)
    expect(s.insertPos).toBe(0)
  })

  it('turning back locks it again', () => {
    const s = withKey('correct', { turn: 90 })
    s.turn = 0
    advance(s, 3)
    expect(s.plug).toBeCloseTo(0, 6)
    expect(boltFrac(s)).toBeCloseTo(0, 6)
  })
})

describe('picking', () => {
  const picking = () => {
    const s = createState()
    setScene(s, { mode: 'pick' })
    return s
  }
  const lift = (s: LockState, pin: number, to: number, seconds = 1.5) => {
    s.pickPin = pin + 1
    s.pickLift = to
    advance(s, seconds)
  }

  it('the pin with the biggest offset binds first: order 2 · 4 · 5 · 1 · 3', () => {
    expect(BIND_ORDER.map((i) => i + 1)).toEqual([2, 4, 5, 1, 3])
    const s = picking()
    s.turn = 10
    expect(bindingPin(s)).toBe(1)
    const none = picking()
    expect(bindingPin(none)).toBe(-1)
  })

  it('without tension nothing sets, the spring pushes the pin back', () => {
    const s = picking()
    lift(s, 1, pickPercent(1))
    expect(s.set.some(Boolean)).toBe(false)
    s.pickLift = 0
    advance(s, 1)
    expect(s.lift[1]).toBe(0)
    expect(dadKey(s)).toBe('pickRest')
  })

  it('under tension only the binding pin sets; others fall back', () => {
    const s = picking()
    s.turn = 10
    lift(s, 4, pickPercent(4)) // pin 5 is not binding yet
    expect(s.set[4]).toBe(false)
    s.pickLift = 0
    advance(s, 1)
    expect(s.lift[4]).toBe(0)
    lift(s, 1, pickPercent(1)) // pin 2 binds first
    expect(s.set[1]).toBe(true)
    s.pickLift = 0
    advance(s, 1)
    expect(s.lift[1]).toBeCloseTo(pinTarget(1), 9)
    expect(dadKey(s)).toBe('pickSet')
  })

  it('each set pin lets the plug turn a little more, and all five open it', () => {
    const s = picking()
    s.turn = 10
    const limits: number[] = []
    for (const pin of BIND_ORDER) {
      lift(s, pin, pickPercent(pin), 1.2)
      s.pickLift = 0
      advance(s, 0.5)
      limits.push(s.plug)
    }
    expect(s.set.every(Boolean)).toBe(true)
    expect(s.clicks).toBeGreaterThanOrEqual(PINS.count)
    // the plug rotated between the pins, step by step
    for (let n = 1; n < limits.length - 1; n++) expect(limits[n]).toBeGreaterThan(limits[n - 1])
    expect(limits[0]).toBeLessThan(MODEL.pickLash + MODEL.pickStep + 0.01)
    // all set: tension up to 90° turns the plug
    s.turn = 90
    advance(s, 3)
    expect(s.plug).toBeCloseTo(90, 6)
    expect(dadKey(s)).toBe('pickOpen')
  })

  it('releasing the tension resets every pin and the plug', () => {
    const s = picking()
    s.turn = 10
    lift(s, 1, pickPercent(1))
    s.pickLift = 0
    advance(s, 1)
    expect(s.set[1]).toBe(true)
    s.turn = 0
    advance(s, 2)
    expect(s.set.some(Boolean)).toBe(false)
    expect(s.plug).toBeCloseTo(0, 6)
    expect(s.lift.every((l) => l === 0)).toBe(true)
  })

  it('pushing a loose pin too far after the plug has moved oversets it, until the tension is released', () => {
    const s = picking()
    s.turn = 10
    lift(s, 1, pickPercent(1))
    s.pickLift = 0
    advance(s, 1)
    expect(s.plug).toBeGreaterThan(MODEL.oversetAngle)
    lift(s, 4, 100) // far past its set height
    expect(s.over[4]).toBe(true)
    expect(dadKey(s)).toBe('pickOver')
    s.pickLift = 0
    advance(s, 1)
    expect(s.over[4]).toBe(true) // stuck
    s.turn = 0
    advance(s, 1)
    expect(s.over[4]).toBe(false)
    expect(PICK.liftMax).toBeGreaterThan(pinTarget(4) + TOL)
  })

  it('switching modes starts from a clean lock', () => {
    const s = withKey('correct', { turn: 45 })
    s.turn = 0
    advance(s, 2)
    s.mode = 'pick'
    advance(s, 0.1)
    expect(s.insertPos).toBe(0)
    expect(s.lift.every((l) => l === 0)).toBe(true)
  })
})

describe('setScene', () => {
  it('is the same as playing it out', () => {
    const a = createState()
    setScene(a, { insert: 100, turn: 60 })
    const b = createState()
    b.insert = 100
    b.turn = 60
    advance(b, 4)
    expect(a.plug).toBeCloseTo(b.plug, 6)
    expect(alignedCount(a)).toBe(alignedCount(b))
  })

  it('forgets whatever came before', () => {
    const s = withKey('correct', { turn: 90 })
    setScene(s, { insert: 0 })
    expect(s.plug).toBe(0)
    expect(s.turn).toBe(0)
  })
})
