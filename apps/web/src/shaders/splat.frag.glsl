in vec2 vP;
in float vR;
flat in vec2 vKind;
uniform float uRadius;
out vec4 outColor;
void main() {
  float px = U / uRadius;
  float sd = vR * (0.94 + 0.28 * (fbm(vec3(vP, vKind.y * 900.0), 7.0, 3.0) - 0.5)) - length(vP);
  float body = wash(sd, 0.85, 0.8, 2.0, max(0.9, px * 0.7));
  outColor = vec4(exp(-body * (vKind.x > 0.5 ? SAP * 0.95 : DEEP * 0.95)), 1.0);
}
