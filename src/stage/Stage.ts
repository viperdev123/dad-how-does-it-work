import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { CameraRig } from './camera'
import { Cutaway } from './cutaway'
import { LookSystem } from './looks'
import { AdaptiveDpr } from './dpr'
import { PostFx } from './post'

export interface StageOptions {
  mode?: 'full' | 'showcase' | 'thumbnail'
  /** tests only: lets canvas pixels be read back */
  preserveDrawingBuffer?: boolean
  /** skip post-processing (no outline) */
  noPost?: boolean
}

export type FrameCallback = (dt: number, elapsed: number) => void

const MAX_DT = 1 / 20

export function webgl2Supported(): boolean {
  try {
    return !!document.createElement('canvas').getContext('webgl2')
  } catch {
    return false
  }
}

/** Renderer, scene, environment, lights, camera rig, adaptive DPR and the render loop. */
export class Stage {
  readonly renderer: THREE.WebGLRenderer
  readonly scene = new THREE.Scene()
  readonly camera = new THREE.PerspectiveCamera(32, 1, 0.1, 200)
  readonly key = new THREE.DirectionalLight(0xffffff, 1.6)
  readonly rim = new THREE.DirectionalLight(0x9fc4ff, 0.8)
  readonly looks: LookSystem
  readonly cutaway = new Cutaway()
  readonly rig: CameraRig
  readonly mode: NonNullable<StageOptions['mode']>
  /** outline + tone-mapping chain; null on phones */
  readonly post: PostFx | null

  private callbacks = new Set<FrameCallback>()
  private last = 0
  private elapsed = 0
  private dpr: AdaptiveDpr
  private visible = true
  private tabVisible = !document.hidden
  private running = false
  private disposed = false
  private ro: ResizeObserver
  private io: IntersectionObserver
  private envTarget: THREE.WebGLRenderTarget
  private onVisibility = () => {
    this.tabVisible = !document.hidden
    this.sync()
  }

  constructor(
    readonly canvas: HTMLCanvasElement,
    opts: StageOptions = {},
  ) {
    this.mode = opts.mode ?? 'full'
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      preserveDrawingBuffer: opts.preserveDrawingBuffer ?? false,
    })
    const mobile = innerWidth < 700
    this.dpr = new AdaptiveDpr(Math.min(devicePixelRatio, mobile ? 1.25 : 2))
    this.renderer.setPixelRatio(this.dpr.dpr)
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.renderer.localClippingEnabled = true

    const pmrem = new THREE.PMREMGenerator(this.renderer)
    const room = new RoomEnvironment()
    this.envTarget = pmrem.fromScene(room, 0.04)
    this.scene.environment = this.envTarget.texture
    pmrem.dispose()
    room.dispose()

    this.key.position.set(4, 9, 7)
    this.rim.position.set(-8, 3, -6)
    this.scene.add(this.key, this.rim)

    this.post = opts.noPost || mobile ? null : new PostFx(this.renderer, this.scene, this.camera)
    if (this.post) this.renderer.toneMapping = THREE.NoToneMapping // done by the composer
    this.looks = new LookSystem({
      setExposure: (v) =>
        this.post ? (this.post.exposure = v) : (this.renderer.toneMappingExposure = v),
      key: this.key,
      rim: this.rim,
    })
    this.looks.onChange((look) => {
      this.post?.setLook(look)
      this.cutaway.translucentWhenClosed = look === 'blueprint'
      this.cutaway.apply()
    })
    this.looks.set('studio')

    this.rig = new CameraRig(this.camera, canvas)

    this.ro = new ResizeObserver(() => this.resize())
    this.ro.observe(canvas.parentElement ?? canvas)
    this.io = new IntersectionObserver((es) => {
      this.visible = es[es.length - 1].isIntersecting
      this.sync()
    })
    this.io.observe(canvas)
    document.addEventListener('visibilitychange', this.onVisibility)
    this.resize()
  }

  /** Register a per-frame callback (dt in seconds, clamped). Returns an unsubscribe function. */
  onFrame(cb: FrameCallback) {
    this.callbacks.add(cb)
    return () => this.callbacks.delete(cb)
  }

  start() {
    if (this.disposed) return
    this.running = true
    this.sync()
  }

  stop() {
    this.running = false
    this.sync()
  }

  resize() {
    const p = this.canvas.parentElement ?? this.canvas
    const w = Math.max(1, p.clientWidth)
    const h = Math.max(1, p.clientHeight)
    this.renderer.setSize(w, h, false)
    this.post?.setSize(w, h)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
  }

  /** Loop runs only while started, tab visible and canvas in the viewport. */
  private sync() {
    const go = this.running && this.visible && this.tabVisible && !this.disposed
    if (go) {
      this.last = performance.now()
      this.renderer.setAnimationLoop(this.frame)
    } else {
      this.renderer.setAnimationLoop(null)
    }
  }

  private frame = () => {
    const now = performance.now()
    const dt = Math.min((now - this.last) / 1000, MAX_DT)
    this.last = now
    this.elapsed += dt
    for (const cb of this.callbacks) cb(dt, this.elapsed)
    this.rig.update(dt)
    const next = this.dpr.update(dt)
    if (next !== null) {
      this.renderer.setPixelRatio(next)
      this.resize()
    }
    if (this.post) this.post.render(dt)
    else this.renderer.render(this.scene, this.camera)
  }

  dispose() {
    if (this.disposed) return
    this.disposed = true
    this.sync()
    this.ro.disconnect()
    this.io.disconnect()
    document.removeEventListener('visibilitychange', this.onVisibility)
    this.callbacks.clear()
    this.rig.dispose()
    this.cutaway.dispose()
    this.looks.dispose()
    // safety net: anything still in the scene that the mechanism did not dispose
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh
      m.geometry?.dispose()
      const mat = m.material as THREE.Material | THREE.Material[] | undefined
      if (mat) for (const x of Array.isArray(mat) ? mat : [mat]) x.dispose()
    })
    this.scene.clear()
    this.post?.dispose()
    this.envTarget.dispose()
    this.renderer.dispose()
    this.renderer.forceContextLoss()
  }
}
