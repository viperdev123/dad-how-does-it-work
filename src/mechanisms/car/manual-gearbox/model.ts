// Motion model + shift state machine (manual-gearbox.md §5). Pure logic: no three.js.
import {
  A,
  FINAL_DRIVE,
  GEARS,
  GEAR_SYNC,
  IDLER,
  MODEL,
  RATIO,
  SYNC_IDS,
  SYNCS,
  TIRE_C,
  syncSuffix,
  TRAVEL,
  Z_CSIN,
  Z_IDLER,
  Z_IN,
  type Gear,
  type GearId,
  type SyncId,
} from './spec'
import { meshAngle } from '@/kit/gears/involute'

export interface GearboxState {
  target: Gear
  engaged: Gear
  autoClutch: boolean
  /** user holds the clutch pedal */
  hold: boolean
  clutch: number
  rpm: number
  wIn: number
  wOut: number
  syncPos: Record<SyncId, number>
  syncing: boolean
  aFly: number
  aIn: number
  aOut: number
}

export function createState(): GearboxState {
  return {
    target: 'N',
    engaged: 'N',
    autoClutch: false,
    hold: false,
    clutch: 0,
    rpm: MODEL.rpmDefault,
    wIn: 0,
    wOut: 0,
    syncPos: { s12: 0, s34: 0, s5R: 0 },
    syncing: false,
    aFly: 0,
    aIn: 0,
    aOut: 0,
  }
}

export const approach = (v: number, t: number, rate: number, dt: number) =>
  v + (t - v) * (1 - Math.exp(-rate * dt))
export const rpmToW = (rpm: number) => (rpm / 60) * Math.PI * 2
const moveTo = (p: number, t: number, dt: number) => {
  const d = t - p
  const s = MODEL.sleeveSpeed * dt
  return Math.abs(d) <= s ? t : p + Math.sign(d) * s
}

const ratioOf = (g: Gear) => (g === 'N' ? 0 : RATIO[g])

/** Ask for a gear: presses the clutch automatically, moves the sleeves, waits for the synchro, releases. */
export function requestGear(s: GearboxState, g: Gear) {
  if (g === s.target) return
  s.target = g
  s.autoClutch = true
}

/** Jump to a gear with the speeds already settled (tour steps must open from any state). */
export function setGear(s: GearboxState, g: Gear) {
  s.target = s.engaged = g
  s.autoClutch = false
  s.hold = false
  s.clutch = 0
  s.syncing = false
  for (const k of SYNC_IDS) s.syncPos[k] = 0
  if (g === 'N') {
    s.wOut = 0
    s.wIn = rpmToW(s.rpm)
    return
  }
  const [k, d] = GEAR_SYNC[g]
  s.syncPos[k] = d
  s.wOut = rpmToW(s.rpm) / ratioOf(g)
  s.wIn = s.wOut * ratioOf(g)
}

/** One physics step. Keep dt <= MODEL.maxStep (use `advance` for larger steps). */
export function step(s: GearboxState, dt: number) {
  const pressing = s.hold || s.autoClutch
  s.clutch = approach(
    s.clutch,
    pressing ? 1 : 0,
    pressing ? MODEL.clutchPressRate : MODEL.clutchReleaseRate,
    dt,
  )

  const [tSync, tDir] = s.target === 'N' ? [null, 0] : GEAR_SYNC[s.target]
  let othersOut = true
  for (const k of SYNC_IDS) {
    if (k === tSync) continue
    s.syncPos[k] = moveTo(s.syncPos[k], 0, dt)
    if (Math.abs(s.syncPos[k]) > 0.01) othersOut = false
  }

  s.syncing = false
  if (tSync && othersOut && s.clutch > MODEL.sleeveEngageClutch) {
    const pos = s.syncPos[tSync]
    const next = moveTo(pos, tDir, dt)
    const need = Math.abs(s.wIn - s.wOut * ratioOf(s.target)) > MODEL.syncTolerance
    // once the sleeve has slid past the blocker ring it is committed: never re-blocked
    if (Math.abs(pos) <= MODEL.blockerPos && Math.abs(next) > MODEL.blockerPos && need) {
      s.syncPos[tSync] = tDir * MODEL.blockerPos // the blocker ring holds the sleeve
      s.syncing = true
    } else s.syncPos[tSync] = next
  }

  const found = (Object.keys(GEAR_SYNC) as Exclude<Gear, 'N'>[]).find((g) => {
    const [k, d] = GEAR_SYNC[g]
    return s.syncPos[k] * d > MODEL.engagedPos
  })
  s.engaged = found ?? 'N'

  if (
    s.autoClutch &&
    ((s.target === 'N' && SYNC_IDS.every((k) => Math.abs(s.syncPos[k]) < 0.01)) ||
      s.engaged === s.target)
  )
    s.autoClutch = false

  const we = rpmToW(s.rpm)
  const c = 1 - s.clutch
  if (s.engaged !== 'N') {
    const R = ratioOf(s.engaged)
    s.wOut = approach(s.wOut, we / R, MODEL.driveRate * c, dt)
    s.wIn = s.wOut * R // locked together through the gears
  } else {
    const outBefore = s.wOut
    s.wOut = approach(s.wOut, 0, MODEL.coastRate, dt)
    // matching: held at the blocker ring, or sliding through it after speeds were matched
    const matching =
      s.syncing ||
      (s.target !== 'N' && Math.abs(s.syncPos[GEAR_SYNC[s.target][0]]) > MODEL.blockerPos)
    if (matching && s.target !== 'N') {
      if (s.target === 'R') s.wOut = approach(s.wOut, 0, MODEL.reverseStopRate, dt)
      const R = ratioOf(s.target)
      // The blocker ring follows the target speed as the car coasts (feed-forward); without it
      // first-order lag keeps the error above the 4 rad/s tolerance for seconds at speed.
      s.wIn += (s.wOut - outBefore) * R
      s.wIn = approach(s.wIn, s.wOut * R, MODEL.syncRate, dt)
    } else {
      s.wIn = approach(
        s.wIn,
        c > 0.5 ? we : 0,
        c > 0.5 ? MODEL.freeSpinUpRate : MODEL.freeSpinDownRate,
        dt,
      )
    }
  }
}

