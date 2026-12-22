uniform sampler2D uCoast;   // near distance, far distance, ice
uniform sampler2D uClimate; // dryness, lushness, ice, from climate classes
uniform float uClimateMix;
uniform sampler2D uGround;  // height, lit slope, dryness
uniform vec2 uCenter;       // px, from bottom left
uniform float uRadius;      // px
uniform vec2 uView;         // latitude, longitude at the center (radians)
uniform vec2 uPlace;        // where the line starts: latitude, longitude (radians)
uniform vec3 uDrop;         // where the first paint lands
uniform vec3 uSun;     // toward the sun
uniform float uNight;
uniform float uPencil, uReveal, uWet, uStroke, uMirror, uInk, uCoastWidth;
const int DOTS = 20;
uniform vec3 uDotAt[DOTS];   // blooms on the line
uniform vec2 uDotLook[DOTS]; // how far open, how big
uniform float uWhite, uDepth, uEdge, uGrain, uGap, uSpill, uBrush, uLine, uShade;
#ifdef FLAT
uniform float uUnroll; // 1 is a globe, 0 is a flat map
uniform vec2 uStrip; // half the width and height of the strip, radians
#endif

out vec4 outColor;

vec3 od;      // absorption so far
vec3 odGrain; // the part of it that settles into the paper's valleys
void lay(float dens, vec3 pigment, float gran) {
  vec3 d = max(dens, 0.0) * pigment;
  od += d;
  odGrain += d * gran;
}
vec3 dirOf(vec2 ll) { return vec3(cos(ll.x) * sin(ll.y), sin(ll.x), cos(ll.x) * cos(ll.y)); }
vec2 mapUv(vec3 n) { return vec2(atan(n.x, n.z) / 6.2831853 + 0.5, asin(clamp(n.y, -1.0, 1.0)) / 3.1415927 + 0.5); }
float coastDist(vec3 s) {
  float near = (s.r - 0.5) * 48.0;
  float f = (s.g - 0.5) * 2.0;
  float far = sign(f) * f * f * 400.0;
  return mix(near, far, ss(17.0, 22.0, abs(far)));
}

// Opaque gouache. Distance across the stroke is measured on screen so the line
// keeps its weight as it turns over the edge.
float brushLine(float lat, float lon, float target, float px, float halfW, float dryness, float progress, float seed) {
  float grad = length(vec2(dFdx(lat), dFdy(lat))) + 1e-6;
  float across = (lat - target) / grad * px;
  if (abs(across) > halfW * 4.0) return 0.0;
  float along = mod(lon - uPlace.y + 6.2831853, 6.2831853) / 6.2831853;
  float run = along * cos(target) * 6.2831853 * U;
  float slow = fbm(vec3(run, 0.0, seed), 90.0, seed) - 0.5;
  across += slow * halfW * 0.5;
  float hair = 0.5 + 1.25 * (texture(uNoise, vec3(run / 3400.0, across / halfW * 0.62, seed * 0.53)).g - 0.5);
  float bristle = 0.55 * hair + 0.35 * texture(uNoise, vec3(run / 900.0, across / halfW * 0.23, seed * 0.37)).r
                + 0.10 * texture(uNoise, vec3(run / 210.0, across / halfW * 0.41, seed * 0.71)).g;
  float head = progress * 1.02;
  float behind = (head - along) * 360.0 + (bristle - 0.5) * 7.0;
  float loaded = exp(-max(behind, 0.0) / 14.0) * (1.0 - ss(0.97, 1.0, progress));
  float w = halfW * (0.92 + 0.6 * slow + 0.45 * loaded);
  float sd = min(w - abs(across), behind * 6.0);
  float tooth = ss(dryness - 0.05, dryness + 0.07, bristle + 0.12 + loaded * 0.5);
  return ss(-0.9 * max(px, 0.6), 0.9 * max(px, 0.6), sd) * tooth * step(1e-4, progress) * (0.88 + 0.2 * bristle);
}

