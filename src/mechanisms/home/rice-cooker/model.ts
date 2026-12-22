// Rice cooker physics (docs/mechanisms/rice-cooker.md §2). Pure logic: no three.js.
import { MAGNET, MODEL, PHYS } from './spec'

export interface CookerState {
  /** what the user dialled in (grams) */
  waterG: number
  riceG: number
  /** what the pot holds now: a change of the dials means a refill */
  loadW: number
  loadR: number
  /** the user's cook lever request (the toggle) */
  cook: boolean
  /** the magnet holds the lever down: power on */
  latched: boolean
  /** 0 = up, 1 = pressed, follows `latched` smoothly */
  lever: number
  lidOpen: boolean
  /** 0 closed, 1 open, follows `lidOpen` smoothly */
  lid: number
  /** the keep-warm circuit is live (after the lever popped up) */
  warmMode: boolean
  /** the bimetal contact is closed */
  warmOn: boolean
  /** pot and contents, °C */
  tempC: number
  /** ferrite disc under the pot, °C */
  senseC: number
  /** water not (yet) in the rice, g */
  freeG: number
  /** water soaked into the rice, g */
  absorbedG: number
  /** 0..1 how cooked the rice is */
  gel: number
  /** latent heat flow now, W */
  evapW: number
  /** electrical power now, W */
  powerW: number
  /** 0..1 glow of the heater element (follows the power) */
  glow: number
  /** model seconds since the lever was pressed */
  elapsed: number
  /** counted lever and bimetal switchings (clicks for the sound) */
  clicks: number
  /** the sensor temperature at which the lever last let go */
  tripC: number
  /** the lever has popped on its own at least once since the last refill */
  tripped: boolean
  /** energy ledger since the last refill, J */
  eIn: number
  eLoss: number
  eHeat: number
  eVap: number
  /** running animation time, model s */
  clock: number
}

export function createState(): CookerState {
  return {
    waterG: MODEL.waterDefault,
    riceG: MODEL.riceDefault,
    loadW: MODEL.waterDefault,
    loadR: MODEL.riceDefault,
    cook: false,
    latched: false,
    lever: 0,
    lidOpen: false,
    lid: 0,
    warmMode: false,
    warmOn: false,
    tempC: PHYS.ambientC,
    senseC: PHYS.ambientC,
    freeG: MODEL.waterDefault,
    absorbedG: 0,
    gel: 0,
    evapW: 0,
    powerW: 0,
    glow: 0,
    elapsed: 0,
    clicks: 0,
    tripC: 0,
    tripped: false,
    eIn: 0,
    eLoss: 0,
    eHeat: 0,
    eVap: 0,
    clock: 0,
  }
}

export const approach = (v: number, t: number, rate: number, dt: number) =>
  v + (t - v) * (1 - Math.exp(-rate * dt))
export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))

// ---- derived quantities ----

/** heat capacity of the pot and everything in it, J/K */
export const heatCap = (s: CookerState) =>
  PHYS.potHeatCap + PHYS.cpWater * (s.freeG + s.absorbedG) + PHYS.cpRice * s.riceG

/** The pull of the permanent magnet on the ferrite at temperature T, N. It fades to nothing at the Curie point. */
export const magnetPull = (T: number) =>
  MAGNET.pullCold * Math.sqrt(Math.max(0, 1 - T / MAGNET.curieC))
export const springPull = () => MAGNET.spring
/** the magnet can hold the lever down at this ferrite temperature */
export const holds = (T: number) => magnetPull(T) > MAGNET.spring

export const maxAbsorb = (riceG: number) => PHYS.absorbRatio * riceG
/** 0..1 how much of the rice's water it has taken */
export const soak = (s: CookerState) => (s.riceG > 0 ? s.absorbedG / maxAbsorb(s.riceG) : 0)
export const energyWh = (s: CookerState) => s.eIn / 3600
/** volume the rice takes up now, ml */
export const riceVolume = (s: CookerState) =>
  s.riceG / PHYS.riceDensity + PHYS.swellPerG * s.absorbedG
