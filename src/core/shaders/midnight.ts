/**
 * Midnight: dark experimental optical photography.
 *
 * Curved ribbons of light around a deep void. Each ribbon is a rounded (superelliptic) contour with a
 * soft inner glow, a crisp outer rim and a long haze tail, brightest along one arc and fading along
 * its length. Built on the shared analogue primitives (anWarp, anExposureField, anRamp5, film curve).
 */
export const MIDNIGHT_GLSL = `
// Scalar light energy of one ribbon at point p (centre-relative, rotated). 'shift' displaces the
// contour a hair so the three colour records separate slightly at the rim.
// Superelliptic contour deformed so no two sides match: a lopsided low-frequency radial swell, a slight
// shear and an uneven scale, which keeps the ribbon from reading as a rounded rectangle.
float midnightContour(vec2 p, float radius, float squareness, float organic, float seed) {
  float n = mix(2.0, 4.6, squareness);
  float theta = atan(p.y, p.x);
  vec2 cs = vec2(cos(theta), sin(theta));
  // long-wavelength only: one broad swell and one gentler harmonic, never fractal wobble
  float swell = (anNoise(cs * 0.85 + seed * 1.7 + 2.0, 241.0) - 0.5) * 1.5 + (anNoise(cs * 1.5 + seed * 0.9 + 7.0, 243.0) - 0.5) * 0.5;
  float lopsided = sin(theta + seed * 2.3) * 0.5 + sin(theta * 2.0 + seed) * 0.25;
  vec2 sp = p + vec2(p.y * 0.2, -p.x * 0.07) * organic * (0.5 + 0.5 * sin(seed * 5.0));
  vec2 a = abs(sp) / (radius * (1.0 + organic * (0.34 * swell + 0.12 * lopsided)));
  return pow(pow(a.x, n) + pow(a.y, n), 1.0 / n);
}

float midnightEnergy(vec2 p, float radius, float squareness, float organic, float seed, float peak, float thickness, float shift, float variation, out float accentLine) {
  float contour = midnightContour(p, radius, squareness, organic, seed);
  float d = (contour - 1.0) * radius + shift;

  float theta = atan(p.y, p.x);
  float arc = 0.5 + 0.5 * cos(theta - peak);
  float envelope = mix(1.0, pow(arc, 1.5), clamp(u_falloff, 0.0, 1.0));
  envelope *= 0.75 + 0.5 * variation;

  float inner = thickness * 1.15;
  float rim = thickness * 0.22;
  float lit = pow(smoothstep(-inner, 0.0, d), 1.5);
  float outer = 0.34 * exp(-max(d, 0.0) / (thickness * 3.6)) + 0.66 * (1.0 - smoothstep(0.0, rim, d));
  float e = lit * outer * envelope;

  // fine accent arc just beyond the rim, crisp and fading faster than the band itself
  float lineD = d - thickness * 1.35;
  accentLine = exp(-pow(lineD / (0.0035 + thickness * 0.03), 2.0)) * pow(arc, 2.4) * envelope;
  return e;
}

vec3 midnightRamp(float e) {
  vec3 base = anLin(uPalette[0]);
  return anRamp5(e, base, anLin(uPalette[1]), anLin(uPalette[2]), anLin(uPalette[3]), anLin(uHighlight), vec4(0.14, 0.42, 0.95, 2.0));
}

vec3 midnightScene(vec2 q, vec2 uv, float aspect) {
  vec3 hdr = anLin(uPalette[0]) * 1.0;
  vec3 haze = anLin(uPalette[2]);
  vec3 accent = anLin(uAccent);

  // Coherent optical distortion: the whole field leans and bends, it does not boil.
  vec2 warp = anWarp(q, 0.8, 201.0) * u_distortion;
  vec2 p0 = q + warp * vec2(0.09, 0.14);

  float spread = max(u_spread, 0.02);
  float chroma = u_chromatic * 0.1;
  float count = floor(u_shapeCount + 0.5);

  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    if (fi > count - 0.5) break;
    float r1 = anHash(vec2(fi, 1.0), 211.0);
    float r2 = anHash(vec2(fi, 2.0), 213.0);
    float r3 = anHash(vec2(fi, 3.0), 215.0);
    vec2 centre = vec2((u_lightX - 0.5) * aspect, 0.5 - u_lightY);
    float radius = u_bodySize;
    float peak = radians(u_lightDirection);
    float rot = radians(u_rotation);
    float strength = 1.0;
    float thick = spread;
    if (i == 1) {
      centre += vec2((r1 - 0.5) * 0.5, (r2 - 0.5) * 0.4) + vec2(0.1, -0.05);
      radius *= mix(0.62, 1.5, r3);
      peak += radians(mix(70.0, 160.0, r1));
      rot += radians(mix(-25.0, 25.0, r2));
      strength = 0.62;
      thick *= 0.62;
    } else if (i == 2) {
      centre += vec2((r2 - 0.5) * 0.9, (r1 - 0.5) * 0.7);
      radius *= mix(1.3, 2.1, r3);
      peak += radians(mix(-150.0, -60.0, r2));
      rot += radians(mix(10.0, 50.0, r1));
      strength = 0.4;
      thick *= 0.45;
    }
    vec2 p = rotate2(p0 - centre, rot);
    float variation = anFbm(vec2(atan(p.y, p.x) * 1.4 + fi * 5.0, fi * 2.0), vec2(1.0), 221.0 + fi);

    float line;
    float eR = midnightEnergy(p, radius, u_eccentricity, u_softness, fi, peak, thick, chroma, variation, line);
    float eG = midnightEnergy(p, radius, u_eccentricity, u_softness, fi, peak, thick, 0.0, variation, line);
    float lineG = line;
    float eB = midnightEnergy(p, radius, u_eccentricity, u_softness, fi, peak, thick, -chroma, variation, line);

    vec3 colR = midnightRamp(eR * u_glow * 1.5 * strength);
    vec3 colG = midnightRamp(eG * u_glow * 1.5 * strength);
    vec3 colB = midnightRamp(eB * u_glow * 1.5 * strength);
    hdr += vec3(colR.r, colG.g, colB.b) - anLin(uPalette[0]);
    hdr += accent * lineG * u_streak * 2.2 * strength;
  }

  // Crossing accent arc: a thin, partially overlapping contour from a different centre and rotation.
  if (u_overlap > 0.01) {
    vec2 c2 = vec2((u_lightX - 0.5) * aspect, 0.5 - u_lightY) + vec2(0.34, -0.2) * u_bodySize;
    vec2 pc = rotate2(p0 - c2, radians(u_rotation + 24.0));
    float crossLine;
    midnightEnergy(pc, u_bodySize * 1.45, u_eccentricity, u_softness, 7.0, radians(u_lightDirection) + 2.2, spread * 0.7, 0.0, 1.0, crossLine);
    hdr += accent * crossLine * u_overlap * u_streak * 2.2;
  }

  // Irregular exposure haze beyond the ribbons: broad, mostly horizontal, never symmetrical.
  // void mask from the primary ribbon: haze lives outside it, the interior stays deep black
  vec2 vp = rotate2(p0 - vec2((u_lightX - 0.5) * aspect, 0.5 - u_lightY), radians(u_rotation));
  float vd = (midnightContour(vp, u_bodySize, u_eccentricity, u_softness, 0.0) - 1.0) * u_bodySize;
  float voidMask = mix(0.12, 1.0, smoothstep(-spread * 0.8, spread * 2.4, vd));
  float field = anExposureField(q, vec2(0.55, 1.5), 231.0);
  float sweep = smoothstep(0.35, 0.8, anFbm(vec2(q.x * 0.9, q.y * 3.2) + 5.0, vec2(0.6, 1.0), 233.0));
  float outside = 0.35 + 0.65 * field;
  hdr += haze * (field * 0.16 + sweep * 0.32 * outside) * u_diffusion * voidMask;
  hdr += anLin(uPalette[1]) * (0.35 + 0.8 * field) * 0.28 * u_diffusion * voidMask;
  // Secondary atmospheric haze: a second, cooler layer drifting on a different axis.
  float haze2 = smoothstep(0.38, 0.9, anFbm(rotate2(q, 0.7) * vec2(0.7, 2.0) + 9.0, vec2(1.0), 237.0));
  hdr += mix(anLin(uPalette[1]), anLin(uAccent), 0.35) * haze2 * 0.2 * u_diffusion * voidMask;
  return max(hdr * 1.25, vec3(0.0));
}
`;
