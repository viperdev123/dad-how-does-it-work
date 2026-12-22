import * as THREE from 'three'
import CameraControls from 'camera-controls'

CameraControls.install({
  THREE: {
    Vector2: THREE.Vector2,
    Vector3: THREE.Vector3,
    Vector4: THREE.Vector4,
    Quaternion: THREE.Quaternion,
    Matrix4: THREE.Matrix4,
    Spherical: THREE.Spherical,
    Box3: THREE.Box3,
    Sphere: THREE.Sphere,
    Raycaster: THREE.Raycaster,
  },
})

export interface CameraView {
  id: string
  labelKey: string
  position: [number, number, number]
  target: [number, number, number]
  /** only reachable from a tour, not offered as a button */
  tourOnly?: boolean
}

/** Narrow screens pull the camera back so everything stays in view (SPEC §6.3). */
export const aspectFactor = (aspect: number) => Math.max(1, 1.55 / aspect)

export function viewPosition(v: CameraView, aspect: number): THREE.Vector3 {
  const t = new THREE.Vector3(...v.target)
  return new THREE.Vector3(...v.position).sub(t).multiplyScalar(aspectFactor(aspect)).add(t)
}

export class CameraRig {
  readonly controls: CameraControls
  views: CameraView[] = []
  private reduced = matchMedia('(prefers-reduced-motion: reduce)')

  constructor(
    private camera: THREE.PerspectiveCamera,
    dom: HTMLElement,
  ) {
    this.controls = new CameraControls(camera, dom)
    this.controls.smoothTime = 0.35
    this.controls.minDistance = 1.5 // the zoomed-in synchro view sits ~2.3 from its target
    this.controls.maxDistance = 40
  }

  setViews(views: CameraView[], instant = true) {
    this.views = views
    if (views[0]) this.goView(views[0].id, instant)
  }

  goView(id: string, instant = false) {
    const v = this.views.find((x) => x.id === id)
    if (!v) return
    const p = viewPosition(v, this.camera.aspect || 1.5)
    const [tx, ty, tz] = v.target
    void this.controls.setLookAt(p.x, p.y, p.z, tx, ty, tz, !(instant || this.reduced.matches))
  }

  /** fly to an arbitrary pose (tour steps can carry their own camera) */
  goTo(position: [number, number, number], target: [number, number, number], instant = false) {
    const p = viewPosition({ id: '', labelKey: '', position, target }, this.camera.aspect || 1.5)
    void this.controls.setLookAt(p.x, p.y, p.z, ...target, !(instant || this.reduced.matches))
  }

  update(dt: number) {
    return this.controls.update(dt)
  }

  dispose() {
    this.controls.dispose()
  }
}
