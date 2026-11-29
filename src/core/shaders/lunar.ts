/**
 * Lunar: celestial print artwork.
 *
 * Two inks on warm paper: dense charcoal and an optional spot colour printed slightly off-register.
 * Tone is built as ink density first (sphere shading, terminator gradients, corona falloff, surface
 * mottling), then printed as clumped stochastic stipple, so transitions are textured rather than
 * smooth. Paper is a restrained mix of broad tone drift and fine multi-directional fibre.
 */
export const LUNAR_GLSL = `
uniform float u_bleed;
uniform float u_spotInk;
uniform float u_coronaReach;
uniform float u_coronaFalloff;
uniform float u_lighting;

// Print a density field (0..1) as physical ink dots: each grid cell holds one dot with a jittered
// centre and its own size, antialiased, so no cell edges ever show. Presence follows the density with
// low-frequency clustering, and dots swell slightly (bleed) where ink is heavy.
float lunarDots(float density, vec2 pixel, float cell, float stream, float bleedPx, float clusterAmount) {
  if (density < 0.015) return 0.0;
  vec2 base = floor(pixel / cell);
  float cluster = (anFbm(pixel / (cell * 7.0) + stream, vec2(1.0), stream) - 0.5) * 2.0;
  float dens = clamp(density * (1.0 + cluster * clusterAmount * 0.55), 0.0, 1.0);
  float presence = smoothstep(0.02, 0.92, dens * 1.12);
  float aa = 0.85;
  float uncovered = 1.0;
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 id = base + vec2(float(i), float(j));
      vec2 jitter = vec2(anHash(id, stream), anHash(id, stream + 1.0));
      float pick = anHash(id, stream + 2.0);
      float size = anHash(id, stream + 3.0);
      vec2 centre = (id + 0.12 + 0.76 * jitter) * cell;
      float radius = cell * mix(0.3, 0.64, sqrt(dens)) * (0.6 + 0.8 * size) + bleedPx * (0.4 + dens);
      float on = step(pick, presence);
      float d = length(pixel - centre);
      uncovered *= 1.0 - on * (1.0 - smoothstep(radius - aa, radius + aa, d));
    }
  }
  return 1.0 - uncovered;
}

// Controlled nonlinear corona: dense at the limb, fading with a power curve to exactly zero at
// 'reach', so the rest of the sheet stays clean paper.
float lunarCorona(float dist, float reach, float falloff) {
  return pow(1.0 - smoothstep(0.0, max(reach, 1e-4), dist), falloff);
}

// Disc signed distance with a hand-printed, slightly irregular edge.
float lunarDisc(vec2 p, vec2 centre, float radius, float roughness, float stream) {
  float edge = (anFbm((p - centre) * 14.0 + stream, vec2(1.0), stream) - 0.5) * 0.012
             + (anFbm((p - centre) * 55.0, vec2(1.0), stream + 3.0) - 0.5) * 0.004;
  return length(p - centre) - radius + edge * roughness;
}

// Ink density of one lit moon: stippled tone from shaded side to lit side, with soft maria.
float lunarMoonDensity(vec2 p, vec2 centre, float radius, vec2 light, float terminator, float surface, float stream, float lighting) {
  vec2 local = (p - centre) / radius;
  float r = length(local);
  float nz = sqrt(max(1.0 - r * r, 0.0));
  vec3 n = vec3(local, nz);
  float lam = dot(n, normalize(vec3(light * 0.95, 0.42)));
  // unlit: an even tone, so the disc reads as a flat printed shape with only its surface texture
  float tone = mix(0.95, 1.0 - smoothstep(-0.25 - terminator * 0.3, 0.75, lam), lighting);
  float mare = smoothstep(0.38, 0.7, anFbm(local * 2.1 + stream, vec2(1.0), stream)) * 0.22;
  float mottle = (anFbm(local * 7.5 + stream * 2.0, vec2(1.0), stream + 2.0) - 0.5) * 0.3;
  float limb = smoothstep(0.78, 1.0, r) * 0.12 * lighting;
  return clamp(tone * 0.9 + (mare + mottle) * surface * (0.35 + 0.65 * (1.0 - tone * 0.5)) + limb, 0.0, 1.0);
}

vec4 lunarMain(vec2 uv, vec2 q, float aspect) {
  float mode = u_compositionMode;
  float pxScale = max(uFullResolution.y / 1500.0, 0.5);
  vec2 pixel = uv * uFullResolution;
  float cell = max(u_dotSize * 9.0, 1.6) * pxScale;
  float bleedPx = u_bleed * 0.55 * pxScale;
  float aa = 1.2 / uFullResolution.y;

  vec2 centre = vec2((u_bodyX - 0.5) * aspect, 0.5 - u_bodyY);
  float radius = u_bodySize * 0.5;
  float phi = radians(u_rotation);
  vec2 light = vec2(cos(phi), sin(phi));
  float rough = u_roughness;
  // lighting off flattens the moon: no sphere shading, phase, rim light or corona
  float lighting = step(0.5, u_lighting);

  float ink = 0.0;
  float spot = 0.0;
  float solid = 0.0;   // regions that print as solid charcoal, bypassing the dot screen

  float dd = lunarDisc(q, centre, radius, rough, 301.0);
  float inside = 1.0 - smoothstep(-aa, aa, dd);
  vec2 toward = normalize(q - centre + 1e-4);
  float angle = atan(q.y - centre.y, q.x - centre.x);
  float streamers = anFbm(vec2(cos(angle), sin(angle)) * 1.7 + 3.0, vec2(1.0), 341.0);
  float dist = max(length(q - centre) - radius, 0.0);
  float reach = radius * u_coronaReach * (0.7 + 0.6 * streamers);
  float corona = lunarCorona(dist, reach, u_coronaFalloff) * (0.6 + 0.6 * smoothstep(0.2, 0.9, streamers)) * lighting;
  float spotCorona = lunarCorona(dist, reach * 0.45, u_coronaFalloff + 0.8) * lighting;

  if (mode < 0.5) {
    float d = lunarMoonDensity(q, centre, radius, light, u_overlap, u_rings, 311.0, lighting);
    ink = d * inside * u_inkCoverage;
    solid = inside * smoothstep(0.96, 0.995, d);
    float shadedSide = 0.35 + 0.65 * smoothstep(-0.4, 0.8, dot(toward, -light));
    ink = max(ink, corona * u_halftone * 0.6 * shadedSide * (1.0 - inside));
    spot = spotCorona * 0.45 * (1.0 - inside) * smoothstep(-0.2, 0.9, dot(toward, light));
  } else if (mode < 1.5) {
    float shift = mix(0.16, 0.62, u_overlap);
    vec2 cover = centre + light * radius * shift * 1.4;
    float coverD = length(q - cover) - radius * mix(0.98, 1.06, u_overlap);
    float coverN = (anFbm(q * 18.0, vec2(1.0), 321.0) - 0.5) * 0.01 * rough;
    float lit = inside * (1.0 - smoothstep(-radius * 0.06, radius * 0.06, -(coverD + coverN))) * lighting;
    float shaded = inside * (1.0 - lit);
    float mottle = (anFbm((q - centre) * 8.0, vec2(1.0), 323.0) - 0.5) * 0.3 * u_rings;
    float terminatorBand = smoothstep(radius * 0.38, -radius * 0.02, coverD);
    float body = (shaded * mix(0.94, 0.55 + 0.4 * terminatorBand, lighting) + lit * (0.04 + mottle * 0.6)) * u_inkCoverage;
    ink = body;
    solid = shaded * mix(1.0, smoothstep(0.0, radius * 0.5, -coverD), lighting);
    float shadedSide = 0.3 + 0.7 * smoothstep(-0.5, 0.9, dot(toward, -light));
    ink = max(ink, corona * u_halftone * 0.55 * shadedSide * (1.0 - inside));
    spot = spotCorona * 0.4 * (1.0 - inside) * smoothstep(-0.5, 0.9, dot(toward, -light));
  } else if (mode < 2.5) {
    vec2 lit2 = centre + light * radius * 0.07 * lighting;
    float rim = lunarDisc(q, lit2, radius * 1.002, rough * 0.6, 331.0);
    float body = lunarDisc(q, centre, radius * 0.985, rough, 333.0);
    float bodyMask = 1.0 - smoothstep(-aa, aa, body);
    float rimMask = 1.0 - smoothstep(-aa, aa, rim);
    float outer = corona * u_halftone * (1.0 - rimMask);
    ink = max(bodyMask * u_inkCoverage, outer);
    ink *= 1.0 - (rimMask * (1.0 - bodyMask));
    solid = bodyMask * u_inkCoverage;
    spot = spotCorona * 0.5 * (1.0 - rimMask) * (1.0 - bodyMask);
  } else {
    float shift = mix(0.2, 0.6, u_overlap);
    vec2 cover = centre + light * radius * shift * 1.4;
    float coverD = length(q - cover) - radius * 1.02;
    float lit = inside * (1.0 - smoothstep(-radius * 0.06, radius * 0.06, -coverD)) * lighting;
    float shaded = inside * (1.0 - lit);
    float mottle = (anFbm((q - centre) * 8.0, vec2(1.0), 353.0) - 0.5) * 0.3 * u_rings;
    ink = (shaded * mix(0.94, 0.82, lighting) + lit * (0.05 + mottle * 0.5)) * u_inkCoverage;
    solid = shaded * mix(1.0, smoothstep(0.0, radius * 0.5, -coverD), lighting);
    vec2 c2 = centre + vec2(-radius * 1.45, radius * 1.18);
    float r2 = radius * 0.3;
    float d2 = lunarDisc(q, c2, r2, rough, 361.0);
    float in2 = 1.0 - smoothstep(-aa, aa, d2);
    float moon2 = lunarMoonDensity(q, c2, r2, light, u_overlap, u_rings, 363.0, lighting);
    ink = mix(ink, moon2 * u_inkCoverage, in2);
    solid = mix(solid, in2 * smoothstep(0.96, 0.995, moon2), in2);
    float shadedSide = 0.3 + 0.7 * smoothstep(-0.5, 0.9, dot(toward, -light));
    ink = max(ink, corona * u_halftone * 0.5 * shadedSide * (1.0 - inside) * (1.0 - in2));
    spot = spotCorona * 0.4 * (1.0 - inside);
  }

  // Optional orbital arcs (off by default): thin, broken, never a full diagram.
  float orbits = floor(u_orbitCount + 0.5);
  float orbitInk = 0.0;
  for (int i = 0; i < 2; i++) {
    float fi = float(i);
    if (fi < orbits - 0.5) {
      float tilt = radians(-18.0 + fi * 34.0) + phi * 0.3;
      vec2 e = rotate2(q - centre, tilt) / vec2(1.0, 0.34 + fi * 0.12);
      float ringR = radius * (1.55 + fi * 0.5 + u_orbitSpacing);
      float ringD = abs(length(e) - ringR);
      float theta = atan(e.y, e.x);
      float arc = smoothstep(0.1, 0.5, anFbm(vec2(cos(theta), sin(theta)) * 1.3 + fi * 4.0, vec2(1.0), 371.0 + fi));
      float line = (1.0 - smoothstep(u_orbitWidth * 0.5, u_orbitWidth * 0.5 + aa * 1.5, ringD)) * arc;
      orbitInk = max(orbitInk, line * (1.0 - inside) * 0.85);
    }
  }

  // ---- ink deposition (independent of the paper) ----
  float inkDots = lunarDots(ink, pixel, cell, 401.0, bleedPx, 0.8);
  float spotDots = u_spotInk < 0.5 ? 0.0 : lunarDots(spot, pixel + vec2(4.0 * pxScale, -3.0 * pxScale), cell * 1.35, 405.0, bleedPx * 0.6, 0.9);
  // heavy ink floods between dots; a little bleed softens where coverage meets paper
  float flood = smoothstep(0.97, 0.995, ink) * 0.98 + solid * 0.98;
  float coverage = max(max(inkDots, min(flood, 1.0)), orbitInk);

  // ---- paper ----
  float broad = anFbm(q * 1.4 + 2.0, vec2(1.0), 411.0) - 0.5;
  // short fibres in three directions 60 degrees apart, plus isotropic tooth: no dominant grain, no weave
  vec2 fibreScale = vec2(1.9, 6.5) * pxScale;
  float fibreA = anNoise(rotate2(pixel, 0.35) / fibreScale, 413.0) - 0.5;
  float fibreB = anNoise(rotate2(pixel, 1.4) / fibreScale, 415.0) - 0.5;
  float fibreC = anNoise(rotate2(pixel, 2.45) / fibreScale, 419.0) - 0.5;
  float cloud = anNoise(pixel / (11.0 * pxScale), 425.0) - 0.5;
  float tooth = anNoise(pixel / (1.4 * pxScale), 417.0) - 0.5;
  vec3 col = uPalette[0] * (1.0 + broad * 0.025 + cloud * 0.012 + (fibreA + fibreB + fibreC) * u_fibre * 0.02 + tooth * u_grain * 0.032);

  // spot ink multiplies onto the paper, sparse and slightly off-register
  col *= mix(vec3(1.0), uPalette[3] / max(uPalette[0], vec3(0.2)), spotDots * 0.8);

  // charcoal layer: pigment pools and thins on its own, only slightly keyed by paper tooth
  float pigment = 0.95 + 0.1 * anNoise(pixel / (3.4 * pxScale), 421.0) + 0.04 * (anNoise(pixel / (1.0 * pxScale), 423.0) - 0.5);
  float toothKey = 1.0 - 0.1 * smoothstep(0.0, 0.5, tooth + 0.5) * (1.0 - flood);
  float deposit = coverage * toothKey;
  vec3 charcoal = uPalette[1] * pigment;
  col = mix(col, charcoal, deposit * 0.97);
  col = mix(col, uPalette[2], deposit * smoothstep(0.35, 0.0, ink) * 0.35);

  col = (col - 0.5) * u_contrast + 0.5;
  col *= exp2(u_exposure);
  return vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;
