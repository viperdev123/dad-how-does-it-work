import * as THREE from 'three'
import type { LookId } from './looks'

export interface FlowTube {
  id: string
  points: [number, number, number][]
  /** shown while this returns true for the mechanism's active flow ids */
  when: (on: Set<string>) => boolean
}

const COLOR: Record<LookId, number> = { studio: 0xff7a2a, blueprint: 0xff4f00 }
const RADIUS = 0.07

const vertex = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`
const fragment = `
uniform float uTime; uniform float uLen; uniform vec3 uColor; varying vec2 vUv;
void main(){
  float d = fract(vUv.x * uLen * 0.9 - uTime * 1.1);
  float a = smoothstep(0.0, 0.12, d) * (1.0 - smoothstep(0.45, 0.6, d));
  gl_FragColor = vec4(uColor * (0.7 + 1.1 * a), 0.28 + 0.72 * a);
}`

/** Glowing tubes with moving dashes that show which way power travels (SPEC §6.4, optional). */
export class TubeFlow {
  enabled = true
  private items: { tube: FlowTube; mesh: THREE.Mesh; mat: THREE.ShaderMaterial }[] = []
  private group = new THREE.Group()

  constructor(
    tubes: FlowTube[],
    private scene: THREE.Object3D,
  ) {
    for (const tube of tubes) {
      const pts = tube.points.map((p) => new THREE.Vector3(...p))
      const path = new THREE.CurvePath<THREE.Vector3>()
      for (let i = 1; i < pts.length; i++) path.add(new THREE.LineCurve3(pts[i - 1], pts[i]))
      const geo = new THREE.TubeGeometry(path, pts.length * 14, RADIUS, 8, false)
      const mat = new THREE.ShaderMaterial({
        vertexShader: vertex,
        fragmentShader: fragment,
        transparent: true,
        depthTest: false,
        depthWrite: false,
        toneMapped: false,
        uniforms: {
          uTime: { value: 0 },
          uLen: { value: path.getLength() },
          uColor: { value: new THREE.Color(COLOR.studio) },
        },
      })
      const mesh = new THREE.Mesh(geo, mat)
      mesh.renderOrder = 10
      mesh.visible = false
      mesh.frustumCulled = false
      this.group.add(mesh)
      this.items.push({ tube, mesh, mat })
    }
    scene.add(this.group)
  }

  update(t: number, on: Set<string> | null, look: LookId) {
    for (const it of this.items) {
      const show = this.enabled && !!on && it.tube.when(on)
      it.mesh.visible = show
      if (!show) continue
      it.mat.uniforms.uTime.value = t
      ;(it.mat.uniforms.uColor.value as THREE.Color).setHex(COLOR[look])
    }
  }

  dispose() {
    this.scene.remove(this.group)
    for (const it of this.items) {
      it.mesh.geometry.dispose()
      it.mat.dispose()
    }
    this.items = []
  }
}
