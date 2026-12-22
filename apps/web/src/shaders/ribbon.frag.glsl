// The line, unrolled: real ground above it, real depth below it.
uniform highp sampler2D uGround; // two rows of 2160: the line, two ridges behind it (meters), land
uniform sampler2D uClimate, uCoast; // as on the globe
uniform vec2 uSize;   // px
uniform float uAt;    // longitude at the center, degrees, not wrapped
uniform float uPpd;   // px per degree
uniform float uBase;  // px from the bottom to the line
uniform float uPx;    // paint units per px
uniform float uLat;   // radians
uniform float uReveal, uTall, uClimateReady, uEdge, uLine;
const int DOTS = 20;
uniform vec3 uMark[DOTS]; // px from the center, how far open, how big

out vec4 outColor;
vec3 od, odGrain;
void lay(float dens, vec3 pigment, float gran) { vec3 d = max(dens, 0.0) * pigment; od += d; odGrain += d * gran; }

vec4 cell(int i) { i = (i % 4320 + 4320) % 4320; return texelFetch(uGround, ivec2(i % 2160, i / 2160), 0); }
vec4 ground(float deg) {
  float f = (deg + 180.0) * 12.0 - 0.5;
  int i = int(floor(f));
  return mix(cell(i), cell(i + 1), f - floor(f));
}
/** Averaged over a few cells, for things that should not be jagged. */
vec4 soft(float deg, float wide) { vec4 s = vec4(0.0); for (int i = -3; i <= 3; i++) s += ground(deg + float(i) * wide / 3.0); return s / 7.0; }

float rnd(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
/** Flat angular dabs, the way a loaded brush blocks in rock. x is the tone, y the distance to the dab's edge. */
vec2 dabs(vec2 p, float seed) {
  vec2 c = floor(p), f = p - c; float d1 = 9.0, d2 = 9.0, tone = 0.0;
  for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) {
    vec2 o = vec2(i, j), h = vec2(rnd(c + o + seed), rnd(c + o + seed + 31.7));
    float d = length((o + h - f) * vec2(1.0, 0.9));
    if (d < d1) { d2 = d1; d1 = d; tone = rnd(c + o + seed + 71.3); } else d2 = min(d2, d);
  }
  return vec2(tone, d2 - d1);
}

