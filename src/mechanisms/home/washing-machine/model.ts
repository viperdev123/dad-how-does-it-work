// Washing machine physics (docs/mechanisms/washing-machine.md §2). Pure logic: no three.js.
import {
  CLOTH,
  MODEL,
  PHYS,
  PROGRAMS,
  RATIO,
  SPIN,
  TUMBLE,
  WOBBLE,
  type PhaseId,
  type ProgramId,
} from './spec'

export type Phase = 'idle' | PhaseId | 'done'
export type SpinStage = 'dist' | 'ramp' | 'hold' | 'brake'

export interface WasherState {
  /** the user pressed start (false in the middle of a cycle = paused) */
  running: boolean
  program: ProgramId
  /** the program of the cycle in progress */
  progRun: ProgramId
  loadKg: number
  /** requested spin speed, rpm (the program caps it) */
  spinRpm: number
  /** a lump of wet cloth on one side */
  unbalanced: boolean
  phase: Phase
  /** time in this phase, s */
  phaseTime: number
  /** drum angular speed, rad/s (signed) */
  omega: number
  dir: 1 | -1
  dirTime: number
  spinStage: SpinStage
  spinT: number
  /** the drum speed asked for in the spin phase, rpm */
  rpmCmd: number
  /** drum angle for drawing, rad (signed, saturating speed) */
  angle: number
  /** total drawn rotation without sign, rad: the tumbling cycle of the cloth */
  cyc: number
  motorAngle: number
  pumpAngle: number
  /** belt travel, scene units */
  belt: number
  /** free water in the tub, L */
  waterL: number
  tempC: number
  /** kg of water per kg of dry cloth */
  w: number
  /** 0..1 blends for the cloth pose: stuck to the wall, and tumbling (not at rest) */
  stick: number
  pile: number
  valve: boolean
  pump: boolean
  heater: boolean
  /** 0..1 glow of the element: follows the heater with some delay */
  heatGlow: number
  ding: number
  clicks: number
  eHeat: number
  eLoss: number
  litersIn: number
  litersOut: number
}

export function createState(): WasherState {
  return {
    running: false,
    program: 'cotton',
    progRun: 'cotton',
    loadKg: MODEL.loadDefault,
    spinRpm: MODEL.spinDefault,
    unbalanced: false,
    phase: 'idle',
    phaseTime: 0,
    omega: 0,
    dir: 1,
    dirTime: 0,
    spinStage: 'dist',
    spinT: 0,
    rpmCmd: 0,
    angle: 0,
    cyc: 0,
    motorAngle: 0,
    pumpAngle: 0,
    belt: 0,
    waterL: 0,
    tempC: PHYS.ambientC,
    w: 0,
    stick: 0,
    pile: 0,
    valve: false,
    pump: false,
    heater: false,
    heatGlow: 0,
    ding: 0,
    clicks: 0,
    eHeat: 0,
    eLoss: 0,
    litersIn: 0,
    litersOut: 0,
  }
}

export const approach = (v: number, t: number, rate: number, dt: number) =>
  v + (t - v) * (1 - Math.exp(-rate * dt))
export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
export const rpmToRad = (rpm: number) => (rpm * 2 * Math.PI) / 60
export const radToRpm = (w: number) => (w * 60) / (2 * Math.PI)

// ---- derived quantities ----

export const drumRpm = (s: WasherState) => Math.abs(radToRpm(s.omega))
export const motorRpm = (s: WasherState) => drumRpm(s) * RATIO
/** acceleration at the drum wall in units of g: a = ω² r */
export const gOf = (omega: number) => (omega * omega * PHYS.drumR) / PHYS.g
export const gForce = (s: WasherState) => gOf(s.omega)
/** the drum speed at which the wall acceleration reaches 1 g, rpm */
export const criticalRpm = () => radToRpm(Math.sqrt(PHYS.g / PHYS.drumR))

