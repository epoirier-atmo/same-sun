// The ground around one place, from above. Paint belongs to the land and moves with it.
// The torn edge, the splatter and the line itself belong to the sheet.
uniform sampler2D uGround; // share of the relief, light, ice, sand
uniform sampler2D uShapes; // CSS px to the edge of water, woods, wetland, towns, from -16 to 48
uniform sampler2D uRoads;  // CSS px to main and to lesser roads, 0 to 10
uniform sampler2D uLines;  // height, counted in contour lines
uniform sampler2D uClimate;
uniform vec2 uSize;        // px
uniform vec4 uArea;        // the sheet: left, bottom, width, height, px
uniform vec4 uTorn;        // which sides of it are torn: left, bottom, right, top
uniform vec4 uMap;         // texture coordinates at px 0, and per px. y runs down.
uniform vec4 uWorld;       // paint units from the place at px 0, and per px
uniform vec4 uGlobe;       // lon / 360 at px 0 and per px, then map y at px 0 and per px
uniform vec2 uTexels;      // size of the textures
uniform float uCss;        // paint units per CSS px of the textures
uniform float uPx;         // paint units per px, on the sheet
uniform float uReliefM, uClimateReady, uEdge, uLine, uLineY, uReveal, uMirrored;
uniform vec2 uHome, uFrom; // px
out vec4 outColor;
vec3 od, odGrain;
void lay(float dens, vec3 pigment, float gran) { vec3 d = max(dens, 0.0) * pigment; od += d; odGrain += d * gran; }
float rnd(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

void main() {
  vec2 px = gl_FragCoord.xy, q = px - uArea.xy;
  vec3 S = vec3(q * uPx, 3.0);
  if (uReveal < 1.0) {
    float reach = length(uSize) * uPx + 620.0, far = length(px - uFrom) * uPx;
    if (uReveal * reach - 300.0 - far + (fbm(S, 150.0, 61.0) - 0.5) * 420.0 + (fbm(S, 34.0, 64.0) - 0.5) * 90.0 < 0.0) discard;
  }
  vec3 P = vec3(uWorld.xy + px * uWorld.zw, 12.0);
  od = vec3(0.0); odGrain = vec3(0.0);
  float dry = max(1.2, uPx * 0.8);
  float mid = fbm(P, 80.0, 32.0), big = fbm(P, 260.0, 31.0), fine = fbm(P, 24.0, 33.0);
  // The painting stops where the brush did.
  vec4 side = mix(vec4(1e4), vec4(q, uArea.zw - q) * uPx, uTorn);
  float edge = fbm(S, 24.0, 35.0) - 0.5, m = min(min(side.x, side.z), min(side.y, side.w));
  float sheet = m - 66.0 + (fbm(S, 170.0, 7.0) - 0.5) * 95.0 + edge * 26.0;
  vec2 drift = ((fbm2(P, 40.0, 20.0) - 0.5) * 7.0 + (fbm2(P, 15.0, 22.0) - 0.5) * 3.0) / uCss;
  vec2 uv = uMap.xy + px * uMap.zw + drift / uTexels;
  // Where the map has not arrived yet there is only paper.
  vec2 rest = min(uv, 1.0 - uv) * uTexels * uCss;
  sheet = min(sheet, min(rest.x, rest.y) - 12.0 + (mid - 0.5) * 40.0);
  if (sheet > -6.0) {
    vec4 g = texture(uGround, uv), s = (texture(uShapes, uv) * 64.0 - 16.0) * uCss;
    vec2 rd = texture(uRoads, uv).xy * 10.0 * uCss;
    float lat = atan(sinh(3.14159265 * (1.0 - 2.0 * (uGlobe.z + px.y * uGlobe.w))));
    vec3 climate = uClimateReady > 0.0 ? textureLod(uClimate, vec2(uGlobe.x + px.x * uGlobe.y, lat / 3.14159265 + 0.5), 1.0).rgb : vec3(0.35, 0.5, 0.0);
    float arid = clamp(climate.r + 0.6 * g.a, 0.0, 1.0), shore = -s.x, land = min(shore - 1.6 * (0.5 + mid), sheet); // a sliver of bare paper along the water
    float lit = g.g, tall = ss(0.45, 0.95, g.r + (mid - 0.5) * 0.25) * ss(150.0, 900.0, uReliefM);
    float snow = ss(0.35, 0.65, g.b + (fine - 0.5) * 0.4), bare = 1.0 - 0.92 * snow, wood = ss(-4.0, 6.0, s.y + (fine - 0.5) * 14.0);
    float green = clamp((1.0 - arid) * (1.0 - 0.6 * tall) + 0.35 * wood, 0.0, 1.0), glaze = 0.55 + 0.9 * mid;
    lay(wash(land, bare * (0.12 + 0.42 * arid) * glaze, 0.55 * uEdge, 3.0, dry), OCH, 0.25);
    lay(wash(land, bare * 0.40 * green * (0.4 + big), 0.6 * uEdge, 3.0, dry), SAP, 0.35);
    lay(wash(land, bare * 0.30 * tall * glaze, 0.5 * uEdge, 3.0, dry), UMB, 0.5);
    lay(wash(min(s.y + (fine - 0.5) * 16.0, land - 2.0), bare * 0.42 * (0.4 + mid), 0.8 * uEdge, 2.6, 1.8), SAP * 0.85 + INK * 0.12, 0.45);
    lay(wash(min(s.z + (fine - 0.5) * 12.0, land - 2.0), 0.34 * (0.5 + mid), 0.9 * uEdge, 2.8, 1.8), CER * 0.75 + SAP * 0.35, 0.45);
    // Towns are light patches with a breath of warm grey.
    float town = ss(-3.0, 7.0, s.w + (fine - 0.5) * 12.0) * ss(0.0, 5.0, land);
    od *= 1.0 - 0.62 * town; odGrain *= 1.0 - 0.62 * town;
    lay(town * 0.13 * (0.5 + fine), UMB, 0.5);
    // One soft glaze models the hills, then the far slopes get two washes with their own dry edges.
    float dabs = (fine - 0.5) * 0.10 + (mid - 0.5) * 0.10, pale = 1.0 - 0.35 * snow;
    lay(ss(0.0, 4.0, land) * 0.34 * ss(0.78, 0.30, lit), mix(UMB, INK, 0.45), 0.5);
    lay(wash(min((0.45 - lit + dabs) * 95.0, land - 1.0), 0.22 * pale, 0.55 * uEdge, 2.2, 2.4), mix(UMB, INK, 0.35 + 0.4 * snow), 0.5);
    lay(wash(min((0.32 - lit + dabs) * 95.0, land - 1.0), 0.36 * pale, 0.5 * uEdge, 2.2, 2.0), mix(UMB, INK, 0.6), 0.5);
    float water = min(s.x, sheet), open = 1.0 - 0.5 * ss(0.58, 0.76, fbm(P, 110.0, 23.0));
    lay(wash(water, 0.72 * open * (0.6 + 0.6 * big), 0.75 * uEdge, 2.6, 1.3), CER, 0.4);
    lay(wash(water, (0.30 + 0.35 * ss(4.0, 56.0, s.x)) * open * (0.5 + mid), 0.6 * uEdge, 2.6, 1.3), DEEP, 0.45);
    // Pencil: contour lines, then roads.
    float inside = ss(4.0, 16.0, sheet), dryLand = ss(0.0, 3.0, shore), lead = 0.45 + 0.75 * fine;
    float c = texture(uLines, uv).r, wide = max(fwidth(c), 1e-5), line = abs(fract(c - 0.5) - 0.5) / wide;
    lay((1.0 - ss(0.35, 1.25, line)) * 0.26 * lead * inside * dryLand * (1.0 - ss(0.25, 0.7, wide)), INK, 0.3);
    lay((1.0 - ss(0.5, 1.7, rd.x)) * 0.46 * lead * inside, INK, 0.35);
    lay((1.0 - ss(0.2, 1.2, rd.y)) * 0.20 * lead * inside, INK, 0.35);
  }
  // Splatter past the torn edge.
  vec2 sp = S.xy / 88.0, sc = floor(sp);
  if (rnd(sc + 5.0) > 0.7 && sheet > -110.0) lay(wash(0.9 + 4.4 * pow(rnd(sc + 9.0), 5.0) - length((sp - sc - 0.15 - 0.7 * vec2(rnd(sc + 1.0), rnd(sc + 2.0))) * 88.0), 1.0, 0.6, 1.5, dry), rnd(sc + 5.0) > 0.88 ? SAP : DEEP, 0.3);
  float speck = (fbm(P, 3.6, 90.0) - 0.5) * 1.7;
  vec3 col = PAPER * exp(-max(od + odGrain * speck * 0.5, 0.0));
  float gran = dot(odGrain, vec3(1.0)) / max(dot(od, vec3(1.0)), 1e-3);

  // The latitude itself, straight across, as gouache. The mirror line is ink.
  vec3 paintOf = uMirrored > 0.5 ? INK * 0.8 : VER * 1.08;
  float y = (px.y - uLineY) * uPx, slow = fbm(vec3(P.x, 0.0, 7.0), 90.0, 70.0) - 0.5, half1 = 3.0 * uLine;
  float hair = texture(uNoise, vec3(P.x / 3400.0, y / half1 * 0.62, 0.37)).g;
  float a = ss(-1.0, 1.0, half1 * (0.9 + 0.7 * slow) - abs(y + slow * 3.0)) * ss(0.24, 0.36, hair + 0.12) * ss(-46.0, -22.0, m - 40.0 + edge * 50.0) * ss(20.0, 60.0, min(side.y, side.w));
  // And the place, as a bloom.
  vec2 v = (px - uHome) * uPx; float d = length(v), rad = 19.0; vec3 D = vec3(v, 60.0);
  if (d < rad * 2.4) {
    float body = wash(rad * (1.0 + (fbm(D, 20.0, 80.0) - 0.5) * 0.9 + (fbm(D, 8.0, 81.0) - 0.5) * 0.3) - d, 0.55, 1.0, 3.0, dry) * ss(rad * 2.2, rad * 1.8, d) * ss(-10.0, 4.0, sheet);
    col *= exp(-paintOf * body * 0.5);
    a = max(max(a, clamp(body * 0.7, 0.0, 0.42)), ss(-1.5, 1.5, rad * 0.27 - d) * ss(-10.0, 4.0, sheet));
  }
  a = min(a, 0.95);
  col = mix(col, PAPER * exp(-paintOf) * (1.0 + 0.05 * speck), a);
  outColor = vec4(col, clamp(mix(gran, 0.06, a), 0.0, 1.0));
}
