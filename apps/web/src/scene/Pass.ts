import * as THREE from 'three'

const FULL = `precision highp float; in vec3 position; out vec2 vUv;
void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`
const tri = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))
export const camera = new THREE.Camera()

/** One shader drawn over the whole target. */
export class Pass {
  readonly mat: THREE.RawShaderMaterial
  readonly scene = new THREE.Scene()
  constructor(fragmentShader: string, uniforms: Record<string, THREE.IUniform>, opts: Partial<THREE.ShaderMaterialParameters> = {}, geometry: THREE.BufferGeometry = tri) {
    this.mat = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: FULL, depthTest: false, depthWrite: false, ...opts,
      fragmentShader, uniforms,
    })
    const mesh = new THREE.Mesh(geometry, this.mat)
    mesh.frustumCulled = false
    this.scene.add(mesh)
  }
  set(name: string, v: unknown) {
    const u = this.mat.uniforms[name]
    if (u.value?.set && Array.isArray(v)) u.value.set(...v)
    else u.value = v
  }
}
export const u = (names: string, vec2 = '') => ({
  ...Object.fromEntries(names.split(' ').filter(Boolean).map((n) => [n, { value: 0 as unknown }])),
  ...Object.fromEntries(vec2.split(' ').filter(Boolean).map((n) => [n, { value: new THREE.Vector2() as unknown }])),
})
