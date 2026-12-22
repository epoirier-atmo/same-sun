precision highp float;
in vec3 position;
in vec4 aDrop;   // x, y, radius (paint units), birth 0..1
in vec4 aLook;   // squash, angle, green?, wet only?
uniform vec2 uCenter, uScreen;
uniform float uRadius, uReveal, uWet, uAmount;
out vec2 vP;
out float vR;
flat out vec2 vKind;
void main() {
  float grown = smoothstep(aDrop.w, aDrop.w + 0.05, uReveal);
  float r = aDrop.z * grown * mix(1.0, uWet, aLook.w) * mix(1.0, 1.35, uWet) * step(0.001, uAmount);
  vR = r;
  vP = position.xy * (r + 3.0);
  vKind = vec2(aLook.z, aDrop.w);
  float c = cos(aLook.y), s = sin(aLook.y);
  vec2 p = mat2(c, s, -s, c) * (vP * vec2(1.0, aLook.x)) + aDrop.xy;
  vec2 screen = uCenter + p / 750.0 * uRadius;
  gl_Position = r < 0.05 ? vec4(2.0) : vec4(screen / uScreen * 2.0 - 1.0, 0.0, 1.0);
}
