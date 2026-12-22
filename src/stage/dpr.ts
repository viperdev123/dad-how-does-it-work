/** Adaptive device pixel ratio (SPEC §6.1). Pure logic so it is testable without a renderer. */
export class AdaptiveDpr {
  private acc = 0
  private n = 0
  private windowT = 0
  private lowT = 0
  dpr: number

  constructor(
    readonly max: number,
    readonly min = 1,
  ) {
    this.dpr = max
  }

  /** Feed one frame (seconds). Returns the new DPR when it changed, otherwise null. */
  update(dt: number): number | null {
    this.acc += dt
    this.n++
    this.windowT += dt
    if (this.windowT < 1) return null
    const avgMs = (this.acc / this.n) * 1000
    const seconds = this.windowT
    this.acc = this.n = this.windowT = 0
    if (avgMs > 22) {
      this.lowT = 0
      return this.set(this.dpr - 0.25)
    }
    if (avgMs < 12) {
      this.lowT += seconds
      if (this.lowT >= 3) {
        this.lowT = 0
        return this.set(this.dpr + 0.25)
      }
    } else this.lowT = 0
    return null
  }

  private set(v: number) {
    const next = Math.max(this.min, Math.min(this.max, v))
    if (next === this.dpr) return null
    this.dpr = next
    return next
  }
}
