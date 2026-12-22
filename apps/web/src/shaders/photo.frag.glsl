uniform sampler2D uPhoto, uPainted, uPaper;
uniform vec2 uInvScreen, uSize, uOrigin; // photo size and lower left corner, px
uniform float uPaperScale, uTooth, uSketch, uWash, uFocus, uWet, uFadeIn, uEdge, uSeed, uTorn, uRun;
out vec4 outColor;
void main() {
  // Paint units here: a landscape photo is 1000 wide. Tall ones beside it get
  // brush marks and torn edges of the same size.
  float k = 1000.0 / max(uSize.x, uSize.y * 1.45);
  vec2 p = (gl_FragCoord.xy - uOrigin) * k;
  vec2 size = uSize * k;
  vec2 uv = p / size;
  vec3 P = vec3(p, uSeed * 512.0);
  vec2 c = p - size * 0.5;

  vec2 b = abs(c) - size * 0.5;
  float box = -(length(max(b, 0.0)) + min(max(b.x, b.y), 0.0)); // positive inside
  float torn = ((fbm(P, 60.0, 1.0) - 0.5) * 24.0 + (fbm(P, 13.0, 2.0) - 0.5) * 9.0 - 9.0) * uTorn;
  float spill = (fbm(P, 130.0, 3.0) - 0.36) * 150.0 + (fbm(P, 26.0, 4.0) - 0.5) * 34.0;
  spill *= uRun;
  float frame = box + mix(torn, spill, uWet);

  float dist = length(c * vec2(1.0, 1.25));
  float washSd = wetFront(uWash >= 1.0 ? 1e4 : uWash * 1150.0 - 170.0, dist, P, 0.72, 11.0);
  float focusSd = wetFront(uFocus >= 1.0 ? 1e4 : uFocus * 1150.0 - 240.0, dist, P, 0.62, 23.0);
  float sd = min(frame, washSd);

  vec2 drift = (fbm2(P, 46.0, 6.0) - 0.5) * 16.0 / size;
  vec2 muv = 1.0 - abs(1.0 - abs(uv)); // mirror past the frame, where paint has run
  vec2 puv = 1.0 - abs(1.0 - abs(uv + drift));
  vec4 painted = texture(uPainted, puv);
  vec3 photo = texture(uPhoto, muv).rgb;

  vec3 tooth = texture(uPaper, gl_FragCoord.xy * uPaperScale / 1024.0).rgb;
  float grain = tooth.r * 2.0 - 1.0;
  float lit = 1.0 + (tooth.b - 0.5) * uTooth;

  // The painting: the photo's own colors as pigment.
  vec3 od = max(-log(max(painted.rgb, 0.03) / PAPER), 0.0);
  float pool = fbm(P, 95.0, 8.0), fine = fbm(P, 24.0, 9.0);
  // Fewer tones, same hue: step the amount of pigment, not each channel.
  float load = dot(od, vec3(0.3333));
  float stepped = floor(load * 5.0 + 0.5 + (fine - 0.5) * 0.7) / 5.0;
  od *= mix(load, stepped, 0.45) / max(load, 1e-3);
  od = 1.75 * (1.0 - exp(-od / 1.75)); // washes never get as dark as a photo
  od *= 0.66 + 0.5 * pool + 0.3 * (fine - 0.5);
  float rim = exp(-abs(sd - 3.0) / 4.0) * 0.75 * uEdge;
  float backrun = exp(-abs(fbm(P, 120.0, 14.0) - 0.62) * 60.0) * 0.2;
  od *= (1.0 + rim + backrun) * (1.0 + 0.42 * grain);
  od += rim * 0.05;
  od += texture(uPainted, uv).a * step(0.0, box) * INK * 0.35;
  vec3 paintCol = PAPER * exp(-od) * lit;

  float sharp = ss(-26.0, 26.0, focusSd) * ss(-14.0, 6.0, box);
  sharp = uFocus >= 1.0 ? mix(sharp, 1.0, 1.0 - uWet) : sharp;
  vec3 col = mix(paintCol, photo, sharp);
  float a = ss(-1.4, 1.4, sd);

  // Pencil, only where no paint has landed yet.
  float inkA = (1.0 - uFocus) * texture(uPainted, uv).a * step(0.0, box) * ss(0.0, 0.18, uSketch * 1.25 - 0.1 - uv.x) * (1.0 - a) * clamp(0.8 + grain * 0.7, 0.0, 1.0);
  vec3 ink = PAPER * exp(-INK * 0.75);
  float all = max(a, inkA);
  col = mix(ink, col, a / max(all, 1e-4));
  outColor = vec4(col, 1.0) * all * uFadeIn; // premultiplied, for the page behind it
}