/** water volume (L) at level h (m) in a horizontal cylinder of radius R and length L */
export function volumeAt(h: number) {
  const R = PHYS.tubR
  const x = clamp(h, 0, 2 * R)
  if (x <= 0) return 0
  const seg = R * R * Math.acos((R - x) / R) - (R - x) * Math.sqrt(Math.max(0, 2 * R * x - x * x))
  return seg * PHYS.tubLen * 1000
}
/** level (m) for a volume (L): the inverse of volumeAt */
export function levelAt(liters: number) {
  if (liters <= 0) return 0
  let lo = 0
  let hi = 2 * PHYS.tubR
  for (let i = 0; i < 48; i++) {
    const mid = (lo + hi) / 2
    if (volumeAt(mid) < liters) lo = mid
    else hi = mid
  }
  return (lo + hi) / 2
}
export const level = (s: WasherState) => levelAt(s.waterL)
/** the pressure the water column puts on the air in the sensor tube, Pa */
export const pressurePa = (h: number) => PHYS.rho * PHYS.g * h
/** the level the machine fills to for this load, m */
export const targetLevel = (loadKg: number) => PHYS.levelBase + PHYS.levelPerKg * loadKg
/** water the cloth holds, kg */
export const clothWater = (s: WasherState) => s.loadKg * s.w
export const spinTarget = (s: WasherState) => Math.min(s.spinRpm, PROGRAMS[s.progRun].spinMax)
/** the pressure switch: tripped when the water is as high as it should be */
export const switchFull = (s: WasherState) =>
  pressurePa(level(s)) >= pressurePa(targetLevel(s.loadKg)) - 1e-6
export const switchEmpty = (s: WasherState) => s.waterL <= PHYS.emptyL

/** speed of the drawn rotation, rad per model second, for a real angular speed */
export const visRate = (omega: number) =>
  (Math.sign(omega) * MODEL.visMax * Math.abs(omega)) / (Math.abs(omega) + MODEL.visHalf)

/** the water the cloth still holds after a long spin at wall acceleration g */
export const equilibriumW = (g: number) =>
  Math.min(PHYS.wSoak, PHYS.eqA + PHYS.eqB / Math.sqrt(Math.max(g, 1e-9)))

/** total heat capacity of what the heater warms, J/K */
export const heatCap = (s: WasherState) =>
  PHYS.waterCp * (s.waterL + clothWater(s)) + PHYS.clothCp * s.loadKg + PHYS.machineCap

// ---- the wobble of the suspended tub ----

/** mass of the swinging tub assembly with its load, kg */
export const swingMass = (s: WasherState) => WOBBLE.massBase + s.loadKg * (1 + s.w)
/** resonance of the suspension, rad/s (heavier = slower) */
export const naturalOmega = (s: WasherState) =>
  2 * Math.PI * WOBBLE.hz * Math.sqrt(WOBBLE.refMass / swingMass(s))
export const lumpMass = (s: WasherState) => WOBBLE.lumpBase + WOBBLE.lumpPerKg * s.loadKg
/** amplitude (m) of the tub's shaking at drum speed omega */
export function wobbleAt(s: WasherState, omega: number) {
  if (!s.unbalanced) return 0
  const r = Math.abs(omega) / naturalOmega(s)
  const num = r * r
  const den = Math.sqrt((1 - r * r) ** 2 + (2 * WOBBLE.zeta * r) ** 2)
  return ((lumpMass(s) * WOBBLE.ecc) / swingMass(s)) * (num / den)
}
export const wobbleAmp = (s: WasherState) => wobbleAt(s, s.omega)

// ---- phase machine ----

const active = (s: WasherState) => s.phase !== 'idle' && s.phase !== 'done'
const progOf = (s: WasherState) => PROGRAMS[s.progRun]

function enter(s: WasherState, phase: Phase) {
  s.phase = phase
  s.phaseTime = 0
  s.dir = 1
  s.dirTime = TUMBLE.rest
  if (phase === 'spin') {
    s.spinStage = 'dist'
    s.spinT = 0
    s.rpmCmd = Math.min(s.rpmCmd, drumRpm(s))
  }
}

function next(s: WasherState) {
  const list = progOf(s).phases
  const i = list.indexOf(s.phase as PhaseId)
  if (i < 0 || i + 1 >= list.length) {
    s.phase = 'done'
    s.phaseTime = 0
    s.running = false
    s.ding = 1
    return
  }
  enter(s, list[i + 1])
}

function startCycle(s: WasherState) {
  s.progRun = s.program
  s.ding = 0
  if (s.program === 'spin') s.w = Math.max(s.w, PHYS.wSoak)
  else s.w = 0
  if (s.waterL <= PHYS.emptyL) s.tempC = PHYS.inletC
  enter(s, PROGRAMS[s.program].phases[0])
}

