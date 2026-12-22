import gsap from 'gsap'
import type { Bubble, TourHost, TourSnapshot, TourStep } from './types'

const KID_TO_DAD = 1.4 // seconds between the kid's question and dad's answer
const REDUCED_MAX_SCALE = 0.3

/**
 * Plays tour data (SPEC §8). It never advances by itself: only the actions inside a step run on time.
 * Time is driven by `update(dt)` so it pauses with the tab and is deterministic in tests.
 */
export class TourEngine {
  active = false
  index = 0
  private tl: gsap.core.Timeline | null = null
  private bubbles: Bubble[] = []
  private waiting = false
  private last = ''

  constructor(
    readonly steps: TourStep[],
    private host: TourHost,
    private onChange: (s: TourSnapshot) => void,
    private reduced = false,
  ) {}

  get step(): TourStep {
    return this.steps[this.index]
  }

  snapshot(): TourSnapshot {
    const st = this.active ? this.step : undefined
    return {
      active: this.active,
      index: this.index,
      total: this.steps.length,
      titleKey: st?.titleKey ?? '',
      bubbles: this.bubbles,
      detailKey: st?.detailKey ?? null,
      waiting: this.waiting,
      hintKey: this.waiting ? (st?.waitFor?.hintKey ?? null) : null,
    }
  }

  private emit() {
    const s = this.snapshot()
    const sig = JSON.stringify([s.active, s.index, s.bubbles, s.waiting])
    if (sig === this.last) return
    this.last = sig
    this.onChange(s)
  }

  /** Enter step `i`. The state comes from the step alone, never from the previous step. */
  start(i = 0, instant = true) {
    this.active = true
    this.goto(i, instant)
  }

  goto(i: number, instant = false) {
    const n = this.steps.length
    this.index = Math.min(Math.max(i, 0), n - 1)
    this.enter(instant)
  }

  next() {
    if (this.index < this.steps.length - 1) this.goto(this.index + 1)
  }
  prev() {
    if (this.index > 0) this.goto(this.index - 1)
  }
  replay() {
    this.enter(false)
  }

  /** leaving the page: stop timers without touching the scene or the URL */
  dispose() {
    this.tl?.kill()
    this.tl = null
    this.active = false
  }

  stop() {
    this.tl?.kill()
    this.tl = null
    this.active = false
    this.bubbles = []
    this.waiting = false
    this.host.dim(false)
    this.host.focus([])
    this.host.isolate(null)
    this.host.explode(false)
    this.host.timeScale(null)
    this.last = ''
    this.onChange(this.snapshot()) // the scene keeps whatever it shows now
  }

  private say(who: Bubble['who'], key: string) {
    this.bubbles = [...this.bubbles, { who, key }]
    this.emit()
  }

  private enter(instant: boolean) {
    const st = this.step
    this.tl?.kill()
    this.bubbles = []
    const h = this.host
    h.isolate(st.isolate ?? null)
    h.caseMode(st.caseMode ?? 'cut')
    h.explode(!!st.explode)
    h.focus(st.focus ?? [])
    h.dim(!!st.dim)
    const scale = st.timeScale
    if (this.reduced) h.timeScale(Math.min(scale ?? REDUCED_MAX_SCALE, REDUCED_MAX_SCALE))
    else h.timeScale(scale ?? null)
    if (st.state) h.applyState(st.state, true)
    h.view(st.view, instant || this.reduced)

    const tl = (this.tl = gsap.timeline({ paused: true }))
    let dadAt = 0
    if (st.kidKey) {
      tl.call(() => this.say('kid', st.kidKey!), [], 0)
      dadAt = KID_TO_DAD
    }
    tl.call(() => this.say('dad', st.dadKey), [], dadAt)
    for (const a of st.actions ?? []) {
      if ('set' in a) tl.call(() => h.applyState(a.set, false), [], a.at)
      else if ('say' in a) tl.call(() => this.say(a.say, a.key), [], a.at)
      else if ('focus' in a) tl.call(() => h.focus(a.focus), [], a.at)
      else if ('view' in a) tl.call(() => h.view(a.view, this.reduced), [], a.at)
      else tl.call(() => h.caseMode(a.caseMode), [], a.at)
    }
    this.waiting = false
    this.checkWait()
    tl.time(0.001) // fire the actions placed at t=0
    this.emit()
  }

  private checkWait() {
    const w = this.step.waitFor
    this.waiting = !!w && this.host.getState(w.key) !== w.equals
  }

  update(dt: number) {
    if (!this.active || !this.tl) return
    // once the user has done the thing the step stays satisfied for this visit
    const was = this.waiting
    this.tl.time(this.tl.time() + dt)
    if (was) this.checkWait()
    if (was !== this.waiting) this.emit()
  }
}
