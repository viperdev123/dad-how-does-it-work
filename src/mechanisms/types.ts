import type { Component } from 'vue'
import type * as THREE from 'three'
import type { Stage } from '@/stage/Stage'
import type { LookSystem, MaterialRole } from '@/stage/looks'
import type { CameraView } from '@/stage/camera'
import type { TourStep } from '@/stage/tour/types'
import type { AudioParams } from '@/stage/audio'
import type { FlowTube } from '@/stage/tubeFlow'

export type { TourStep, TourAction } from '@/stage/tour/types'

export type CategoryId = 'car' | 'home' | 'aircraft' | 'tools'
export type Lang = 'th' | 'en'

export interface StageContext {
  stage: Stage
  looks: LookSystem
  /** translate with the current locale (mechanism keys live under `mech.<id>`) */
  t: (key: string, params?: Record<string, unknown>) => string
  /** locale-aware number formatting */
  n: (value: number, opts?: Intl.NumberFormatOptions) => string
  mode: 'full' | 'showcase' | 'thumbnail'
}

export interface PartDef {
  /** kebab-case, stable: referenced by tours, i18n and power flow */
  id: string
  object: THREE.Object3D
  /** i18n base key: `<labelKey>.name` and `<labelKey>.desc` */
  labelKey: string
  detailKey?: string
  /** blueprint colour group */
  group: string
  material: MaterialRole
  flowId?: string
  /** cut by the cutaway plane (the case) */
  clip?: boolean
  /** world-space offset in the exploded view */
  explode?: [number, number, number]
  /** numbers shown on the part card in detail mode */
  specs?: { labelKey: string; value: string }[]
}

export type ControlDef =
  | {
      kind: 'slider'
      id: string
      labelKey: string
      min: number
      max: number
      step: number
      unit?: string
      bind: string
    }
  | {
      kind: 'hold'
      id: string
      labelKey: string
      hintKey?: string
      bind: string
      key?: string
      inline?: boolean
    }
  | {
      kind: 'segmented'
      id: string
      labelKey: string
      options: { value: string; labelKey: string }[]
      bind: string
    }
  | { kind: 'toggle'; id: string; labelKey: string; bind: string }
  | {
      kind: 'custom'
      id: string
      component: () => Promise<Component>
      props?: Record<string, unknown>
      inline?: boolean
    }

export interface ReadoutDef {
  id: string
  labelKey: string
  get: () => string
  big?: boolean
  detailOnly?: boolean
}

export interface ShortcutDef {
  /** `KeyboardEvent.key`, lower-cased ('1', 'r', ' ', 'arrowup') */
  key: string
  labelKey: string
  down: () => void
  up?: () => void
}

export interface StatusChip {
  labelKey: string
  hot?: boolean
}

export interface MechanismInstance {
  root: THREE.Object3D
  parts: PartDef[]
  /** first view is the default */
  views: CameraView[]
  controls: ControlDef[]
  readouts: ReadoutDef[]
  shortcuts: ShortcutDef[]
  /** reactive: used by controls, readouts and tours */
  state: Record<string, unknown>
  /** default animation speed (the central slider starts here), default 0.5 */
  timeScale?: number
  /** called every frame, dt in seconds already multiplied by the animation speed */
  update(dt: number): void
  /** guided tour, plain data (SPEC §8) */
  tour?: TourStep[]
  /** set mechanism state from a tour step: `instant` jumps, otherwise animates */
  applyTourState?(patch: Record<string, unknown>, instant: boolean): void
  /** what the mechanism sounds like right now (sound is off by default) */
  audio?(): AudioParams
  /** optional glowing tubes that show the power path (SPEC §6.4) */
  flowTubes?: FlowTube[]
  /** flow ids that currently carry power */
  powerFlow?(): Set<string>
  status?(): StatusChip[]
  /** i18n key of dad's line for the current state */
  dadLine?(): string | null
  dispose(): void
}

export interface MechanismModule {
  id: string
  category: CategoryId
  status: 'ready' | 'soon'
  order: number
  /** shown large on the home page; the last ready mechanism is used when none is flagged */
  hero?: boolean
  i18n: () => Promise<Record<Lang, Record<string, unknown>>>
  load?: () => Promise<{ create: (ctx: StageContext) => MechanismInstance }>
}

export interface CategoryDef {
  id: CategoryId
  order: number
}