export const bimetalBend = (T: number) => clamp((T - 25) / (75 - 25), 0, 1)

export type Phase = 'off' | 'heating' | 'boiling' | 'dry' | 'warm'
export function phase(s: CookerState): Phase {
  if (s.latched) {
    if (s.freeG > 1e-9) return s.tempC >= MODEL.boilingFromC ? 'boiling' : 'heating'
    return 'dry'
  }
  return s.warmMode ? 'warm' : 'off'
}

/** electrical power now, W */
export function electricPower(s: CookerState) {
  if (s.latched) return PHYS.cookW
  return s.warmMode && s.warmOn ? PHYS.warmW : 0
}

/** Pour a fresh load into a cold pot (the user lifted the pot out and refilled it). */
export function refill(s: CookerState) {
  s.loadW = s.waterG
  s.loadR = s.riceG
  s.freeG = s.waterG
  s.absorbedG = 0
  s.gel = 0
  s.tempC = PHYS.ambientC
  s.senseC = PHYS.ambientC
  s.cook = false
  s.latched = false
  s.warmMode = false
  s.warmOn = false
  s.tripped = false
  s.tripC = 0
  s.elapsed = 0
  s.evapW = 0
  s.powerW = 0
  s.glow = 0
  s.eIn = s.eLoss = s.eHeat = s.eVap = 0
}

/** One physics step. Keep dt <= MODEL.maxStep (use `advance` for larger steps). */
export function step(s: CookerState, dt: number) {
  if (s.waterG !== s.loadW || s.riceG !== s.loadR) refill(s)

  s.lever = approach(s.lever, s.latched ? 1 : 0, PHYS.leverRate, dt)
  s.lid = approach(s.lid, s.lidOpen ? 1 : 0, PHYS.lidRate, dt)
  s.clock += dt

  // the lever: pressing it holds only if the magnet is still strong enough
  if (s.cook && !s.latched) {
    if (holds(s.senseC)) {
      s.latched = true
      s.warmMode = false
      s.elapsed = 0
      s.clicks++
    } else {
      s.cook = false
      s.clicks++
    }
  } else if (!s.cook && s.latched) {
    // the user lifted the lever by hand
    s.latched = false
    s.warmMode = true
    s.clicks++
  }

  // the keep-warm bimetal switches around 65 °C
  if (s.warmMode && !s.latched) {
    const was = s.warmOn
    if (s.tempC < PHYS.warmLowC) s.warmOn = true
    else if (s.tempC > PHYS.warmHighC) s.warmOn = false
    if (s.warmOn !== was) s.clicks++
  } else s.warmOn = false

  // heat flows, all from the state at the start of the step so the ledger balances exactly
  const P = electricPower(s)
  const C = heatCap(s)
  const T = s.tempC
  const loss = (PHYS.lossBase + PHYS.lossOpen * s.lid) * (T - PHYS.ambientC)
  let Tn = T + ((P - loss) / C) * dt

  // rice soaks up water once it is warm enough
  if (s.riceG > 0) {
    const gate = clamp((T - PHYS.soakStartC) / (PHYS.boilC - PHYS.soakStartC), 0, 1)
    const want = (maxAbsorb(s.riceG) - s.absorbedG) * PHYS.absorbRate * gate * dt
    const take = Math.min(want, s.freeG)
    s.absorbedG += take
    s.freeG -= take
  }

  // while there is free water, everything above boiling point goes into turning it to steam
  let evap = 0
  if (s.freeG > 0 && Tn > PHYS.boilC) {
    evap = Math.min(((Tn - PHYS.boilC) * C) / PHYS.latent, s.freeG)
    Tn -= (evap * PHYS.latent) / C
    s.freeG -= evap
  }
  s.tempC = Tn
  s.eIn += P * dt
  s.eLoss += loss * dt
  s.eHeat += C * (Tn - T)
  s.eVap += evap * PHYS.latent
  s.evapW = (evap * PHYS.latent) / dt
  s.powerW = P
  s.glow = approach(s.glow, P / PHYS.cookW, PHYS.glowRate, dt)

  // the rice cooks while it is hot and has water
  const rate = clamp((T - PHYS.gelStartC) / (PHYS.gelFullC - PHYS.gelStartC), 0, 1)
  s.gel += (rate * soak(s) * (1 - s.gel) * dt) / PHYS.gelTau

  // the ferrite disc follows the pot floor
  s.senseC += ((s.tempC - s.senseC) / PHYS.senseTau) * dt

  // the magnet lets go when the ferrite has lost its pull
  if (s.latched && !holds(s.senseC)) {
    s.latched = false
    s.cook = false
    s.warmMode = true
    s.tripped = true
    s.tripC = s.senseC
    s.clicks++
  }
  if (s.latched) s.elapsed += dt
}

