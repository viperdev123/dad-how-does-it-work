// Pure model of the watch (no three.js): the beat, the escapement, the gear train and the spring.
// Everything on screen is a function of the beat phase `tb`, so the gears can never disagree.
import {
  AMP,
  BEAT,
  BLUR,
  ESC,
  LEVER,
  POS,
  SPEEDS,
  SPEED_DEFAULT,
  START_CLOCK,
  TEETH,
  TORQUE,
  WIND,
  type V2,
} from './spec'

const TAU = Math.PI * 2

export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
const lerp = (a: number, b: number, t: number) => a + (b - a) * t

export interface WatchState {
  /** the movement is allowed to run (false = the stop lever holds the balance) */
  running: boolean
  /** the crown is being turned */
  winding: boolean
  /** time scale, one of SPEEDS */
  speed: string
  /** show the four bridges */
  bridges: boolean
  /** turns of the barrel stored in the spring, 0..fullTurns */
  turns: number
  /** beats since the start of the model: one beat = half a swing = 1/8 s of watch time */
  tb: number
  /** balance amplitude, rad */
  amp: number
  /** the balance has stopped against the fork */
  stalled: boolean
  /** beats completed when it stopped */
  stallBeats: number
  /** time on the dial at beat 0, seconds after 12:00 */
  clock0: number
  /** total angle the barrel arbor has been wound, rad */
  windPos: number
  /** audio: ticks and ratchet clicks counted so far */
  clicks: number
}

export function createState(): WatchState {
  return {
    running: true,
    winding: false,
    speed: SPEED_DEFAULT,
    bridges: true,
    turns: WIND.startTurns,
    tb: 0.25,
    amp: targetAmp(WIND.startTurns / WIND.fullTurns),
    stalled: false,
    stallBeats: 0,
    clock0: START_CLOCK,
    windPos: 0,
    clicks: 0,
  }
}

// ---------- gear meshing ----------

/**
 * Angle of gear 2 so that its teeth sit in the gaps of gear 1 (both turn about +Z, angles counter-
 * clockwise, tooth 0 of each gear points along +x at angle 0). It also gives the direction of
 * rotation: gear 2 turns the other way, at `z1 / z2` of the speed.
 */
export function meshPhase(a1: number, z1: number, p1: V2, z2: number, p2: V2): number {
  const t = Math.atan2(p2[1] - p1[1], p2[0] - p1[0])
  return t + Math.PI - Math.PI / z2 + ((t - a1) * z1) / z2
}

// ---------- the spring ----------

export const turnsFrac = (s: Pick<WatchState, 'turns'>) => clamp(s.turns / WIND.fullTurns, 0, 1)
/** the barrel runs for centre-pinion ratio × 1 hour per turn */
export const BARREL_HOURS_PER_TURN = TEETH.barrel / TEETH.centrePinion
/** beats per barrel turn: 8 h × 28,800 beats/h */
export const BEATS_PER_BARREL_TURN = BARREL_HOURS_PER_TURN * 3600 * BEAT.perSecond
export const reserveHours = (s: Pick<WatchState, 'turns'>) => s.turns * BARREL_HOURS_PER_TURN
/** spring torque as a fraction of the full-wound value: it fades as the spring runs down */
export const torqueFrac = (x: number) => TORQUE.floor + TORQUE.span * clamp(x, 0, 1)
/** balance amplitude the spring can keep up, rad (0 when empty) */
export const targetAmp = (x: number) =>
  x < AMP.emptyBelow ? 0 : AMP.min + (AMP.max - AMP.min) * clamp(x, 0, 1)
export const speedValue = (s: Pick<WatchState, 'speed'>) => {
  const v = Number(s.speed)
  return Number.isFinite(v) && v > 0 ? v : 1
}
/** 0 sharp .. 1 fully blurred */
export const blurOf = (s: Pick<WatchState, 'speed'>) =>
  clamp((speedValue(s) - BLUR.from) / (BLUR.to - BLUR.from), 0, 1)
/** the movement is able to run: not stopped and there is spring left */
export const alive = (s: WatchState) => s.running && turnsFrac(s) >= AMP.emptyBelow

// ---------- the escapement, driven by the balance angle ----------

/** Fork angle (rad, about its pivot) when the impulse jewel sits at balance angle θ. */
export function leverAngle(theta: number): number {
  const r = LEVER.jewelR
  return Math.atan2(-r * Math.sin(theta), LEVER.dFB - r * Math.cos(theta))
}
/** the fork rests against its banking pins at ±this angle */
export const FORK_LIMIT = leverAngle(-ESC.zoneRad)

