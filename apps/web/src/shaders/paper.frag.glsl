uniform sampler2D uPaint;  // color, granulation
uniform sampler2D uPaper;  // tooth height, relief
uniform vec2 uTexel;
uniform float uPaperScale, uSmooth, uBleed, uGrain, uPaperGrain, uTooth;
uniform vec2 uInvScreen;
out vec4 outColor;

// Four-quadrant Kuwahara: each pixel takes the color of its calmest neighbor
// patch, which turns noise into small flat dabs and keeps edges.
vec4 kuwahara(vec2 uv) {
  vec4 best = vec4(0.0);
  float low = 1e9;
  for (int k = 0; k < 4; k++) {
    vec2 dir = vec2(k < 2 ? 1.0 : -1.0, (k & 1) == 0 ? 1.0 : -1.0);
    vec4 sum = vec4(0.0); float sq = 0.0, l1 = 0.0;
    for (int i = 0; i <= 2; i++) for (int j = 0; j <= 2; j++) {
      vec4 c = texture(uPaint, uv + dir * vec2(i, j) * uTexel);
      float l = dot(c.rgb, vec3(0.35, 0.45, 0.2));
      sum += c; l1 += l; sq += l * l;
    }
    sum /= 9.0; l1 /= 9.0;
    float v = sq / 9.0 - l1 * l1;
    if (v < low) { low = v; best = sum; }
  }
  return best;
}

void main() {
  vec2 uv = gl_FragCoord.xy * uPaperScale;
  vec3 tooth = texture(uPaper, uv / 1024.0).rgb;
  float grain = tooth.r * 2.0 - 1.0;
  // Color creeps a hair along the fibers of the sheet.
  vec2 st = gl_FragCoord.xy * uInvScreen + (tooth.gb - 0.5) * uInvScreen * uBleed;
  vec4 raw = texture(uPaint, st);
  vec4 c = uSmooth > 0.0 && raw.a > 0.0 ? mix(raw, kuwahara(st), uSmooth) : raw;
  vec3 od = max(-log(max(c.rgb, 0.004) / PAPER), 0.0);
  od *= 1.0 + c.a * grain * uGrain * uPaperGrain * 2.0;
  vec3 col = PAPER * exp(-od) * (1.0 + (tooth.b - 0.5) * uTooth);
  outColor = vec4(min(col, 1.0), 1.0);
}