void main() {
  float px = U / uRadius; // paint units per screen pixel
  vec2 xy = (gl_FragCoord.xy - uCenter) / uRadius;
#ifdef FLAT
  // A band of the map laid flat, all the way around. Only the report uses it.
  float r = 0.0;
#ifdef UNROLL
  // The globe peels open along the far meridian: the same projection, with less and less curve.
  float uk = max(uUnroll, 1e-3);
  float uy = asin(clamp(uk * xy.y, -1.0, 1.0)) / uk, wide = mix(1.0, cos(uy), uUnroll);
  float ux = asin(clamp(uk * xy.x / max(wide, 1e-3), -1.0, 1.0)) / uk;
  float rim = min(sin(uk * 1.5707963) / uk - abs(xy.y), wide * sin(min(uk * 3.1415927, 1.5707963)) / uk - abs(xy.x));
  float strip = mix(rim, 1.0 - length(xy), ss(0.6, 1.0, uUnroll)) * U;
#else
  float strip = min(uStrip.y - abs(xy.y), uStrip.x - abs(xy.x)) * U;
#endif
#else
  float r = length(xy);
#endif
  od = vec3(0.0); odGrain = vec3(0.0);
  float reach = 1.0 + 0.34 * uSpill;
#ifdef FLAT
  if (strip < -60.0) {
#else
  if (r > reach) {
#endif
    outColor = vec4(PAPER, 0.0); return; }

  // Where on the sphere. Past the edge, paint continues from the nearest point.
  bool inside = r < 0.9995;
  float z = inside ? sqrt(1.0 - r * r) : 0.0;
  vec2 e = inside ? xy : xy / r;
  float cl = cos(uView.x), sl = sin(uView.x), co = cos(uView.y), so = sin(uView.y);
  vec3 q = vec3(e.x, e.y * cl + z * sl, z * cl - e.y * sl);
  vec3 n = vec3(q.x * co + q.z * so, q.y, q.z * co - q.x * so);
#ifdef FLAT
#ifdef UNROLL
  {
    vec3 v = dirOf(vec2(uy, ux));
    float t = uView.x * ss(0.0, 1.0, uUnroll), ct = cos(t), st = sin(t);
    v = vec3(v.x, v.y * ct + v.z * st, v.z * ct - v.y * st);
    n = vec3(v.x * co + v.z * so, v.y, v.z * co - v.x * so);
  }
#else
  n = dirOf(uView + xy.yx);
#endif
#endif
  vec3 P = n * U * max(r, inside ? 0.0 : r) / (inside ? max(r, 1e-6) : 1.0);
  if (inside) P = n * U;
  vec3 S = vec3(xy * U, 0.0); // fixed to the sheet: only the outline uses this

  float wet = uWet;
#ifdef FLAT
  float disc = strip;
#else
  float disc = U * (1.0 - r);
#endif

  // Outline of the wash: calm when dry, running far past the pencil when wet.
  float bleed = (fbm(S, 300.0, 7.0) - 0.42) * (30.0 + 150.0 * wet * uSpill)
              + (fbm(S, 42.0, 8.0) - 0.5) * (8.0 + 20.0 * wet * uSpill)
              + (fbm(S, 11.0, 9.0) - 0.5) * (3.5 + 3.0 * wet);
  float dsd = disc + bleed;
  dsd += 260.0 * ss(18.0, 70.0 + 40.0 * wet, disc); // only the rim may miss the pencil

  // Paint arriving from the drop.
  float away = acos(clamp(dot(n, uDrop), -1.0, 1.0)) * U + max(-disc, 0.0);
  float front = uReveal >= 1.0 ? 1e4 : uReveal * 2000.0 - 230.0 * (1.0 - uReveal);
  float rsd = wetFront(front, away, P, 1.0, 61.0);

  float lod = log2(max(px / U / max(z, 0.12) * uCoastWidth / 6.2831853, 1.0));
  vec2 uv0 = mapUv(n);
  float coast0 = coastDist(textureLod(uCoast, uv0, lod).rgb);
  if (!inside) coast0 = min(coast0, disc);

  if (rsd > -4.0 && dsd > -8.0) {
    float mid = fbm(P, 80.0, 32.0), big = fbm(P, 260.0, 31.0);
    // Registration drift: color never sits exactly on the pencil.
    vec2 wa = fbm2(P, 55.0, 20.0) - 0.5, wb = fbm2(P, 17.0, 22.0) - 0.5;
    float amp = mix(5.0, 11.0, wet);
    vec3 nw = normalize(n + (vec3(wa, wb.x) * 2.0 * amp + vec3(wb.y, wb.x, wa.y) * 2.4) / U);
    vec2 uv = mapUv(nw);
    vec3 cs = textureLod(uCoast, uv, lod).rgb;
    float ls = min(coastDist(cs), disc + 2.0);

#ifdef FLAT
#ifdef UNROLL
    float light = mix(0.72, clamp(-0.45 * xy.x + 0.5 * xy.y + 0.74 * sqrt(max(1.0 - dot(xy, xy), 0.0)), 0.0, 1.0), ss(0.4, 1.0, uUnroll));
#else
    float light = 0.72;
#endif
#else
    float light = inside ? clamp(-0.45 * xy.x + 0.5 * xy.y + 0.74 * z, 0.0, 1.0) : clamp(dot(vec2(-0.45, 0.5), e), 0.0, 0.45);
#endif

    // By the real sun, the lit side is the day side.
    float sunUp = dot(n, uSun);
    light = mix(light, clamp(0.35 + 0.6 * sunUp, 0.0, 1.0), 0.75 * uNight);

    // ---- ocean ----
    float gap = (1.2 + max(fbm(P, 38.0, 30.0) - 0.3, -0.1) * 10.0) * mix(1.0, 0.5, wet) * uGap;
    float white = ss(0.60, 0.75, 0.80 * fbm(P, 210.0, 33.0) + 0.24 * fbm(P, 62.0, 34.0) - 0.015 + 0.22 * light * float(inside) - 0.04 + uWhite) * 0.9 * ss(-10.0, 60.0, disc);
    float open = 1.0 - 0.88 * white;
    float G = mix(0.60, 0.78, wet);
    float osd = min(min(dsd, -ls - gap), rsd);
    float off = max(-ls, 0.0);
    float deep = ss(12.0, 150.0, off + 60.0 * (mid - 0.5));
    float dn = (0.22 + 0.62 * big + 0.75 * pow(1.0 - light, 1.3)) * uDepth;
    float soft = max(1.2, px * 0.8);
    lay(wash(osd, open * G * 1.25 * (0.62 * (1.0 - 0.4 * deep) + 0.35 * big), 0.85 * uEdge, 3.0, soft), CER, 0.22);
    lay(wash(osd, open * G * deep * dn * 0.82, 0.5 * uEdge, 3.0, soft), DEEP, 0.38);
    // Second and third glazes, each with its own dried edge.
    float gl = mix(0.09, 0.17, wet) * (0.5 + deep) * open;
    float inner = osd - 2.0;
    lay(wash(min((fbm(P, 190.0, 40.0) - 0.56) * 420.0, inner), gl, 1.1 * uEdge, 2.2, max(0.9, px)), DEEP, 0.5);
#ifndef LOW
    lay(wash(min((fbm(P, 120.0, 41.0) - 0.63) * 260.0, inner), gl, 1.1 * uEdge, 2.2, max(0.9, px)), CER, 0.5);
    lay(wash(min((fbm(P, 230.0, 42.0) - 0.66) * 500.0, inner), gl, 1.1 * uEdge, 2.2, max(0.9, px)), DEEP, 0.5);
#endif

    // ---- land ----
    float lsd = min(min(ls, dsd), rsd);
    if (lsd > -4.0) {
      vec3 gd = textureLod(uGround, uv, max(lod - 1.0, 0.0)).rgb;
      float m2 = fbm(P, 46.0, 50.0), warmN = fbm(P, 120.0, 51.0);
      float snow = ss(0.35, 0.75, cs.b + (m2 - 0.5) * 0.35);
      float belt = exp(-pow((abs(asin(n.y)) - 0.42) / 0.2, 2.0));
      float dry = clamp(gd.b * 0.95 + 0.22 * belt * gd.r + 0.55 * (gd.r - 0.35) + 0.35 * (mid - 0.5), 0.0, 1.0);
      // Same paint, colored by real climate classes instead.
      vec3 cl3 = uClimateMix > 0.0 ? textureLod(uClimate, uv, max(lod - 2.0, 0.0)).rgb : vec3(0.0);
      float dryC = clamp(cl3.r * 1.02 + 0.3 * (mid - 0.5) + 0.12 * (m2 - 0.5), 0.0, 1.0);
      float bareGround = (1.0 - cl3.g) * (1.0 - ss(0.55, 0.85, cl3.r)); // tundra: thin color, not sand
      dry = mix(dry, dryC, uClimateMix);
      float lush = mix(1.0, 0.45 + 0.85 * cl3.g, uClimateMix);
      snow = mix(snow, max(snow, ss(0.35, 0.75, cl3.b + (m2 - 0.5) * 0.3)), uClimateMix);
      float green = (1.0 - dry) * (1.0 - snow) * lush;
      float warm = ss(0.45, 0.8, warmN) * mix(1.0, 0.35 + 0.9 * cl3.r, uClimateMix);
      float bare = 1.0 - snow;
      const float LG = 0.7;
      float ls1 = max(1.2, px * 0.8);
      lay(wash(lsd, LG * dry * bare * (0.35 + 0.8 * mid), 0.8 * uEdge, 3.0, ls1), OCH, 0.2);
      lay(wash(lsd, LG * bare * warm * 0.5, 0.4 * uEdge, 3.0, ls1), ROSE, 0.2);
      lay(wash(lsd, LG * green * (0.16 + 0.85 * m2) * (1.0 - 0.55 * warm), 0.95 * uEdge, 3.0, ls1), SAP, 0.28);
#ifndef LOW
      lay(wash(lsd, LG * green * 0.3 * big, 0.2, 3.0, ls1), OCH, 0.35);
#endif
      lay(wash(min((green * m2 - 0.42) * 90.0, lsd - 2.0), LG * 0.26, 0.8 * uEdge, 2.2, max(0.9, px)), SAP, 0.35);
      lay(wash(min((gd.r - 0.42 + 0.3 * (m2 - 0.5)) * 160.0, lsd - 2.0), LG * bare * 0.19, 0.9 * uEdge, 2.4, max(1.0, px)), UMB, 0.5);
      // Rainforest gets a second, bluer green. Tundra gets a thin grey-brown.
      lay(wash(lsd - 2.0, uClimateMix * bare * 0.2 * ss(0.72, 1.0, cl3.g) * (0.5 + m2), 0.6 * uEdge, 3.0, ls1), DEEP * 0.45 + SAP * 0.6, 0.35);
      lay(ss(0.0, 4.0, lsd) * uClimateMix * bare * 0.12 * bareGround * (0.5 + mid), UMB, 0.5);
      // Loaded-brush strokes running down the slopes, northeast to southwest.
      vec3 east = normalize(vec3(n.z, 0.0, -n.x) + vec3(1e-5, 0.0, 0.0));
      vec3 dir = normalize(east + cross(n, east) * 1.15);
      float streak = 0.0;
#ifdef LOW
      for (int i = -1; i <= 1; i++) streak += texture(uNoise, TURN * (P + dir * float(i) * 18.0) / mix(104.0, 74.0, warmN) + 0.17).g;
      streak = (streak / 3.0 - 0.5) * 0.85;
#else
      for (int i = -3; i <= 3; i++) streak += texture(uNoise, TURN * (P + dir * float(i) * 11.0) / mix(104.0, 74.0, warmN) + 0.17).g;
      streak = streak / 7.0 - 0.5;
#endif
      float gather = ss(0.25, 0.8, fbm(P, 95.0, 52.0)) + 0.8 * ss(0.3, 0.7, gd.r);
      float hs = clamp((gd.g - 0.5) * 2.4, -0.4, 1.0) + streak * 3.1 * uBrush + 0.24 * (gather - 0.62) - 0.05 * gd.b;
      lay(ss(0.10, 0.36, hs) * ss(0.0, 4.0, lsd) * bare * mix(0.36, 0.28, wet) * (1.0 - 0.6 * mix(gd.b, ss(0.7, 1.0, cl3.r), uClimateMix)) * (0.7 + 0.9 * abs(ss(0.10, 0.24, hs) - ss(0.2, 0.5, hs))), UMB, 0.5);
      lay(snow * 0.13 * ss(0.0, 4.0, lsd) * mid, CER, 0.4);
    }

    // ---- shadow side: one more wash of ink ----
    float sh = (0.60 - light) * U * 0.9 + (mid - 0.5) * 70.0;
    lay(wash(min(sh, rsd), 0.22 * ss(-2.0, 3.0, dsd) * uShade * ss(0.1, 0.6, 1.0 - light), 0.35 * uEdge, 6.0, 14.0), INK, 0.45);
  }

  // ---- night: one broad wash of Payne's grey, with twilight at its edge ----
  if (uNight > 0.0 && inside) {
    float dusk = -dot(n, uSun) * U + (fbm(P, 150.0, 101.0) - 0.5) * 70.0 + (fbm(P, 40.0, 102.0) - 0.5) * 22.0;
    float dark = ss(-30.0, 190.0, dusk) * (0.86 + 0.3 * (fbm(P, 210.0, 103.0) - 0.5));
    lay(uNight * ss(-4.0, 6.0, min(rsd, dsd)) * (0.66 * dark + wash(dusk, 0.10, 0.9 * uEdge, 3.0, 6.0)), INK, 0.4);
  }

  // ---- pencil ----
  {
    float paint = ss(-4.0, 10.0, min(rsd, dsd));
    float tooth = clamp(0.75 + 1.1 * (fbm(vec3(gl_FragCoord.xy, 3.0), 3.0, 5.0) - 0.42), 0.0, 1.4);
    float shake = (fbm(S, 60.0, 71.0) - 0.5) * 3.0;
    float lines = 0.0;
    if (inside) {
      float lat = asin(clamp(n.y, -1.0, 1.0)), lon = atan(n.x, n.z);
      const float STEP = 0.26179939;
      float dLat = lat - round(lat / STEP) * STEP;
      float dLon = (lon - round(lon / STEP) * STEP) * cos(lat);
      // Screen distance: divide by how fast the angle changes per pixel.
      vec3 nLat = vec3(-n.y * sin(lon), cos(lat), -n.y * cos(lon));
      vec3 nLon = vec3(cos(lon), 0.0, -sin(lon));
      vec3 view = vec3(cl * so, sl, cl * co);
      float fLat = sqrt(max(1.0 - pow(dot(nLat, view), 2.0), 0.0)) , fLon = sqrt(max(1.0 - pow(dot(nLon, view), 2.0), 0.0));
      float k = z / max(1e-3, 1.0);
      float sLat = abs(dLat) * uRadius * max(k / max(fLon, 0.05), 0.02), sLon = abs(dLon) * uRadius * max(k / max(fLat, 0.05), 0.02);
#ifdef FLAT
      sLat = abs(dLat) * uRadius; sLon = abs(lon - round(lon / STEP) * STEP) * uRadius;
#endif
      float wd = max(0.6, 0.85 / px);
      float grat = max(1.0 - ss(wd * 0.5, wd * 1.5, sLat), (1.0 - ss(wd * 0.5, wd * 1.5, sLon)) * step(abs(lat), 1.49));
      float drawn = ss(0.0, 0.12, uPencil * 1.25 - 0.12 - 0.5 * (0.5 + 0.5 * n.y) - 0.5 * fract(lon / 6.2831853 + 0.5));
      float broken = 0.55 + 0.75 * ss(0.32, 0.5, fbm(P, 9.0, 72.0));
      lines += grat * 0.34 * broken * drawn;
      float cpx = abs(coast0) / max(px, 1e-4) * mix(1.0, z, 0.6);
      lines += (1.0 - ss(0.4 * wd, 1.5 * wd, cpx)) * mix(0.46, 0.26, paint) * ss(0.0, 0.1, uPencil * 1.3 - 0.2 - (0.5 + 0.5 * xy.x)) * ss(0.03, 0.2, z);
    }
#ifdef FLAT
    lines *= step(0.0, disc);
#else
    // Three passes of the hand around the rim, none quite closing.
    float ang = atan(xy.y, xy.x) / 6.2831853 + 0.5;
    float w2 = max(0.8, 1.0 / px);
    for (int i = 0; i < 3; i++) {
      float fi = float(i);
      vec2 o = vec2(fi == 1.0 ? 3.0 : fi == 2.0 ? -3.0 : 0.0, fi == 1.0 ? 2.5 : fi == 2.0 ? -2.0 : 0.0);
      float rr = length(xy * U - o) - (U + (fi == 1.0 ? 3.0 : fi == 2.0 ? -2.0 : 0.0)) + shake * (0.4 + 0.4 * fi);
      float a = fract(ang + fi * 0.31);
      float sweep = ss(0.0, 0.03, a) * ss(0.0, 0.05, uPencil * 1.1 - a - fi * 0.04) * (1.0 - ss(0.9 - fi * 0.08, 0.98 - fi * 0.08, a) * step(0.5, fi));
      lines += (1.0 - ss(0.4 * w2, 1.5 * w2, abs(rr) / px)) * sweep * (0.62 - 0.14 * fi);
    }
#endif
    lay(lines * tooth * mix(1.25, 0.95, paint), INK, 0.0);
  }

  // Granulation that belongs to the pigment turns with the globe. The paper's
  // own share is added in the final pass.
  float speck = (fbm(P, 3.6, 90.0) - 0.5) * 1.7 + (texture(uNoise, TURN * P / 15.0).r - 0.5) * 1.1;
  vec3 od1 = max(od + odGrain * speck * uGrain, 0.0);
  vec3 col = PAPER * exp(-od1);
  float gran = dot(odGrain, vec3(1.0)) / max(dot(od, vec3(1.0)), 1e-3);

  // ---- your latitude: opaque, on top ----
  if (inside) {
    vec3 red = PAPER * exp(-VER * 1.08);
    float lat = asin(clamp(n.y, -1.0, 1.0)), lon = atan(n.x, n.z);
#ifdef FLAT
    float dl = ss(-4.0, 4.0, disc);
#else
    float dl = 1.0 - ss(0.0, 0.006, r - 0.9935);
#endif
    float m = brushLine(lat, lon, -uPlace.x, px, 2.6 * uLine, 0.50, uMirror, 71.0) * 0.72;
    float a = brushLine(lat, lon, uPlace.x, px, 6.2 * uLine, 0.51, uStroke, 70.0);
    a = max(a, m) * dl * uInk;

    // A drop lands on each place along the line.
    for (int i = 0; i < DOTS; i++) {
      float open = uDotLook[i].x;
      if (open <= 0.0) continue;
      float d = length(n - uDotAt[i]) * U;
      float full = 27.0 * uLine * uDotLook[i].y;
#ifdef FLAT
      if (disc < 0.0) continue;
#endif
      if (d > full * 2.2) continue;
      float rad = full * (1.0 - pow(1.0 - min(open, 1.0), 3.0));
      float nb = fbm(P, 20.0, 80.0) - 0.5, nf = fbm(P, 8.0, 81.0) - 0.5;
      float sd = rad * (1.0 + nb * 0.9 + nf * 0.3) - d;
      float drying = ss(0.35, 1.0, open);
      float body = wash(sd, 0.50 + 0.35 * nb, mix(0.3, 1.0, drying), 3.0, max(1.2, px * 0.8)) * uInk;
      col *= exp(-VER * body * 0.55);
      a = max(a, clamp(body * 0.7, 0.0, 0.42));
      a = max(a, ss(-1.5, 1.5, rad * 0.27 * (1.0 + nf) - d) * uInk);
    }
    a = min(a, 0.95);
    col = mix(col, red * (1.0 + 0.05 * speck), a);
    gran = mix(gran, 0.06, a);
  }
  outColor = vec4(col, clamp(gran, 0.0, 1.0));
}
