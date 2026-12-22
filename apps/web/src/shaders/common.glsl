precision highp float;
precision highp sampler3D;

// All paint distances use one unit: 1/750 of the globe's radius. That is the
// pixel size design/recipe/paint.py works in, so its numbers carry over.
const float U = 750.0;

const vec3 PAPER = vec3(0.9569, 0.9529, 0.9333);
// Pigments as absorption: -log(color / paper).
const vec3 INK  = vec3(1.861, 1.562, 1.130);
const vec3 DEEP = vec3(2.063, 1.140, 0.676);
const vec3 CER  = vec3(0.653, 0.312, 0.194);
const vec3 SAP  = vec3(0.788, 0.595, 1.196);
const vec3 OCH  = vec3(0.194, 0.418, 0.972);
const vec3 UMB  = vec3(0.693, 0.993, 1.196);
const vec3 ROSE = vec3(0.117, 0.418, 0.530);
const vec3 VER  = vec3(0.117, 1.230, 1.711);

uniform sampler3D uNoise;

float ss(float a, float b, float x) { return smoothstep(a, b, x); }

// Layered noise in 3D, cell size s, mean 0.5, deviation 0.25. The volume is
// sampled twice so its own resolution never shows up close.
const mat3 TURN = mat3(0.36, 0.48, -0.80, -0.80, 0.60, 0.0, 0.48, 0.64, 0.60);
vec2 fbm2(vec3 p, float s, float seed) {
  vec3 q = TURN * p / (s * 8.0) + vec3(seed * 0.377, seed * 0.193, seed * 0.619);
  vec2 a = texture(uNoise, q).rg - 0.5;
  if (s < 30.0) return clamp(0.5 + a, 0.0, 1.0); // already finer than the volume
  vec2 b = texture(uNoise, q.zxy * 5.3 + 0.31).gr - 0.5;
  return clamp(0.5 + a * 0.99 + b * 0.13, 0.0, 1.0);
}
float fbm(vec3 p, float s, float seed) { return fbm2(p, s, seed).x; }

// A wash: filled where sd > 0, with the dark rim that forms as it dries.
float wash(float sd, float dens, float edge, float ew, float soft) {
  float a = ss(-soft, soft, sd);
  float rim = edge * exp(-abs(sd - ew * 0.6) / ew) + 0.3 * edge * exp(-max(sd, 0.0) / (ew * 7.0));
  return a * dens * (0.82 + rim);
}

// The one reveal used everywhere: a ragged wet front that has travelled
// "front" units from where the drop landed. Positive where paint has arrived.
float wetFront(float front, float dist, vec3 p, float scale, float seed) {
  float big = fbm(p, 150.0 * scale, seed) - 0.5;
  float small = fbm(p, 34.0 * scale, seed + 3.0) - 0.5;
  return front - dist + (big * 420.0 + small * 90.0) * scale;
}