/** Advance by any dt using fixed sub-steps (no jerk at 6000 rpm / 1×), then accumulate display angles. */
export function advance(s: GearboxState, dt: number) {
  const n = Math.max(1, Math.ceil(dt / MODEL.maxStep))
  const h = dt / n
  for (let i = 0; i < n; i++) step(s, h)
  const vis = MODEL.visualFactor
  s.aFly += rpmToW(s.rpm) * vis * dt
  s.aIn += s.wIn * vis * dt
  s.aOut += s.wOut * vis * dt
}

export interface GearAngles {
  cs: number
  gears: Record<Exclude<GearId, 'R'>, number>
  idler: number
  gearR: number
}

/** Mesh chain of §3.3: every free gear's angle so teeth sit in the gaps. */
export function gearAngles(aIn: number): GearAngles {
  const cs = meshAngle(aIn, Z_IN, [0, 0], Z_CSIN, [-A, 0])
  const gears = {} as GearAngles['gears']
  for (const g of Object.keys(GEARS) as GearId[]) {
    if (g === 'R') continue
    gears[g] = meshAngle(cs, GEARS[g].zc, [-A, 0], GEARS[g].zm, [0, 0])
  }
  const idler = meshAngle(cs, GEARS.R.zc, [-A, 0], Z_IDLER, [IDLER.y, IDLER.z])
  const gearR = meshAngle(idler, Z_IDLER, [IDLER.y, IDLER.z], GEARS.R.zm, [0, 0])
  return { cs, gears, idler, gearR }
}

export const sleeveX = (k: SyncId, pos: number) => SYNCS[k].x + pos * TRAVEL

// ---- readouts ----
export const outRpm = (s: GearboxState) => (s.wOut / (Math.PI * 2)) * 60
export const kmh = (s: GearboxState) => ((outRpm(s) / FINAL_DRIVE) * TIRE_C * 60) / 1000
export const ratioAbs = (g: Gear) => Math.abs(ratioOf(g))
/** Countershaft is driven by the input gear pair. */
export const csRpm = (s: GearboxState) => ((s.wIn * Z_IN) / Z_CSIN / (Math.PI * 2)) * 60
export const inRpm = (s: GearboxState) => (s.wIn / (Math.PI * 2)) * 60
/** rpm the blocker ring still has to remove while syncing */
export const syncDeltaRpm = (s: GearboxState) =>
  s.syncing && s.target !== 'N'
    ? (Math.abs(s.wIn - s.wOut * ratioOf(s.target)) / (Math.PI * 2)) * 60
    : 0

// ---- power flow (§6) ----
export function flowSet(s: GearboxState): Set<string> {
  const on = new Set<string>(['fly'])
  if (s.syncing && s.target !== 'N') on.add('blk' + syncSuffix(GEAR_SYNC[s.target][0]))
  if (s.clutch < 0.5) {
    on.add('in')
    const g = s.engaged
    if (g !== 'N') {
      on.add('out')
      on.add('sync' + syncSuffix(GEAR_SYNC[g][0]))
      if (g !== '4') {
        on.add('cs')
        on.add('cs' + g)
        on.add('g' + g)
        if (g === 'R') on.add('idler')
      }
    }
  }
  return on
}

// ---- dad's line in free play (i18n key suffix) ----
export type DadKey = Gear | 'shift' | 'sync' | 'highRpm' | 'stopFirst'

export function dadKey(s: GearboxState): DadKey {
  if (s.target === 'R' && s.engaged !== 'R' && Math.abs(kmh(s)) > MODEL.reverseMovingKmh)
    return 'stopFirst'
  if (s.syncing) return 'sync'
  if (s.target !== s.engaged) return 'shift'
  if ((s.engaged === '1' || s.engaged === '2') && s.rpm > MODEL.highRpm) return 'highRpm'
  return s.engaged
}