/** What the valve, heater and pump should do right now. */
function actuators(s: WasherState) {
  const on = s.running && active(s)
  const lvl = level(s)
  const target = targetLevel(s.loadKg)
  const wet = on && (s.phase === 'fill' || s.phase === 'wash')
  const valve = wet && (s.valve ? lvl < target : lvl < target - PHYS.valveBand)
  const hot =
    wet &&
    lvl >= PHYS.heaterMinLevel &&
    (s.heater ? s.tempC < progOf(s).targetC : s.tempC < progOf(s).targetC - PHYS.heatBand)
  const pump = on && (s.phase === 'drain' || s.phase === 'spin') && s.waterL > 0.01
  return { valve, hot, pump }
}

/** One physics step. Keep dt <= MODEL.maxStep (use `advance` for larger steps). */
export function step(s: WasherState, dt: number) {
  if (s.running && !active(s)) startCycle(s)
  else if (s.running && s.progRun !== s.program) {
    // another program picked in the middle of a cycle: start over from its first phase
    s.progRun = s.program
    if (s.program === 'spin') s.w = Math.max(s.w, PHYS.wSoak)
    enter(s, PROGRAMS[s.program].phases[0])
  }
  const on = s.running && active(s)
  const prog = progOf(s)

  const a = actuators(s)
  if (a.valve !== s.valve || a.hot !== s.heater || a.pump !== s.pump) s.clicks++
  s.valve = a.valve
  s.heater = a.hot
  s.pump = a.pump

  // ---- water ----
  if (s.valve) {
    const dl = PHYS.inflowLps * dt
    s.tempC = (s.tempC * s.waterL + PHYS.inletC * dl) / (s.waterL + dl)
    s.waterL += dl
    s.litersIn += dl
  }
  if (on && (s.phase === 'fill' || s.phase === 'wash') && s.waterL > 0.3 && s.w < PHYS.wSoak) {
    const dw = Math.min(
      (PHYS.wSoak - s.w) * (1 - Math.exp(-dt / PHYS.soakTau)),
      s.waterL / Math.max(s.loadKg, 1e-9),
    )
    s.w += dw
    s.waterL -= dw * s.loadKg
  }

  // ---- heat (everything from the state at the start of the step so the ledger balances) ----
  const cap = heatCap(s)
  const p = s.heater ? PHYS.heaterW : 0
  const loss = PHYS.lossK * (s.tempC - PHYS.ambientC)
  s.tempC += ((p - loss) / cap) * dt
  s.eHeat += p * dt
  s.eLoss += loss * dt

  // ---- drum ----
  let target = 0
  let rate: number = TUMBLE.rate
  if (on && s.phase === 'wash') {
    s.dirTime += dt
    if (s.dirTime >= TUMBLE.run) {
      s.dir = s.dir === 1 ? -1 : 1
      s.dirTime = 0
    }
    target = s.dirTime < TUMBLE.rest ? 0 : s.dir * rpmToRad(prog.tumbleRpm)
  } else if (s.phase === 'spin') {
    rate = SPIN.follow
    spinControl(s, dt, on)
    target = rpmToRad(s.rpmCmd)
  } else {
    s.rpmCmd = Math.max(0, s.rpmCmd - SPIN.brakeRpmS * dt)
    rate = SPIN.follow
  }
  s.omega = approach(s.omega, target, rate, dt)
  if (Math.abs(s.omega) < 1e-4) s.omega = 0

  // ---- cloth in the spin: water thrown out ----
  const g = gForce(s)
  if (g > 1 && s.w > 0) {
    const weq = equilibriumW(g)
    if (s.w > weq) {
      const dw = (s.w - weq) * (1 - Math.exp(-dt / PHYS.spinTau))
      s.w -= dw
      s.waterL += dw * s.loadKg
    }
  }
  // the pump empties the tub
  if (s.pump) {
    const out = Math.min(s.waterL, PHYS.pumpLps * dt)
    s.waterL -= out
    s.litersOut += out
  }
  if (s.waterL < 1e-9) s.waterL = 0

  // ---- drawn motion ----
  const vis = visRate(s.omega)
  s.angle += vis * dt
  s.cyc += Math.abs(vis) * dt
  s.motorAngle += clamp(vis * RATIO, -MODEL.motorVisCap, MODEL.motorVisCap) * dt
  s.belt += vis * dt
  if (s.pump) s.pumpAngle += MODEL.pumpVis * dt
  s.heatGlow = approach(s.heatGlow, s.heater ? 1 : 0, MODEL.glowRate, dt)
  s.stick = approach(s.stick, g >= 1 ? 1 : 0, CLOTH.stickRate, dt)
  s.pile = approach(s.pile, Math.abs(s.omega) > rpmToRad(2) ? 1 : 0, CLOTH.pileRate, dt)

  // ---- phase changes ----
  if (on) {
    s.phaseTime += dt
    switch (s.phase) {
      case 'fill':
        if (
          level(s) >= targetLevel(s.loadKg) - PHYS.valveBand &&
          s.w >= PHYS.wSoak * PHYS.soakStart
        )
          next(s)
        break
      case 'wash':
        if (s.phaseTime >= prog.washS) next(s)
        break
      case 'drain':
        if (switchEmpty(s)) next(s)
        break
      case 'spin':
        if (s.spinStage === 'brake' && s.rpmCmd <= 0.5 && drumRpm(s) < 3) next(s)
        break
    }
  }
  s.ding = Math.max(0, s.ding - MODEL.dingDecay * dt)
}

