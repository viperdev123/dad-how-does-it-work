// Twisted, tapered blades with a real aerofoil section: fan, compressor and turbine blades, propellers.
import * as THREE from 'three'

export interface BladeSpec {
  /** length along +Y, from the root at y = 0 to the tip */
  span: number
  rootChord: number
  tipChord: number
  /** rotation of the section about the span axis, radians (positive pitches the leading edge toward +Z) */
  rootTwist: number
  tipTwist: number
  /** section thickness as a fraction of chord */
  rootThickness: number
  tipThickness: number
  /** camber as a fraction of chord (0 = symmetric) */
  camber?: number
  /** tip shifted along the chord (X) in absolute units, a sweep */
  sweep?: number
  /** where the section turns, as a fraction of chord from the leading edge */
  pivot?: number
  stations?: number
  chordPoints?: number
}

/** Half thickness of a NACA-style section at x in 0..1 for max thickness t (fraction of chord). */
export const nacaThickness = (x: number, t: number) =>
  5 * t * (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1036 * x ** 4)

/** Closed outline of the section: lower surface LE→TE then upper surface TE→LE (x along chord 0..1). */
export function sectionOutline(thickness: number, camber: number, points: number) {
  const xs: number[] = []
  for (let i = 0; i <= points; i++) xs.push((1 - Math.cos((i / points) * Math.PI)) / 2) // dense at the edges
  const lower = xs.map((x): [number, number] => [
    x,
    4 * camber * x * (1 - x) - nacaThickness(x, thickness),
  ])
  const upper = xs
    .slice(1, -1)
    .reverse()
    .map((x): [number, number] => [x, 4 * camber * x * (1 - x) + nacaThickness(x, thickness)])
  return [...lower, ...upper]
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t

export function bladeGeometry(spec: BladeSpec) {
  const { span, rootChord, tipChord, rootTwist, tipTwist, rootThickness, tipThickness } = spec
  const camber = spec.camber ?? 0.04
  const pivot = spec.pivot ?? 0.4
  const sweep = spec.sweep ?? 0
  const stations = spec.stations ?? 10
  const nPts = spec.chordPoints ?? 14
  const ring = sectionOutline(1, 0, nPts).length // ring size does not depend on the values
  const pos: number[] = []
  const idx: number[] = []
  const uv: number[] = []
  for (let s = 0; s <= stations; s++) {
    const u = s / stations
    const chord = lerp(rootChord, tipChord, u)
    const twist = lerp(rootTwist, tipTwist, u)
    const outline = sectionOutline(lerp(rootThickness, tipThickness, u), camber, nPts)
    const c = Math.cos(twist)
    const sn = Math.sin(twist)
    outline.forEach(([x, z], i) => {
      const lx = (x - pivot) * chord
      const lz = z * chord
      pos.push(lx * c + lz * sn + sweep * u * u, u * span, -lx * sn + lz * c)
      uv.push(i / ring, u)
    })
  }
  for (let s = 0; s < stations; s++)
    for (let i = 0; i < ring; i++) {
      const a = s * ring + i
      const b = s * ring + ((i + 1) % ring)
      idx.push(a, b, a + ring, b, b + ring, a + ring)
    }
  // caps: fan from the section centroid so the blade is a closed solid
  const cap = (s: number, flip: boolean) => {
    const base = pos.length / 3
    let cx = 0
    let cy = 0
    let cz = 0
    for (let i = 0; i < ring; i++) {
      cx += pos[(s * ring + i) * 3]
      cy += pos[(s * ring + i) * 3 + 1]
      cz += pos[(s * ring + i) * 3 + 2]
    }
    pos.push(cx / ring, cy / ring, cz / ring)
    uv.push(0.5, s === 0 ? 0 : 1)
    for (let i = 0; i < ring; i++) {
      const a = s * ring + i
      const b = s * ring + ((i + 1) % ring)
      idx.push(...(flip ? [base, b, a] : [base, a, b]))
    }
  }
  cap(0, false)
  cap(stations, true)
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  return geo
}
