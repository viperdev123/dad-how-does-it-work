// Builds the ballpoint pen scene graph. All numbers come from spec.ts.
import * as THREE from 'three'
import { bevelExtrude, filletPolyline, latheX, mergeGeometries, roundedBox } from '@/kit'
import type { LookSystem, MaterialRole } from '@/stage/looks'
import type { PartDef } from '../../types'
import { PART_TINT, partMeta } from './parts'
import {
  BARREL,
  CAM,
  CLIP,
  NOSE,
  PAPER,
  PEN,
  PHYS,
  PLUNGER,
  REFILL,
  RING,
  SEG,
  SOFT,
  SPRING,
  TIP,
  U,
} from './spec'

export interface Rider {
  object: THREE.Object3D
  /** x of the object at travel 0 */
  restX: number
}

export interface PenScene {
  root: THREE.Group
  parts: PartDef[]
  geometries: THREE.BufferGeometry[]
  instanced: THREE.InstancedMesh[]
  looks: LookSystem
  /** the tilted pen: moved a little as a whole when the button is pressed on the paper */
  pen: THREE.Group
  /** parts that travel with the plunger: [object, x at travel 0] */
  riders: Rider[]
  cam: THREE.Object3D
  spring: THREE.Mesh
  ballSpin: THREE.Group
  paper: THREE.Group
  inkLines: THREE.InstancedMesh
}

type Pt = readonly [number, number]
const FLAT = new THREE.Matrix4().makeScale(0, 0, 0)
const rad = (deg: number) => (deg * Math.PI) / 180

/** a closed [r, a] profile in mm → rounded → a lathe about X, in scene units */
const lathe = (pts: readonly Pt[], round: number) =>
  latheX(
    filletPolyline(pts, round, 4).map(([r, a]) => [U(r), U(a)] as [number, number]),
    SEG.round,
  )

/**
 * A prism bent around the pen axis: `poly` is [angle°, a mm] in the unrolled ring, the wall goes from
 * radius ri to ro. Flat faces (edges are straight in the unrolled view).
 */
function bentPrism(poly: readonly Pt[], ri: number, ro: number) {
  const rm = U((ri + ro) / 2)
  const shape = new THREE.Shape(poly.map(([d, a]) => new THREE.Vector2(rad(d) * rm, U(a))))
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: U(ro - ri),
    bevelEnabled: false,
    steps: 1,
  })
  const pos = geo.getAttribute('position')
  for (let i = 0; i < pos.count; i++) {
    const phi = pos.getX(i) / rm
    const r = U(ri) + pos.getZ(i)
    pos.setXYZ(i, pos.getY(i), r * Math.cos(phi), r * Math.sin(phi))
  }
  geo.computeVertexNormals()
  return geo
}

class Helix extends THREE.Curve<THREE.Vector3> {
  constructor(
    private x0: number,
    private x1: number,
    private radius: number,
    private turns: number,
  ) {
    super()
  }
  getPoint(t: number, target = new THREE.Vector3()) {
    const a = t * this.turns * Math.PI * 2
    return target.set(
      this.x0 + (this.x1 - this.x0) * t,
      this.radius * Math.cos(a),
      this.radius * Math.sin(a),
    )
  }
}

const helixTube = (x0: number, x1: number, radius: number, turns: number, wire: number) =>
  new THREE.TubeGeometry(
    new Helix(x0, x1, radius, turns),
    Math.ceil(turns * SEG.helixPerTurn),
    wire,
    SEG.tube,
    false,
  )

/** The clip: a bent strip of spring steel, drawn side-on and extruded across. */
function clipStripGeometry() {
  const { path, thick, width, bend } = CLIP.strip
  const c = filletPolyline(path, bend, 6)
  const top: THREE.Vector2[] = []
  const bottom: THREE.Vector2[] = []
  for (let i = 0; i < c.length; i++) {
    const p = c[Math.max(0, i - 1)]
    const n = c[Math.min(c.length - 1, i + 1)]
    const len = Math.hypot(n[0] - p[0], n[1] - p[1])
    const nx = -(n[1] - p[1]) / len
    const ny = (n[0] - p[0]) / len
    top.push(new THREE.Vector2(U(c[i][0] + (nx * thick) / 2), U(c[i][1] + (ny * thick) / 2)))
    bottom.push(new THREE.Vector2(U(c[i][0] - (nx * thick) / 2), U(c[i][1] - (ny * thick) / 2)))
  }
  const shape = new THREE.Shape([...top, ...bottom.reverse()])
  return bevelExtrude(shape, U(width), U(SOFT.bevel), 2)
}