/** The spin schedule: spread the cloth, ramp up, hold, brake. */
function spinControl(s: WasherState, dt: number, on: boolean) {
  if (!on) {
    // paused: the drum brakes and the schedule waits
    s.rpmCmd = Math.max(0, s.rpmCmd - SPIN.brakeRpmS * dt)
    return
  }
  const top = spinTarget(s)
  const move = (to: number, rate: number) => {
    const d = to - s.rpmCmd
    s.rpmCmd += clamp(d, -rate * dt, rate * dt)
  }
  switch (s.spinStage) {
    case 'dist':
      move(SPIN.distRpm, SPIN.rampRpmS * 2)
      if (Math.abs(s.rpmCmd - SPIN.distRpm) < 0.5) s.spinT += dt
      if (s.spinT >= SPIN.distHold) {
        s.spinStage = 'ramp'
        s.spinT = 0
      }
      break
    case 'ramp':
      move(top, SPIN.rampRpmS)
      if (Math.abs(s.rpmCmd - top) < 0.5) {
        s.spinStage = 'hold'
        s.spinT = 0
      }
      break
    case 'hold':
      if (s.rpmCmd < top - 0.5) move(top, SPIN.rampRpmS)
      else s.spinT += dt
      if (s.spinT >= SPIN.holdS) s.spinStage = 'brake'
      break
    case 'brake':
      move(0, SPIN.brakeRpmS)
      break
  }
}

/** Advance by any dt using fixed sub-steps. */
export function advance(s: WasherState, dt: number) {
  const n = Math.max(1, Math.ceil(dt / MODEL.maxStep))
  const h = dt / n
  for (let i = 0; i < n; i++) step(s, h)
}

// ---- time left ----

function spinRemaining(s: WasherState) {
  const top = spinTarget(s)
  const brake = (rpm: number) => rpm / SPIN.brakeRpmS
  switch (s.spinStage) {
    case 'dist':
      return (
        Math.max(0, SPIN.distHold - s.spinT) +
        Math.max(0, SPIN.distRpm - s.rpmCmd) / (SPIN.rampRpmS * 2) +
        (top - SPIN.distRpm) / SPIN.rampRpmS +
        SPIN.holdS +
        brake(top)
      )
    case 'ramp':
      return Math.max(0, top - s.rpmCmd) / SPIN.rampRpmS + SPIN.holdS + brake(top)
    case 'hold':
      return Math.max(0, SPIN.holdS - s.spinT) + brake(top)
    default:
      return brake(s.rpmCmd)
  }
}

