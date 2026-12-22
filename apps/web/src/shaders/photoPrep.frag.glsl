// Runs once per photo: turns it into a loose painting of itself (rgb) and a
// pencil sketch of its outlines (alpha).
uniform sampler2D uSrc;
uniform vec2 uTexel;
uniform float uSketch;
in vec2 vUv;
out vec4 outColor;
float lum(vec2 p) {
  float s = 0.0;
  for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) s += dot(texture(uSrc, p + vec2(i, j) * uTexel * 1.6).rgb, vec3(0.3, 0.55, 0.15));
  return s / 9.0;
}
void main() {
  const int R = 5;
  vec3 best = vec3(0.0); float low = 1e9;
  for (int k = 0; k < 4; k++) {
    vec2 dir = vec2(k < 2 ? 1.0 : -1.0, (k & 1) == 0 ? 1.0 : -1.0);
    vec3 sum = vec3(0.0), sq = vec3(0.0);
    for (int i = 0; i <= R; i++) for (int j = 0; j <= R; j++) {
      vec3 c = texture(uSrc, vUv + dir * vec2(i, j) * uTexel).rgb;
      sum += c; sq += c * c;
    }
    float n = float((R + 1) * (R + 1));
    sum /= n; vec3 v = abs(sq / n - sum * sum);
    float t = v.r + v.g + v.b;
    if (t < low) { low = t; best = sum; }
  }
  float e = texture(uSrc, vUv).a;
  if (uSketch > 0.5) {
    vec2 d = uTexel * 1.5;
    float gx = lum(vUv + vec2(d.x, 0)) - lum(vUv - vec2(d.x, 0));
    float gy = lum(vUv + vec2(0, d.y)) - lum(vUv - vec2(0, d.y));
    float g = length(vec2(gx, gy));
    vec2 along = vec2(gx, gy) / max(g, 1e-4) * uTexel * 1.6;
    // Keep only the crest of each edge, so outlines are lines and not bands.
    float ahead = abs(lum(vUv + along * 2.0) - lum(vUv)), back = abs(lum(vUv) - lum(vUv - along * 2.0));
    float crest = 1.0 - smoothstep(0.0, 0.55, abs(ahead - back) / max(ahead + back, 1e-3));
    e = smoothstep(0.07, 0.17, g) * crest;
  }
  outColor = vec4(best, e);
}