export function buildPen(looks: LookSystem): PenScene {
  const geometries: THREE.BufferGeometry[] = []
  const g = <G extends THREE.BufferGeometry>(geo: G): G => (geometries.push(geo), geo)
  const merge = (list: THREE.BufferGeometry[]) => {
    const out = mergeGeometries(list)
    for (const geo of list) geo.dispose()
    return g(out)
  }
  const parts: PartDef[] = []
  const riders: Rider[] = []
  const instanced: THREE.InstancedMesh[] = []

  const mesh = (id: string, geo: THREE.BufferGeometry, role?: MaterialRole, tint?: number) => {
    const meta = partMeta(id)
    return looks.mesh(geo, role ?? meta.material, meta.group, tint ?? PART_TINT[id])
  }
  const def = (id: string, object: THREE.Object3D) => {
    const meta = partMeta(id)
    object.userData.partId = id
    parts.push({
      id,
      object,
      labelKey: meta.labelKey,
      group: meta.group,
      material: meta.material,
      clip: meta.clip,
    })
    return object
  }

  const root = new THREE.Group()
  const pen = new THREE.Group()
  const inner = new THREE.Group()
  inner.position.x = -U(PEN.frontLockedA)
  pen.add(inner)
  root.add(pen)

  // ---------- upper barrel ----------
  const { upper, lower } = BARREL
  inner.add(
    def(
      'upper-barrel',
      mesh(
        'upper-barrel',
        g(
          lathe(
            [
              [upper.capHoleR, upper.a0],
              [BARREL.outerR, upper.a0],
              [BARREL.outerR, upper.a1],
              [BARREL.innerR, upper.a1],
              [BARREL.innerR, upper.a0 + upper.capThick],
              [upper.capHoleR, upper.a0 + upper.capThick],
              [upper.capHoleR, upper.a0],
            ],
            upper.round,
          ),
        ),
      ),
    ),
  )

  // ---------- lower barrel with its threaded spigot ----------
  const turns = (BARREL.thread.a1 - BARREL.thread.a0) / BARREL.thread.pitch
  inner.add(
    def(
      'lower-barrel',
      mesh(
        'lower-barrel',
        merge([
          lathe(
            [
              [lower.spigotInnerR, lower.spigotA0],
              [lower.spigotR, lower.spigotA0],
              [lower.spigotR, lower.a0],
              [BARREL.outerR, lower.a0],
              [BARREL.outerR, lower.a1],
              [BARREL.innerR, lower.a1],
              [BARREL.innerR, lower.boreA1],
              [lower.spigotInnerR, lower.boreA1],
              [lower.spigotInnerR, lower.spigotA0],
            ],
            SOFT.barrel / 2,
          ),
          helixTube(
            U(BARREL.thread.a0),
            U(BARREL.thread.a1),
            U(lower.spigotR),
            turns,
            U(BARREL.thread.r),
          ),
        ]),
      ),
    ),
  )

  // ---------- nose cone ----------
  inner.add(
    def(
      'nose-cone',
      mesh('nose-cone', g(lathe([...NOSE.outer, ...NOSE.inner, NOSE.outer[0]] as Pt[], SOFT.nose))),
    ),
  )

  // ---------- pocket clip: collar + spring strip + rolled tip ----------
  const strip = g(clipStripGeometry())
  const bead = new THREE.SphereGeometry(U(CLIP.bead.r), SEG.small, SEG.small).translate(
    U(CLIP.bead.a),
    U(CLIP.bead.y),
    0,
  )
  inner.add(
    def(
      'pocket-clip',
      mesh(
        'pocket-clip',
        merge([
          lathe(
            [
              [CLIP.collar.r0, CLIP.collar.a0],
              [CLIP.collar.r1, CLIP.collar.a0],
              [CLIP.collar.r1, CLIP.collar.a1],
              [CLIP.collar.r0, CLIP.collar.a1],
              [CLIP.collar.r0, CLIP.collar.a0],
            ],
            SOFT.collar,
          ),
          strip,
          bead,
        ]),
      ),
    ),
  )

  // ---------- plunger: a hollow stem with a rounded button and a guide flange ----------
  const f = PLUNGER.flange
  const plunger = mesh(
    'plunger',
    merge([
      lathe(
        [
          [0.001, PLUNGER.a0],
          [PLUNGER.outerR, PLUNGER.a0],
          [PLUNGER.outerR, PLUNGER.a1],
          [PLUNGER.innerR, PLUNGER.a1],
          [PLUNGER.innerR, PLUNGER.a0 + PLUNGER.topRound * 2],
          [0.001, PLUNGER.a0 + PLUNGER.topRound * 2],
          [0.001, PLUNGER.a0],
        ],
        PLUNGER.topRound,
      ),
      lathe(
        [
          [PLUNGER.outerR - 0.2, f.a0],
          [f.r, f.a0],
          [f.r, f.a1],
          [PLUNGER.outerR - 0.2, f.a1],
          [PLUNGER.outerR - 0.2, f.a0],
        ],
        SOFT.collar,
      ),
    ]),
  )
  inner.add(def('plunger', plunger))
  riders.push({ object: plunger, restX: 0 })

  // ---------- ratchet cam: a sleeve with four bevelled lugs ----------
  const lugs: THREE.BufferGeometry[] = []
  const lug = CAM.lug
  for (let j = 0; j < PHYS.lugs; j++) {
    const c = (360 / PHYS.lugs) * j
    lugs.push(
      bentPrism(
        [
          [c - lug.halfDeg, lug.a0 + lug.bevel],
          [c + lug.halfDeg, lug.a0],
          [c + lug.halfDeg, lug.a1],
          [c - lug.halfDeg, lug.a1],
        ],
        lug.r0,
        lug.r1,
      ),
    )
  }
  const cam = mesh(
    'ratchet-cam',
    merge([
      lathe(
        [
          [CAM.innerR, CAM.a0],
          [CAM.outerR, CAM.a0],
          [CAM.outerR, CAM.a1],
          [CAM.innerR, CAM.a1],
          [CAM.innerR, CAM.a0],
        ],
        SOFT.cam,
      ),
      ...lugs,
    ]),
  )
  inner.add(def('ratchet-cam', cam))
  riders.push({ object: cam, restX: 0 })

  // ---------- fixed teeth: plate, ridges with ramps, stoppers ----------
  const ring: THREE.BufferGeometry[] = [
    lathe(
      [
        [RING.innerR, RING.a0 - RING.plate],
        [RING.outerR, RING.a0 - RING.plate],
        [RING.outerR, RING.a0],
        [RING.innerR, RING.a0],
        [RING.innerR, RING.a0 - RING.plate],
      ],
      SOFT.stopper,
    ),
  ]
  const pitch = 360 / PHYS.slots
  for (let k = 0; k < PHYS.slots; k++) {
    const left = k * pitch + RING.slotHalfDeg
    const right = (k + 1) * pitch - RING.slotHalfDeg
    // the lug passes the tooth tip on the left, the ramp climbs toward the next slot on the right
    ring.push(
      bentPrism(
        [
          [left, RING.a0],
          [right, RING.a0],
          [right, RING.valleyA],
          [left, RING.tipA],
        ],
        RING.innerR,
        RING.outerR,
      ),
    )
    if (k % 2 === 1)
      ring.push(
        bentPrism(
          [
            [k * pitch - RING.slotHalfDeg, RING.a0],
            [k * pitch + RING.slotHalfDeg, RING.a0],
            [k * pitch + RING.slotHalfDeg, RING.stopA],
            [k * pitch - RING.slotHalfDeg, RING.stopA],
          ],
          RING.innerR,
          RING.outerR,
        ),
      )
  }
  inner.add(def('fixed-teeth', mesh('fixed-teeth', merge(ring))))

  // ---------- return spring (scaled along X from its seat on the nose cone) ----------
  const springGeo = g(
    helixTube(
      U(SPRING.a0),
      U(SPRING.a1),
      U(PHYS.spring.meanD / 2),
      PHYS.spring.activeCoils,
      U(SPRING.wireR),
    ),
  )
  const spring = mesh('return-spring', springGeo)
  inner.add(def('return-spring', spring))

  // ---------- refill: glass tube, the ink inside, and the steel collar ----------
  const refill = new THREE.Group()
  refill.add(
    mesh(
      'refill',
      g(
        lathe(
          [
            [0.001, REFILL.a0],
            [REFILL.outerR, REFILL.a0],
            [REFILL.outerR, REFILL.a1],
            [REFILL.innerR, REFILL.a1],
            [REFILL.innerR, REFILL.a0 + REFILL.topRound * 1.2],
            [0.001, REFILL.a0 + REFILL.topRound * 1.2],
            [0.001, REFILL.a0],
          ],
          REFILL.topRound,
        ),
      ),
    ),
    mesh(
      'refill',
      g(
        lathe(
          [
            [REFILL.outerR - 0.05, REFILL.collar.a0],
            [REFILL.collar.r, REFILL.collar.a0],
            [REFILL.collar.r, REFILL.collar.a1],
            [REFILL.outerR - 0.05, REFILL.collar.a1],
            [REFILL.outerR - 0.05, REFILL.collar.a0],
          ],
          SOFT.collar,
        ),
      ),
      'steel',
    ),
  )
  inner.add(def('refill', refill))
  riders.push({ object: refill, restX: 0 })

  const ink = mesh(
    'ink',
    g(
      lathe(
        [
          [0.001, REFILL.inkA0],
          [REFILL.innerR - 0.02, REFILL.inkA0],
          [REFILL.innerR - 0.02, REFILL.inkA1],
          [0.001, REFILL.inkA1],
          [0.001, REFILL.inkA0],
        ],
        SOFT.stopper,
      ),
    ),
  )
  inner.add(def('ink', ink))
  riders.push({ object: ink, restX: 0 })

  // ---------- tip socket: cone, neck and a crimped lip around the ball ----------
  const ballR = PHYS.ball.d / 2
  const lipA = TIP.ballA + TIP.lip.a
  const socket = mesh(
    'tip-socket',
    g(
      lathe(
        [
          [TIP.cone.r0, TIP.cone.a0],
          [TIP.cone.r1, TIP.cone.a1],
          [TIP.neckR, TIP.cone.a1 + 0.3],
          [TIP.neckR, lipA - 0.3],
          [TIP.lip.r0, lipA],
          [TIP.lip.r1, lipA],
          [ballR + 0.01, TIP.ballA],
          [ballR + 0.01, TIP.ballA - 0.5],
          [0.22, TIP.ballA - 0.9],
          [0.22, TIP.cone.a0],
          [REFILL.innerR, TIP.cone.a0],
          [TIP.cone.r0, TIP.cone.a0],
        ],
        SOFT.socket,
      ),
    ),
  )
  inner.add(def('tip-socket', socket))
  riders.push({ object: socket, restX: 0 })

  // ---------- the ball: sphere with a few dark dots so its roll can be seen ----------
  const ball = new THREE.Group()
  ball.position.x = U(TIP.ballA)
  const ballSpin = new THREE.Group()
  ball.add(ballSpin)
  ballSpin.add(mesh('ball', g(new THREE.SphereGeometry(U(ballR), SEG.ball, SEG.ball))))
  const dots: THREE.BufferGeometry[] = []
  const place = (ang: number, lat: number, side: number) => {
    const d = new THREE.SphereGeometry(U(TIP.dots.r), SEG.dot, SEG.dot)
    d.translate(
      U(ballR) * Math.cos(lat) * Math.cos(ang),
      U(ballR) * Math.cos(lat) * Math.sin(ang),
      side * U(ballR) * Math.sin(lat),
    )
    dots.push(d)
  }
  for (let i = 0; i < TIP.dots.count; i++) {
    const ang = (i / TIP.dots.count) * Math.PI * 2
    place(ang, rad(TIP.dots.tiltDeg), 1)
    place(ang + Math.PI / TIP.dots.count, rad(TIP.dots.tiltDeg), -1)
  }
  ballSpin.add(looks.mesh(merge(dots), 'rubber', partMeta('ball').group))
  inner.add(def('ball', ball))
  riders.push({ object: ball, restX: ball.position.x })

  // ---------- ink film: a ring of wet ink where the lip meets the ball ----------
  const film = mesh(
    'ink-film',
    g(
      new THREE.TorusGeometry(U(TIP.film.ringR), U(TIP.film.tube), SEG.small, SEG.round).rotateY(
        Math.PI / 2,
      ),
    ),
  )
  film.position.x = U(TIP.film.a)
  inner.add(def('ink-film', film))
  riders.push({ object: film, restX: film.position.x })

  // ---------- paper that slides under the nib, and the ink line on it ----------
  const paper = new THREE.Group()
  const sheet = mesh(
    'writing-paper',
    g(roundedBox(U(PAPER.x1 - PAPER.x0), U(PAPER.thick), U(PAPER.halfZ * 2), U(PAPER.round), 2)),
  )
  sheet.position.set(U((PAPER.x0 + PAPER.x1) / 2), -U(PAPER.thick) / 2, 0)
  paper.add(def('writing-paper', sheet))
  const lineGeo = g(
    new THREE.BoxGeometry(1, U(PAPER.inkThick), U(PHYS.ball.lineW)).translate(
      0.5,
      U(PAPER.inkThick) / 2,
      0,
    ),
  )
  const lineMat = looks.material(
    partMeta('ink-line').material,
    partMeta('ink-line').group,
    PAPER.inkTint,
  )
  const inkLines = new THREE.InstancedMesh(lineGeo, lineMat, PHYS.maxRuns)
  inkLines.frustumCulled = false
  // unused instances stay flat at the paper origin, so the part always has a (tiny) size
  for (let i = 0; i < PHYS.maxRuns; i++) inkLines.setMatrixAt(i, FLAT)
  looks.adopt(inkLines)
  instanced.push(inkLines)
  paper.add(def('ink-line', inkLines))
  root.add(paper)

  return {
    root,
    parts,
    geometries,
    instanced,
    looks,
    pen,
    riders,
    cam,
    spring,
    ballSpin,
    paper,
    inkLines,
  }
}