/** Estimated model seconds until the program is done (the whole program when nothing runs). */
export function timeLeft(s: WasherState) {
  const prog = active(s) ? progOf(s) : PROGRAMS[s.program]
  const list = active(s) ? prog.phases : PROGRAMS[s.program].phases
  const cur = active(s) ? list.indexOf(s.phase as PhaseId) : -1
  const target = volumeAt(targetLevel(s.loadKg))
  let t = 0
  const fresh = !active(s)
  const waterNow = fresh ? 0 : s.waterL
  const wNow = fresh ? (s.program === 'spin' ? PHYS.wSoak : 0) : s.w
  list.forEach((ph, i) => {
    if (i < cur) return
    const here = i === cur
    switch (ph) {
      case 'fill': {
        const absorb = s.loadKg * Math.max(0, PHYS.wSoak * PHYS.soakStart - wNow)
        t += Math.max(0, target - waterNow + absorb) / PHYS.inflowLps
        break
      }
      case 'wash':
        t += here ? Math.max(0, prog.washS - s.phaseTime) : prog.washS
        break
      case 'drain': {
        const left = here ? s.waterL : target
        t += Math.max(0, left - PHYS.emptyL) / PHYS.pumpLps
        break
      }
      case 'spin': {
        if (here) t += spinRemaining(s)
        else {
          const top = Math.min(s.spinRpm, prog.spinMax)
          t +=
            SPIN.distHold +
            SPIN.distRpm / (SPIN.rampRpmS * 2) +
            (top - SPIN.distRpm) / SPIN.rampRpmS +
            SPIN.holdS +
            top / SPIN.brakeRpmS
        }
        break
      }
    }
  })
  return t
}

/** Progress through the program, 0..1 (drives the dial). */
export function progress(s: WasherState) {
  if (s.phase === 'done') return 1
  if (s.phase === 'idle') return 0
  const total = timeLeft({
    ...createState(),
    program: s.progRun,
    loadKg: s.loadKg,
    spinRpm: s.spinRpm,
  })
  return clamp(1 - timeLeft(s) / Math.max(total, 1), 0, 1)
}

// ---- tour / scene set-up ----

export function setScene(
  s: WasherState,
  p: {
    running?: boolean
    program?: ProgramId
    loadKg?: number
    spinRpm?: number
    unbalanced?: boolean
    phase?: Phase
    /** water level in the tub, m */
    level?: number
    /** drum speed, rpm */
    rpm?: number
    /** kg of water per kg of dry cloth */
    w?: number
    tempC?: number
  },
) {
  if (p.program !== undefined) {
    s.program = p.program
    s.progRun = p.program
  }
  if (p.loadKg !== undefined) s.loadKg = p.loadKg
  if (p.spinRpm !== undefined) s.spinRpm = p.spinRpm
  if (p.unbalanced !== undefined) s.unbalanced = p.unbalanced
  if (p.running !== undefined) s.running = p.running
  if (p.level !== undefined) s.waterL = volumeAt(p.level)
  if (p.w !== undefined) s.w = p.w
  if (p.tempC !== undefined) s.tempC = p.tempC
  if (p.phase !== undefined) {
    s.progRun = s.program
    enter(s, p.phase)
    s.rpmCmd = 0
  }
  if (p.rpm !== undefined) {
    s.omega = rpmToRad(p.rpm)
    s.rpmCmd = p.rpm
    if (s.phase === 'spin') {
      const top = spinTarget(s)
      s.spinStage = p.rpm >= top - 0.5 ? 'hold' : p.rpm > SPIN.distRpm ? 'ramp' : 'dist'
    }
  } else if (p.phase !== undefined) {
    s.omega = 0
  }
  s.dir = 1
  s.dirTime = TUMBLE.rest + 1
  s.ding = 0
  s.eHeat = s.eLoss = 0
  s.litersIn = s.litersOut = 0
  const g = gForce(s)
  s.stick = g >= 1 ? 1 : 0
  s.pile = Math.abs(s.omega) > rpmToRad(2) ? 1 : 0
  const a = actuators(s)
  s.valve = a.valve
  s.heater = a.hot
  s.heatGlow = a.hot ? 1 : 0
  s.pump = a.pump
}

// ---- cloth pose ----

/** deterministic pseudo-random number in 0..1 for item i, channel k */
const rnd = (i: number, k: number) => {
  const x = Math.sin((i + 1) * 12.9898 + k * 78.233 + CLOTH.seed * 3.1) * 43758.5453
  return x - Math.floor(x)
}

export interface ClothPose {
  /** position in the section plane, in drum radii (y up, z towards the camera) */
  y: number
  z: number
  /** along the axis, −1..1 */
  x: number
  /** turn about the axis, rad */
  roll: number
}

export const clothCount = (loadKg: number) =>
  Math.min(CLOTH.max, Math.max(2, Math.round(loadKg * CLOTH.perKg)))