export interface BeatState {
  /** balance angle, rad */
  theta: number
  /** fork angle, rad */
  psi: number
  /** beats counted by the escape wheel (a step function with smooth steps) */
  n: number
}

/** Balance swing θ = A sin(π tb); the fork flips and the escape wheel steps when θ crosses zero. */
export function beatState(tb: number, amp: number): BeatState {
  const zone = ESC.zoneRad
  const A = Math.max(amp, zone * 1.0001)
  const theta = A * Math.sin(Math.PI * tb)
  const m = Math.round(tb)
  const sigma = m % 2 === 0 ? 1 : -1
  const w = (1 + clamp((sigma * theta) / zone, -1, 1)) / 2
  return { theta, psi: leverAngle(clamp(theta, -zone, zone)), n: m - 1 + w }
}

/** The balance when stopped: the jewel rests against a fork horn. */
export function stalledState(beats: number): BeatState {
  const sign = beats % 2 === 0 ? 1 : -1
  const theta = sign * ESC.zoneRad
  return { theta, psi: leverAngle(theta), n: beats }
}

export const beatOf = (s: WatchState): BeatState =>
  s.stalled ? stalledState(s.stallBeats) : beatState(s.tb, s.amp)

// ---------- the gear train ----------

export interface TrainAngles {
  escape: number
  fourth: number
  third: number
  centre: number
  barrel: number
  cannon: number
  minuteWheel: number
  hourWheel: number
}

/** Every wheel from the escape wheel angle, through the exact tooth phases. */
export function trainAngles(n: number): TrainAngles {
  const escape = ESC.phase0 + ESC.stepRad * n
  const fourth = meshPhase(escape, TEETH.escapePinion, POS.escape, TEETH.fourth, POS.fourth)
  const third = meshPhase(fourth, TEETH.fourthPinion, POS.fourth, TEETH.third, POS.third)
  const centre = meshPhase(third, TEETH.thirdPinion, POS.third, TEETH.centre, POS.centre)
  const barrel = meshPhase(centre, TEETH.centrePinion, POS.centre, TEETH.barrel, POS.barrel)
  const cannon = centre
  const minuteWheel = meshPhase(
    cannon,
    TEETH.cannon,
    POS.centre,
    TEETH.minuteWheel,
    POS.minuteWheel,
  )
  const hourWheel = meshPhase(
    minuteWheel,
    TEETH.minutePinion,
    POS.minuteWheel,
    TEETH.hourWheel,
    POS.centre,
  )
  return { escape, fourth, third, centre, barrel, cannon, minuteWheel, hourWheel }
}

export interface WindAngles {
  ratchet: number
  crownWheel: number
  /** the stem, about +X */
  stem: number
}

/** Winding gears from the angle the barrel arbor has been wound (counter-clockwise). */
export function windAngles(windPos: number): WindAngles {
  const at = (w: number) =>
    meshPhase(w, TEETH.ratchet, POS.barrel, TEETH.crownWheel, POS.crownWheel)
  const crown0 = at(0)
  const crownWheel = at(windPos)
  // the face teeth: stem pinion 12, crown wheel 36, same sense of turning for +x pinion and ccw wheel
  const stem = ((crownWheel - crown0) * TEETH.crownWheel) / TEETH.windingPinion
  return { ratchet: windPos, crownWheel, stem }
}

// ---------- the dial ----------

/** Time on the dial (seconds after 12:00 on the 12 h dial) given beats counted. */
export const clockAt = (clock0: number, n: number) =>
  (((clock0 + n / BEAT.perSecond) % 43200) + 43200) % 43200

export interface WatchPose extends TrainAngles, WindAngles {
  balance: number
  fork: number
  hourHand: number
  minuteHand: number
  secondsHand: number
  /** wound fraction 0..1 for the spring picture */
  spring: number
  blur: number
  clock: number
  /** the n actually shown (smooth when blurred) */
  n: number
}

export function poseOf(s: WatchState): WatchPose {
  const b = beatOf(s)
  const blur = s.stalled ? 0 : blurOf(s)
  const n = lerp(b.n, s.tb - 0.5, blur)
  const clock = clockAt(s.clock0, n)
  return {
    ...trainAngles(n),
    ...windAngles(s.windPos),
    balance: b.theta,
    fork: lerp(b.psi, 0, blur),
    // hands turn clockwise = negative angle about +Z
    hourHand: -TAU * (clock / 43200),
    minuteHand: -TAU * ((clock % 3600) / 3600),
    secondsHand: -TAU * ((clock % 60) / 60),
    spring: turnsFrac(s),
    blur,
    clock,
    n,
  }
}

// ---------- time stepping ----------

