import * as THREE from 'three'
import {
  BlendFunction,
  KernelSize,
  Effect,
  EffectComposer,
  EffectPass,
  OutlineEffect,
  RenderPass,
  ToneMappingEffect,
  ToneMappingMode,
} from 'postprocessing'

/** three applies exposure before tone mapping; postprocessing's ToneMappingEffect has none. */
class ExposureEffect extends Effect {
  constructor() {
    super(
      'ExposureEffect',
      'uniform float exposure; void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) { outputColor = vec4(inputColor.rgb * exposure, inputColor.a); }',
      { uniforms: new Map([['exposure', new THREE.Uniform(1)]]) },
    )
  }
  set exposure(v: number) {
    this.uniforms.get('exposure')!.value = v
  }
}

/**
 * Post-processing chain: exposure → ACES tone mapping → outline. Used on desktop only (SPEC §4.3
 * drops the outline on phones). Tone mapping happens here because a composer renders to buffers.
 */
export class PostFx {
  readonly composer: EffectComposer
  readonly outline: OutlineEffect
  private exposureEffect = new ExposureEffect()
  private selection = new Set<THREE.Object3D>()

  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) {
    this.composer = new EffectComposer(renderer, {
      frameBufferType: THREE.HalfFloatType,
      multisampling: 4,
    })
    // draw calls of every pass add up over a frame (reset in render), so the count means the whole frame
    renderer.info.autoReset = false
    this.composer.addPass(new RenderPass(scene, camera))
    this.outline = new OutlineEffect(scene, camera, {
      blendFunction: BlendFunction.SCREEN,
      edgeStrength: 6,
      visibleEdgeColor: 0xff6a1a,
      hiddenEdgeColor: 0xff6a1a,
      xRay: true,
      blur: true,
      kernelSize: KernelSize.SMALL,
      height: 720,
    })
    const tone = new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC })
    this.composer.addPass(new EffectPass(camera, this.exposureEffect, tone, this.outline))
  }

  set exposure(v: number) {
    this.exposureEffect.exposure = v
  }

  /** Light backgrounds need a dark, alpha-blended outline; SCREEN only brightens. */
  setLook(look: 'studio' | 'blueprint') {
    const light = look === 'blueprint'
    this.outline.blendMode.blendFunction = light ? BlendFunction.ALPHA : BlendFunction.SCREEN
    const hex = light ? 0xe04400 : 0xff6a1a
    this.outline.visibleEdgeColor.setHex(hex)
    this.outline.hiddenEdgeColor.setHex(hex)
  }

  /** Objects whose silhouettes are outlined (hover, selection and tour focus). */
  setSelection(objects: Iterable<THREE.Object3D>) {
    const next = new Set(objects)
    // OutlineEffect selects meshes, so expand groups
    this.outline.selection.clear()
    this.selection = next
    for (const o of next)
      o.traverse((c) => (c as THREE.Mesh).isMesh && this.outline.selection.add(c))
  }

  get active() {
    return this.selection.size > 0
  }

  setSize(w: number, h: number) {
    this.composer.setSize(w, h, false)
  }

  render(dt: number) {
    this.composer.getRenderer()?.info.reset()
    this.composer.render(dt)
  }

  dispose() {
    this.composer.dispose()
  }
}
