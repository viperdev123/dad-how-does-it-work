// Synthesised sound only (Web Audio, no files). Off by default; the AudioContext is created on the
// first user request. Mechanisms describe what they sound like through `instance.audio()`.

export interface AudioParams {
  /** a four-stroke engine note */
  engine?: { rpm: number; /** 0..1, clutch pressed */ load: number }
  /** steady tones, e.g. gear whine */
  tones?: { freq: number; gain: number; harmonic2?: boolean }[]
  /** 0..1 rubbing noise (synchro) */
  friction?: number
  /** number of short clicks since the last call */
  clicks?: number
}

const MASTER_GAIN = 0.35
const TAU = 0.05 // smoothing time constant, seconds

/** Firing frequency of a four-cylinder four-stroke: two ignitions per revolution. */
export const ignitionHz = (rpm: number) => (rpm / 60) * 2
/** Low-pass cut-off follows revs: 600 Hz idling up to 2200 Hz at 6000 rpm. */
export const engineCutoff = (rpm: number) => 600 + Math.min(1, Math.max(0, rpm / 6000)) * 1600
/** Louder with revs, 40% quieter with the clutch pressed. */
export const engineGain = (rpm: number, load: number) =>
  (0.05 + 0.13 * Math.min(1, Math.max(0, rpm / 6000))) * (1 - 0.4 * Math.min(1, Math.max(0, load)))

export class AudioEngine {
  private ctx: AudioContext | null = null
  private engGain!: GainNode
  private engFilter!: BiquadFilterNode
  private oscA!: OscillatorNode
  private oscB!: OscillatorNode
  private fricGain!: GainNode
  private noise!: AudioBuffer
  private tones: { osc: OscillatorNode; osc2: OscillatorNode; gain: GainNode; gain2: GainNode }[] =
    []
  private master!: GainNode
  enabled = false

  /** Must be called from a user gesture the first time. */
  async enable() {
    if (!this.ctx) this.build()
    await this.ctx!.resume()
    this.enabled = true
  }

  async disable() {
    this.enabled = false
    await this.ctx?.suspend()
  }

  private build() {
    const AC =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    const ctx = (this.ctx = new AC())
    const limiter = ctx.createDynamicsCompressor()
    this.master = ctx.createGain()
    this.master.gain.value = MASTER_GAIN
    this.master.connect(limiter).connect(ctx.destination)

    this.engFilter = ctx.createBiquadFilter()
    this.engFilter.type = 'lowpass'
    this.engGain = ctx.createGain()
    this.engGain.gain.value = 0
    this.oscA = ctx.createOscillator()
    this.oscA.type = 'sawtooth'
    this.oscB = ctx.createOscillator()
    this.oscB.type = 'sine'
    this.oscA.connect(this.engFilter)
    this.oscB.connect(this.engFilter)
    this.engFilter.connect(this.engGain).connect(this.master)
    this.oscA.start()
    this.oscB.start()

    const len = Math.floor(ctx.sampleRate * 0.5)
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate)
    const d = this.noise.getChannelData(0)
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1
    const src = ctx.createBufferSource()
    src.buffer = this.noise
    src.loop = true
    const band = ctx.createBiquadFilter()
    band.type = 'bandpass'
    band.frequency.value = 1200
    band.Q.value = 1.2
    this.fricGain = ctx.createGain()
    this.fricGain.gain.value = 0
    src.connect(band).connect(this.fricGain).connect(this.master)
    src.start()
  }

  private tone(i: number) {
    const ctx = this.ctx!
    while (this.tones.length <= i) {
      const osc = ctx.createOscillator()
      const osc2 = ctx.createOscillator()
      const gain = ctx.createGain()
      const gain2 = ctx.createGain()
      gain.gain.value = 0
      gain2.gain.value = 0
      osc.connect(gain).connect(this.master)
      osc2.connect(gain2).connect(this.master)
      osc.start()
      osc2.start()
      this.tones.push({ osc, osc2, gain, gain2 })
    }
    return this.tones[i]
  }

  private click() {
    const ctx = this.ctx!
    const src = ctx.createBufferSource()
    src.buffer = this.noise
    const band = ctx.createBiquadFilter()
    band.type = 'bandpass'
    band.frequency.value = 3000
    band.Q.value = 2
    const g = ctx.createGain()
    const t = ctx.currentTime
    g.gain.setValueAtTime(0.9, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.04)
    src.connect(band).connect(g).connect(this.master)
    src.start(t, 0, 0.05)
  }

  /** Call every frame. `null` fades everything out (paused). */
  update(p: AudioParams | null) {
    if (!this.ctx || !this.enabled) return
    const t = this.ctx.currentTime
    const set = (param: AudioParam, v: number) => param.setTargetAtTime(v, t, TAU)
    const e = p?.engine
    set(this.oscA.frequency, e ? ignitionHz(e.rpm) : 20)
    set(this.oscB.frequency, e ? ignitionHz(e.rpm) / 2 : 10)
    set(this.engFilter.frequency, e ? engineCutoff(e.rpm) : 600)
    set(this.engGain.gain, e ? engineGain(e.rpm, e.load) : 0)
    set(this.fricGain.gain, (p?.friction ?? 0) * 0.25)
    const tones = p?.tones ?? []
    const n = Math.max(tones.length, this.tones.length)
    for (let i = 0; i < n; i++) {
      const spec = tones[i]
      const tn = this.tone(i)
      set(tn.osc.frequency, spec?.freq ?? 100)
      set(tn.osc2.frequency, (spec?.freq ?? 100) * 2)
      set(tn.gain.gain, spec?.gain ?? 0)
      set(tn.gain2.gain, spec?.harmonic2 ? spec.gain * 0.6 : 0)
    }
    for (let i = 0; i < (p?.clicks ?? 0); i++) this.click()
  }

  dispose() {
    this.enabled = false
    void this.ctx?.close()
    this.ctx = null
    this.tones = []
  }
}