/** Where cloth item i of n is. Positions in drum radii; tumbling cloth is drawn on the visible (z < 0) side. */
export function clothPosition(i: number, s: WasherState): ClothPose {
  const u = rnd(i, 1)
  const lanef = rnd(i, 2)
  const drop = CLOTH.dropMin + rnd(i, 3) * (CLOTH.dropMax - CLOTH.dropMin)
  const land = Math.abs((rnd(i, 4) * 2 - 1) * CLOTH.landSpread)
  const rest = (rnd(i, 5) * 2 - 1) * CLOTH.restSpread
  const x = rnd(i, 6) * 2 - 1
  const { outer, inner } = CLOTH.rho
  const loadFrac = clamp(s.loadKg / MODEL.loadMax, 0, 1)

  // stuck: a layer on the wall, turning with the drum
  const aw = 2 * Math.PI * u + s.angle
  const rhoS = outer - (outer - inner) * CLOTH.stuckDepth * lanef * (0.35 + 0.65 * loadFrac)
  const stuck: ClothPose = { y: -rhoS * Math.cos(aw), z: -rhoS * Math.sin(aw), x, roll: aw }

  // tumble: ride up the wall, then fall back to the pile
  const rho = inner + (outer - inner) * (1 - lanef)
  const p = (s.cyc / (2 * Math.PI) + u) % 1
  let tumble: ClothPose
  if (p < CLOTH.rideShare) {
    const t = p / CLOTH.rideShare
    const a = land + (drop - land) * t
    tumble = { y: -rho * Math.cos(a), z: -rho * Math.sin(a), x, roll: a }
  } else {
    const f = (p - CLOTH.rideShare) / (1 - CLOTH.rideShare)
    const y0 = -rho * Math.cos(drop)
    const z0 = -rho * Math.sin(drop)
    const y1 = -rho * Math.cos(land)
    const z1 = -rho * Math.sin(land)
    tumble = {
      y: y0 + (y1 - y0) * f * f,
      z: z0 + (z1 - z0) * f,
      x,
      roll: drop + f * 2.5 * (u - 0.5),
    }
  }

  // at rest: lying in a heap at the bottom
  const rhoR = inner + (outer - inner) * (1 - lanef * 0.8)
  const heap: ClothPose = {
    y: -rhoR * Math.cos(rest),
    z: -Math.abs(rhoR * Math.sin(rest)),
    x,
    roll: rest,
  }

  const wStuck = s.stick
  const wTumble = s.pile * (1 - s.stick)
  const wHeap = (1 - s.pile) * (1 - s.stick)
  return {
    y: stuck.y * wStuck + tumble.y * wTumble + heap.y * wHeap,
    z: stuck.z * wStuck + tumble.z * wTumble + heap.z * wHeap,
    x,
    roll: stuck.roll * wStuck + tumble.roll * wTumble + heap.roll * wHeap,
  }
}

/** 0..1 wetness for the cloth colour (relative to a fully soaked cloth) */
export const wetness = (s: WasherState) => clamp(s.w / PHYS.wSoak, 0, 1)
/** 0..1 how hot the heater looks: glows while on, cools after */
export const heaterGlow = (s: WasherState) => s.heatGlow

// ---- power flow ----
export function flowSet(s: WasherState): Set<string> {
  const on = new Set<string>()
  if (s.valve) on.add('fill')
  if (s.pump) on.add('drain')
  if (s.heater) on.add('heat')
  if (Math.abs(s.omega) > rpmToRad(1)) on.add('drive')
  return on
}

// ---- dad's line in free play (i18n key suffix) ----
export type DadKey =
  'rest' | 'fill' | 'heat' | 'wash' | 'drain' | 'spin' | 'stick' | 'wobble' | 'paused' | 'done'

export function dadKey(s: WasherState): DadKey {
  if (s.phase === 'done') return 'done'
  if (s.phase === 'idle') return 'rest'
  if (!s.running) return 'paused'
  switch (s.phase) {
    case 'fill':
      return s.heater ? 'heat' : 'fill'
    case 'wash':
      return s.heater ? 'heat' : 'wash'
    case 'drain':
      return 'drain'
    default:
      if (s.unbalanced && wobbleAmp(s) > MODEL.wobbleLoud) return 'wobble'
      return gForce(s) >= 1 ? 'stick' : 'spin'
  }
}