void main() {
  vec2 px = gl_FragCoord.xy;
  float dx = px.x - uSize.x * 0.5, deg = uAt + dx / uPpd, y = (px.y - uBase) * uPx;
  // Paint is fixed to the ground, so it moves with it.
  vec3 P = vec3(deg * uPpd * uPx, y, 40.0);
  vec3 S = vec3(px * uPx, 0.0);
  float across = abs(dx) * uPx;
  float rsd = uReveal >= 1.0 ? 1e4 : uReveal * (uSize.x * 0.5 * uPx + 620.0) - 300.0 - across + (fbm(S, 150.0, 61.0) - 0.5) * 420.0 + (fbm(S, 34.0, 64.0) - 0.5) * 90.0;
  if (rsd < 0.0) discard; // the unrolled map is still showing here
  float dry = max(1.2, uPx * 0.8);
  od = vec3(0.0); odGrain = vec3(0.0);
  float mid = fbm(P, 80.0, 32.0), big = fbm(P, 300.0, 31.0), fine = fbm(P, 26.0, 33.0);
  float high = uSize.y * uPx;

  vec4 g = ground(deg), s = soft(deg, 0.5);
  if (y > 0.0) {
    // ---- sky: a few pale washes, mostly bare paper ----
    float cloud = 0.05 + fbm(P * vec3(0.8, 0.9, 1.0), 300.0, 11.0) + 0.25 * (fbm(P, 90.0, 12.0) - 0.5);
    float room = ss(40.0, 330.0, y) * (1.0 - ss(high * 0.42, high * 0.56, y + (mid - 0.5) * 90.0));
    lay(wash((cloud - 0.56) * 420.0, 0.30 * (0.4 + big), 0.25 * uEdge, 5.0, 26.0) * room, CER, 0.6);

    // ---- ridges to the north, then the line itself ----
    vec2 uv = vec2(deg / 360.0 + 0.5, uLat / 3.1415927 + 0.5);
    vec3 cl = mix(vec3(0.4, 0.5, 0.0), textureLod(uClimate, uv, 1.0).rgb, uClimateReady);
    float ice = textureLod(uCoast, uv, 1.0).b;
    for (int k = 2; k >= 0; k--) {
      float hgt = (k == 0 ? g.x : k == 1 ? g.y : g.z), d = 0.5;
      float right = (k == 0 ? ground(deg + d).x : k == 1 ? ground(deg + d).y : ground(deg + d).z);
      float left = (k == 0 ? ground(deg - d).x : k == 1 ? ground(deg - d).y : ground(deg - d).z);
      float top = max(hgt, 0.0) * uTall * uPx + (hgt > 0.0 ? 5.0 + 7.0 * (fine - 0.5) : 0.0);
      top *= 1.0 + 0.16 * float(k);
      float rise = (right - left) * uTall / (2.0 * d * uPpd);
      float sd = (top - y) / sqrt(1.0 + min(rise * rise, 9.0));
      sd = min(sd, (k == 0 ? s.w : 1.0) * 60.0 - (k == 0 ? 24.0 : 0.0)); // only where there is land
      if (hgt <= 0.0 || sd < -5.0) continue;
      vec3 Q = P + vec3(0.0, 0.0, float(k) * 130.0);
      float m = fbm(Q, 60.0, 50.0), w = fbm(Q, 24.0, 52.0);
      // Light from the left: rising ground is lit. Dabs lean with the slope.
      vec2 dab = dabs(vec2(Q.x + (y * 0.5 + 60.0) * (fbm(vec3(Q.xy, 9.0), 260.0, 57.0) - 0.5) * 2.4 + (w - 0.5) * 16.0, y * 0.55 + (m - 0.5) * 40.0) / 54.0, float(k) * 13.0);
      float lit = ss(-0.9, 0.9, clamp(rise, -1.0, 1.0) * 0.28 + (dab.x - 0.5) * 1.6);
      float tall = ss(1200.0, 4200.0, hgt), snow = ss(4300.0, 5600.0, hgt + (m - 0.5) * 900.0) * ss(0.45, 0.9, y / max(top, 1.0) + (w - 0.5) * 0.3);
      snow = max(snow, ss(0.75, 0.95, cl.b + (m - 0.5) * 0.3) * (1.0 - 0.5 * tall));
      snow = max(snow, ss(0.35, 0.75, ice + (m - 0.5) * 0.35));
      float over = ss(-1.0, 3.0, sd);
      od *= 1.0 - 0.78 * over; odGrain *= 1.0 - 0.78 * over; // nearer paint covers most of what is behind
      float far = float(k), bare = 1.0 - 0.9 * snow;
      float arid = clamp(cl.r + 0.35 * (m - 0.5), 0.0, 1.0), green = (1.0 - arid) * (0.4 + 0.8 * cl.g) * (1.0 - 0.75 * tall);
      float near = 1.0 - 0.40 * far;
      lay(wash(sd, bare * near * (0.30 * arid + 0.20 * tall) * (0.5 + m) * (1.0 - 0.3 * far), 0.8 * uEdge, 3.0, dry), OCH, 0.25);
      lay(wash(sd, bare * near * (1.0 - 0.35 * far) * 0.62 * green * (0.45 + m), 0.9 * uEdge, 3.0, dry), SAP, 0.35);
      lay(wash(sd, bare * near * (0.10 + 0.20 * tall + 0.10 * arid) * (0.5 + m), 0.8 * uEdge, 3.0, dry), UMB, 0.5);
      lay(wash(sd, 0.04 + 0.24 * far, 0.35 * uEdge, 3.0, dry), CER, 0.4); // distance turns blue
      // Facets: a second wash on slopes that face away, with its own dry edge.
      lay(wash(min((0.52 - lit) * 60.0, min(dab.y * 54.0, sd - 1.5)), near * (0.24 + 0.14 * tall) * (1.0 - 0.45 * snow), 0.7 * uEdge, 2.4, 1.6), mix(mix(UMB, INK, 0.45), CER, 0.85 * snow), 0.5);
      lay(wash(min((dab.x - 0.62) * 90.0, min(dab.y * 46.0, sd - 2.0)), near * 0.20 * bare, 0.9 * uEdge, 2.2, 1.4), mix(mix(SAP, OCH, arid), UMB, tall), 0.5);
    }
  } else {
    // ---- water: as deep as it really is. Land gets a pale reflection. ----
    float sea = 1.0 - s.w, depth = max(-s.x, 0.0) * sea;
    float bottom = -high * (0.062 + 0.000017 * depth) - (fbm(P, 240.0, 21.0) - 0.5) * high * 0.11 - (fine - 0.5) * 12.0;
    float sd = min(y - bottom, -y + 3.0);
    float deep = ss(800.0, 4800.0, depth);
    float open = 1.0 - 0.6 * ss(0.56, 0.74, fbm(P, 170.0, 23.0));
    float down = clamp(y / min(bottom, -1.0), 0.0, 1.0);
    lay(wash(sd, open * mix(0.22, 0.62, sea) * (0.7 + 0.5 * big), 0.6 * uEdge, 3.0, dry), CER, 0.4);
    lay(wash(sd, open * deep * (0.55 - 0.25 * down) * (0.5 + mid), 0.45 * uEdge, 3.0, dry), DEEP, 0.45);
    lay(wash(min((fbm(P, 120.0, 41.0) - 0.6) * 260.0, sd - 2.0), 0.14 * (0.3 + deep) * sea, uEdge, 2.4, 1.4), DEEP, 0.5);
  }

  // Splatter belongs to the sheet, so it stays when the ground moves.
  vec2 sp = S.xy / 88.0, sc = floor(sp);
  float h0 = rnd(sc + 5.0);
  if (h0 > 0.72 && px.y > uSize.y * 0.16) { // not on the names
    float r0 = 0.9 + 4.6 * pow(rnd(sc + 9.0), 5.0), q = r0 - length((sp - sc - 0.15 - 0.7 * vec2(rnd(sc + 1.0), rnd(sc + 2.0))) * 88.0);
    lay(wash(q, 1.1, 0.6, 1.5, dry), h0 > 0.91 ? OCH : DEEP, 0.3);
  }

  float speck = (fbm(P, 3.6, 90.0) - 0.5) * 1.7;
  vec3 col = PAPER * exp(-max(od + odGrain * speck * 0.5, 0.0));
  float gran = dot(odGrain, vec3(1.0)) / max(dot(od, vec3(1.0)), 1e-3);

  // ---- the line: opaque, on top ----
  float half1 = 4.6 * uLine, slow = fbm(vec3(P.x, 0.0, 7.0), 90.0, 70.0) - 0.5;
  float hair = texture(uNoise, vec3(P.x / 3400.0, y / half1 * 0.62, 0.37)).g;
  float a = ss(-1.0, 1.0, half1 * (0.9 + 0.7 * slow) - abs(y + slow * 3.0)) * ss(0.24, 0.36, hair + 0.12);
  for (int i = 0; i < DOTS; i++) {
    float open = uMark[i].y;
    if (open <= 0.0) continue;
    vec2 v = vec2((dx - uMark[i].x) * uPx, y);
    float rad = 25.0 * uLine * uMark[i].z * (1.0 - pow(1.0 - min(open, 1.0), 3.0)), d = length(v);
    if (d > rad * 2.2) continue;
    vec3 D = vec3(v, float(i) * 60.0);
    float body = wash(rad * (1.0 + (fbm(D, 20.0, 80.0) - 0.5) * 0.9 + (fbm(D, 8.0, 81.0) - 0.5) * 0.3) - d, 0.55, 1.0, 3.0, dry);
    col *= exp(-VER * body * 0.55);
    a = max(max(a, clamp(body * 0.7, 0.0, 0.42)), ss(-1.5, 1.5, rad * 0.27 - d));
  }
  a = min(a, 0.95);
  col = mix(col, PAPER * exp(-VER * 1.08) * (1.0 + 0.05 * speck), a);
  outColor = vec4(col, clamp(mix(gran, 0.06, a), 0.0, 1.0));
}
