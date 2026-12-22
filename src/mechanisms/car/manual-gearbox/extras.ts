// Exploded view offsets, part spec lines, power-path tubes and sound. Numbers come from spec.ts.
import * as THREE from 'three'
import type { PartDef } from '../../types'
import type { AudioParams } from '@/stage/audio'
import type { FlowTube } from '@/stage/tubeFlow'
import type { GearboxState } from './model'
import { NS } from './parts'
import {
  A,
  AUDIO,
  DRIVE_PAIR,
  EXPLODE,
  FLOW_TUBE,
  GEARS,
  GEAR_IDS,
  HELIX_DEG,
  IDLER,
  M,
  Z_CSIN,
  Z_IDLER,
  Z_IN,
  type Gear,
  type GearId,
} from './spec'

const CLUTCH = [
  'flywheel',
  'clutch-cover',
  'pressure-plate',
  'clutch-disc',
  'release-bearing',
  'crank-end',
]

/** Sets `explode` and `specs` on the parts. Call once, with the scene in its rest pose. */
export function decorateParts(parts: PartDef[], root: THREE.Object3D) {
  root.updateMatrixWorld(true)
  const cx = (p: PartDef) =>
    new THREE.Box3().setFromObject(p.object).getCenter(new THREE.Vector3()).x
  for (const p of parts) {
    const id = p.id
    if (id === 'countershaft' || id.startsWith('cs-gear-') || id.startsWith('bearing-cs'))
      p.explode = [...EXPLODE.countershaft]
    else if (p.clip) p.explode = [...EXPLODE.case]
    else if (CLUTCH.includes(id)) p.explode = [...EXPLODE.clutch]
    else if (id.startsWith('fork-')) p.explode = [...EXPLODE.fork]
    else if (id === 'idler') p.explode = [...EXPLODE.idler]
    else if (/^(gear|dog|hub|sleeve|blocker)-/.test(id) && id !== 'dog-in') {
      const dx = (cx(p) - EXPLODE.spread.fromX) * EXPLODE.spread.factor
      p.explode = [dx, 0, 0]
    }
    p.specs = specsOf(id)
  }
}

const S = `${NS}.spec`
const spec = (key: string, value: string) => ({ labelKey: `${S}.${key}`, value })

const helix = (deg: number) => spec('helix', `${deg}°`)

function specsOf(id: string): PartDef['specs'] {
  const mod = spec('module', M.toFixed(3))
  const g = /^(?:gear|cs-gear)-(.+)$/.exec(id)?.[1]?.toUpperCase()
  if (g && (GEAR_IDS as readonly string[]).includes(g)) {
    const gid = g as GearId
    const z = id.startsWith('gear-') ? GEARS[gid].zm : GEARS[gid].zc
    return [spec('teeth', String(z)), mod, helix(GEARS[gid].spur ? 0 : HELIX_DEG)]
  }
  if (id === 'input-gear') return [spec('teeth', String(Z_IN)), mod, helix(HELIX_DEG)]
  if (id === 'cs-gear-in') return [spec('teeth', String(Z_CSIN)), mod, helix(HELIX_DEG)]
  if (id === 'idler') return [spec('teeth', String(Z_IDLER)), mod, helix(0)]
  return undefined
}

/** Where power travels for each gear (input shaft → countershaft → main shaft → flange). */
export function flowTubes(): FlowTube[] {
  const { startX, endX } = FLOW_TUBE
  const tubes: FlowTube[] = []
  for (const g of GEAR_IDS) {
    const x = GEARS[g].x
    const back: [number, number, number] = g === 'R' ? [x, IDLER.y, IDLER.z] : [x, 0, 0] // reverse detours through the idler
    tubes.push({
      id: `tube-${g.toLowerCase()}`,
      points:
        g === 'R'
          ? [
              [startX, 0, 0],
              [DRIVE_PAIR.x, 0, 0],
              [DRIVE_PAIR.x, -A, 0],
              [x, -A, 0],
              back,
              [x, 0, 0],
              [endX, 0, 0],
            ]
          : [
              [startX, 0, 0],
              [DRIVE_PAIR.x, 0, 0],
              [DRIVE_PAIR.x, -A, 0],
              [x, -A, 0],
              [x, 0, 0],
              [endX, 0, 0],
            ],
      when: (on) => on.has('in') && on.has('out') && on.has('g' + g),
    })
  }
  tubes.push({
    id: 'tube-4',
    points: [
      [startX, 0, 0],
      [endX, 0, 0],
    ],
    when: (on) => on.has('in') && on.has('out') && on.has('sync34') && !on.has('cs'),
  })
  return tubes
}

/** The engine note, gear whine (louder and with a second harmonic in straight-cut reverse), synchro rub. */
export function audioParams(s: GearboxState, clicks: number): AudioParams {
  const e: Gear = s.engaged
  const tones: NonNullable<AudioParams['tones']> = []
  if (e !== 'N' && e !== '4') {
    const zm = GEARS[e as GearId].zm
    const load = Math.min(1, Math.abs(s.wOut) / AUDIO.whineFullW)
    const reverse = e === 'R'
    tones.push({
      freq: (Math.abs(s.wOut) / (Math.PI * 2)) * zm,
      gain: AUDIO.whineGain * load * (reverse ? AUDIO.reverseGainFactor : 1),
      harmonic2: reverse,
    })
  }
  return {
    engine: { rpm: s.rpm, load: s.clutch },
    tones,
    friction: s.syncing ? 1 : 0,
    clicks,
  }
}