/** Advance by any dt using fixed sub-steps. */
export function advance(s: CookerState, dt: number) {
  const n = Math.max(1, Math.ceil(dt / MODEL.maxStep))
  const h = dt / n
  for (let i = 0; i < n; i++) step(s, h)
}

/** Jump to a settled situation (tour steps must open from any state). */
export function setScene(
  s: CookerState,
  p: {
    waterG?: number
    riceG?: number
    cook?: boolean
    lidOpen?: boolean
    tempC?: number
    /** 0..1 how much of the rice's water has soaked in */
    absorb?: number
    gel?: number
    /** free water left, g (overrides the amount computed from the dials) */
    freeG?: number
    warm?: boolean
  },
) {
  if (p.waterG !== undefined) s.waterG = p.waterG
  if (p.riceG !== undefined) s.riceG = p.riceG
  refill(s)
  if (p.lidOpen !== undefined) {
    s.lidOpen = p.lidOpen
    s.lid = p.lidOpen ? 1 : 0
  }
  if (p.absorb !== undefined) {
    const a = clamp(p.absorb, 0, 1) * maxAbsorb(s.riceG)
    s.absorbedG = Math.min(a, s.waterG)
    s.freeG = s.waterG - s.absorbedG
  }
  if (p.freeG !== undefined) s.freeG = Math.max(0, p.freeG)
  if (p.tempC !== undefined) {
    s.tempC = p.tempC
    s.senseC = p.tempC
  }
  if (p.gel !== undefined) s.gel = clamp(p.gel, 0, 1)
  if (p.warm) {
    s.warmMode = true
    s.tripped = true
    s.warmOn = s.tempC < PHYS.warmLowC
  }
  s.clicks = 0
  if (p.cook) {
    s.cook = true
    s.latched = holds(s.senseC)
    s.cook = s.latched
    s.warmMode = false
    s.lever = s.latched ? 1 : 0
  } else s.lever = 0
  s.powerW = electricPower(s)
  s.glow = s.powerW / PHYS.cookW
}

// ---- power flow ----
export function flowSet(s: CookerState): Set<string> {
  const on = new Set<string>()
  const P = electricPower(s)
  if (P > 0) on.add('heat')
  if (s.latched) {
    on.add('mains')
    on.add('sense')
  }
  if (s.warmMode && s.warmOn && !s.latched) on.add('warm')
  return on
}

// ---- dad's line in free play (i18n key suffix) ----
export type DadKey = 'rest' | 'heating' | 'boiling' | 'dry' | 'click' | 'warm' | 'hot'

export function dadKey(s: CookerState): DadKey {
  const p = phase(s)
  if (p === 'heating') return 'heating'
  if (p === 'boiling') return 'boiling'
  if (p === 'dry') return 'dry'
  if (p === 'warm') return s.tripped && s.tempC > PHYS.warmHighC ? 'click' : 'warm'
  return s.tempC > MODEL.coolC ? 'hot' : 'rest'
}