/** Longest slice of model time we integrate in one go. */
export const MAX_SLICE = 0.5

function slice(s: WatchState, dt: number) {
  const on = alive(s)
  // winding the crown (the crown stops turning when the spring is full)
  if (s.winding && s.turns < WIND.fullTurns) {
    const d = Math.min(WIND.fullTurns - s.turns, WIND.turnsPerSecond * dt)
    s.turns += d
    s.windPos += d * TAU
    s.clicks += Math.round(d * TEETH.ratchet)
  }
  // restarting a stopped balance: a kick (shake or winding) gives it just enough swing
  if (s.stalled && on) {
    s.stalled = false
    s.amp = ESC.zoneRad * ESC.restartFactor
    s.tb = s.stallBeats + 0.5
  }
  if (!s.stalled) {
    if (on) {
      const before = Math.floor(s.tb + 0.5)
      const db = BEAT.perSecond * dt
      s.tb += db
      s.turns = Math.max(0, s.turns - db / BEATS_PER_BARREL_TURN)
      // ticks are only counted for sound while the watch runs at real speed or slower
      if (speedValue(s) <= 1) s.clicks += Math.floor(s.tb + 0.5) - before
    } else {
      // the balance keeps swinging while its amplitude dies away
      s.tb += BEAT.perSecond * dt
    }
    const target = on ? targetAmp(turnsFrac(s)) : 0
    s.amp = target + (s.amp - target) * Math.exp(-AMP.rate * dt)
    if (!on && s.amp < ESC.zoneRad * ESC.stallFactor) {
      s.stalled = true
      s.stallBeats = Math.round(s.tb)
      s.tb = s.stallBeats
      s.amp = 0
    }
  }
}

/** Advance by `dt` seconds of model time (any size). */
export function advance(s: WatchState, dt: number) {
  let left = Math.max(0, dt)
  while (left > 1e-9) {
    const d = Math.min(left, MAX_SLICE)
    slice(s, d)
    left -= d
  }
}

// ---------- scenes for the tour ----------

export interface ScenePatch {
  running?: boolean
  winding?: boolean
  speed?: string
  bridges?: boolean
  turns?: number
  clock?: number
}

/** Jump to a steady state (used by tour steps so any step can open from `#tour-N`). */
export function setScene(s: WatchState, p: ScenePatch) {
  const keep = clockAt(s.clock0, poseOf(s).n)
  if (p.running !== undefined) s.running = p.running
  if (p.winding !== undefined) s.winding = p.winding
  if (p.speed !== undefined && (SPEEDS as readonly string[]).includes(p.speed)) s.speed = p.speed
  if (p.bridges !== undefined) s.bridges = p.bridges
  if (p.turns !== undefined) s.turns = clamp(p.turns, 0, WIND.fullTurns)
  s.clock0 = p.clock ?? keep
  s.tb = 0.25
  s.stalled = false
  s.stallBeats = 0
  s.amp = alive(s) ? targetAmp(turnsFrac(s)) : 0
  if (!alive(s)) {
    s.stalled = true
    s.stallBeats = 0
    s.tb = 0
  }
}

// ---------- readout helpers ----------

export const flowSet = (s: WatchState): Set<string> => {
  const out = new Set<string>()
  if (alive(s) && !s.stalled)
    for (const id of ['spring', 'train', 'escape', 'balance', 'hands']) out.add(id)
  if (s.winding && s.turns < WIND.fullTurns) {
    out.add('wind')
    out.add('spring')
  }
  return out
}

export function dadKey(s: WatchState): string {
  const x = turnsFrac(s)
  if (s.winding && s.turns < WIND.fullTurns) return 'winding'
  if (x < AMP.emptyBelow) return 'empty'
  if (!s.running) return 'stopped'
  if (s.stalled) return 'stalled'
  const v = speedValue(s)
  if (v >= BLUR.from) return 'fast'
  if (v < 0.1) return 'slow'
  if (x >= 0.98) return 'full'
  if (x < 0.2) return 'low'
  return 'normal'
}

export const secondsOf = (clock: number) => clock % 60
export const formatClock = (clock: number) => {
  const total = Math.floor(clock)
  const h = Math.floor(total / 3600) % 12 || 12
  const m = Math.floor((total % 3600) / 60)
  const sec = total % 60
  const p = (v: number) => String(v).padStart(2, '0')
  return `${h}:${p(m)}:${p(sec)}`
}

/** Escape wheel revolutions per minute at 1× speed (3.75 s per turn). */
export const escapeRpm = (s: WatchState) =>
  alive(s) && !s.stalled ? (BEAT.perSecond * 60 * ESC.stepRad) / TAU : 0
