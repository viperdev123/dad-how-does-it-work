export type Vec3 = [number, number, number]
export type StepView = string | { position: Vec3; target: Vec3 }
export type CaseModeId = 'cut' | 'closed' | 'hidden'

export type TourAction =
  | { at: number; set: Record<string, unknown> } // change the mechanism's state at time `at` (s)
  | { at: number; say: 'dad' | 'kid'; key: string }
  | { at: number; focus: string[] }
  | { at: number; view: StepView }
  | { at: number; caseMode: CaseModeId }

export interface TourStep {
  id: string
  titleKey: string
  view: StepView
  /** applied instantly on entering the step, so any step can be opened from `#tour-N` */
  state?: Record<string, unknown>
  actions?: TourAction[]
  /** part ids that get an outline */
  focus?: string[]
  /** fade every other part to opacity 0.25 */
  dim?: boolean
  /** show only these parts (the zoomed-in synchro scene); they are cut in half */
  isolate?: string[]
  caseMode?: CaseModeId
  explode?: boolean
  timeScale?: number
  dadKey: string
  kidKey?: string
  detailKey?: string
  waitFor?: { key: string; equals: unknown; hintKey: string }
}

export interface Bubble {
  who: 'dad' | 'kid'
  key: string
}

/** What the engine drives; implemented by useMechanism on top of the stage and the instance. */
export interface TourHost {
  /** instant: jump to the state; otherwise animate (e.g. a real gear shift) */
  applyState(patch: Record<string, unknown>, instant: boolean): void
  getState(key: string): unknown
  view(v: StepView, instant: boolean): void
  focus(ids: string[]): void
  dim(on: boolean): void
  isolate(ids: string[] | null): void
  caseMode(m: CaseModeId): void
  explode(on: boolean): void
  /** null restores the user's own speed */
  timeScale(v: number | null): void
}

export interface TourSnapshot {
  active: boolean
  index: number
  total: number
  titleKey: string
  bubbles: Bubble[]
  detailKey: string | null
  /** the user still has to do something before "next" is highlighted */
  waiting: boolean
  hintKey: string | null
}
