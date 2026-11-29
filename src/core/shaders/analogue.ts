/**
 * Analogue family: Horizon (atmospheric dusk fields) and Light Leak (film burns).
 *
 * Both generators accumulate light analytically in linear HDR, then pass it through one
 * film-style exposure response and a photographic finish (grain, scan density, debris).
 * Nothing samples neighbouring pixels, so tiled exports match the preview exactly.
 *
 * Shared optical primitives (all prefixed `an`):
 *   anWarp          coherent low-frequency domain warp
 *   anAniso         rotated + stretched coordinates for directional distortion
 *   anExposureField multi-scale exposure / density field
 *   anSoftMask      irregular soft-edged mask from a signed distance
 *   anBlurWidth     spatially varying blur width
 *   anDiffuse       colour-dependent diffusion (red travels furthest, blue least)
 *   anFilmCurve     toe + per-channel shoulder + white spill (halation of the dye layers)
 *   anGrain         luminance- and chroma-dependent multi-scale grain
 */
export const ANALOGUE_GLSL = `
uniform vec3 uHighlight;
uniform vec3 uAccent;
uniform float u_coolAccent;
uniform float u_edgeBurn;
uniform float u_banding;
uniform float u_clipping;
uniform float u_warmth;
uniform float u_dust;
uniform float u_gaps;
uniform float u_grainShadow;
uniform float u_grainMid;
uniform float u_grainHigh;
uniform float u_halation;
uniform float u_lk0x, u_lk0y, u_lk0a, u_lk0w, u_lk0l, u_lk0g;
uniform float u_lk1x, u_lk1y, u_lk1a, u_lk1w, u_lk1l, u_lk1g;
uniform float u_lk2x, u_lk2y, u_lk2a, u_lk2w, u_lk2l, u_lk2g;
uniform float u_lk3x, u_lk3y, u_lk3a, u_lk3w, u_lk3l, u_lk3g;

// ---------- noise ----------

float anHash(vec2 cell, float stream) {
  uvec2 c = uvec2(ivec2(floor(cell)) + ivec2(32768));
  uint h = c.x * 0x9e3779b9u;
  h ^= c.y * 0x85ebca6bu;
  h ^= uint(seedValue()) * 2246822519u + uint(stream * 4099.0);
  h ^= h >> 16u; h *= 0x7feb352du;
  h ^= h >> 15u; h *= 0x846ca68bu;
  h ^= h >> 16u;
  return float(h & 0x00ffffffu) / 16777215.0;
}

float anNoise(vec2 p, float stream) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(anHash(i, stream), anHash(i + vec2(1.0, 0.0), stream), f.x),
             mix(anHash(i + vec2(0.0, 1.0), stream), anHash(i + vec2(1.0, 1.0), stream), f.x), f.y);
}

// Fractal noise in [0,1]; 'stretch' lengthens features along y so they read as dragged light.
float anFbm(vec2 p, vec2 stretch, float stream) {
  float v = 0.0;
  float a = 0.5;
  p *= stretch;
  for (int i = 0; i < 4; i++) {
    v += anNoise(p, stream + float(i) * 7.0) * a;
    p = mat2(1.7, -1.1, 1.1, 1.7) * p;
    a *= 0.5;
  }
  return v / 0.9375;
}

vec3 anLin(vec3 c) { return srgbToLinear(c); }

// ---------- shared optical primitives ----------

// Two decorrelated low-frequency fields, centred on zero: a coherent displacement, not turbulence.
vec2 anWarp(vec2 p, float scale, float stream) {
  return vec2(anFbm(p * scale + vec2(1.7, 9.2), vec2(1.0), stream),
              anFbm(p * scale + vec2(8.3, 2.8), vec2(1.0), stream + 2.0)) - 0.5;
}

// Rotate into a frame and stretch it: stretch.y < 1 lengthens features along the frame's y axis.
vec2 anAniso(vec2 p, float angle, vec2 stretch) {
  return rotate2(p, angle) * stretch;
}

// Multi-scale exposure field in [0,1]: broad density plus two finer octaves of detail.
float anExposureField(vec2 p, vec2 stretch, float stream) {
  p *= stretch;
  return 0.58 * anFbm(p * 0.8 + 3.0, vec2(1.0), stream)
       + 0.28 * anFbm(p * 2.1 + 11.0, vec2(1.0), stream + 3.0)
       + 0.14 * anFbm(p * 5.3 + 21.0, vec2(1.0), stream + 6.0);
}

// Soft mask from a signed distance (negative inside) with an irregular, noise-modulated boundary.
float anSoftMask(float dist, float soft, vec2 p, float irregularity, float stream) {
  float n = anFbm(p * 2.6, vec2(1.0), stream) - 0.5;
  return 1.0 - smoothstep(-soft, soft, dist + n * irregularity);
}

// Blur width that varies across the frame rather than being one global radius.
float anBlurWidth(vec2 p, float base, float variation, float stream) {
  return base * (1.0 + variation * (anFbm(p * 1.1 + 4.0, vec2(1.0), stream) - 0.5) * 2.0);
}

// Colour-dependent diffusion: scale each channel's width so red spreads further than blue.
vec3 anDiffuse(float amount) {
  return vec3(1.0 + 0.95 * amount, 1.0, max(1.0 - 0.45 * amount, 0.3));
}

// Film exposure response: soft toe, per-channel shoulder, and energy above 1 spilling across
// the dye layers so strong colour burns out to white (with red lingering at the rim).
vec3 anFilmCurve(vec3 hdr, float spill, float clip) {
  float over = max(dot(hdr, vec3(0.3, 0.5, 0.2)) - 0.9, 0.0);
  hdr += over * spill * vec3(0.8, 1.0, 1.0);
  vec3 k = vec3(1.1, 1.08, 1.04) * mix(0.85, 1.4, clip);
  vec3 c = 1.0 - exp(-hdr * k);
  return mix(c, c * c * (3.0 - 2.0 * c), 0.22);
}

vec3 anRamp5(float t, vec3 c0, vec3 c1, vec3 c2, vec3 c3, vec3 c4, vec4 stops) {
  vec3 c = mix(c0, c1, smoothstep(0.0, stops.x, t));
  c = mix(c, c2, smoothstep(stops.x, stops.y, t));
  c = mix(c, c3, smoothstep(stops.y, stops.z, t));
  return mix(c, c4, smoothstep(stops.z, stops.w, t));
}

// ---------- film texture ----------

vec3 anGrain(vec3 srgb, vec2 pixel) {
  // grain size is defined against a 1500 px frame, so preview and export look alike
  float scale = max(u_grainSize, 0.2) * max(uFullResolution.y / 1500.0, 0.5);
  float lum = dot(srgb, vec3(0.2126, 0.7152, 0.0722));
  float chroma = max(max(srgb.r, srgb.g), srgb.b) - min(min(srgb.r, srgb.g), srgb.b);
  float bright = smoothstep(0.35, 0.95, lum);
  float sf = scale * 1.2;
  float sc = scale * 2.0;
  // fixed-scale layers cross-faded by exposure: finer in shadows, softer and clumpier in highlights
  float fineG = (anNoise(pixel / (sf * 0.8), 9.0) - 0.5) * 0.7 + (anNoise(pixel / (sf * 1.35), 5.0) - 0.5) * 0.9;
  float coarseG = (anNoise(pixel / sc, 7.0) - 0.5) + (anNoise(pixel / (sc * 2.6), 3.0) - 0.5) * 0.7;
  float cluster = anNoise(pixel / (sc * 5.0), 15.0) - 0.5;
  float g = mix(fineG, coarseG, bright) * (1.0 + cluster * 0.7);
  vec3 dye = vec3(anNoise(pixel / (sf * 1.2), 11.0), anNoise(pixel / (sf * 1.2), 13.0), anNoise(pixel / (sf * 1.2), 17.0)) - 0.5;
  float weight = smoothstep(0.0, 0.07, lum) * (1.0 - 0.35 * smoothstep(0.82, 1.0, lum));
  // dye grain is subtle and grows with colour saturation
  float dyeAmount = 0.22 + 0.9 * smoothstep(0.05, 0.6, chroma);
  // Exposure-dependent envelope (Midnight and Solar only): independent shadow / midtone / highlight
  // control, fading to nothing in clipped whites so bright regions keep their brightness.
  float envelope = 1.0;
  float shadowGain = 1.0;
  float lift = 0.0;
  if (uGenerator == 0 || uGenerator == 3) {
    float shadowW = 1.0 - smoothstep(0.02, 0.24, lum);
    float highW = smoothstep(0.6, 0.9, lum);
    float midW = max(1.0 - shadowW - highW, 0.0);
    envelope = shadowW * u_grainShadow + midW * u_grainMid + highW * u_grainHigh;
    envelope *= 1.0 - 0.9 * smoothstep(0.92, 1.0, lum);
    shadowGain = u_grainShadow;
    // the upper clamp removes the bright half of grain in highlights, so restore the lost mean
    lift = highW * 0.018 * min(u_grainHigh, 1.0) * u_grain;
  }
  vec3 out3 = srgb * (1.0 + (g + dye * dyeAmount * 0.7) * u_grain * 0.34 * weight * envelope + lift);
  out3 += (g * 0.7 + dye * 0.3) * u_grain * 0.02 * (1.0 - weight * 0.6) * shadowGain;
  return out3;
}

// Restrained vertical density variation, like a drum-scanned print.
float anBanding(vec2 uv) {
  float x = uv.x * uFullResolution.x * 1500.0 / max(uFullResolution.y, 1.0);
  float fine = anNoise(vec2(x / 1.7, 0.5), 21.0) - 0.5;
  float mid = anNoise(vec2(x / 9.0, 3.5), 23.0) - 0.5;
  float broad = anNoise(vec2(x / 70.0 + uv.y * 0.6, 7.5), 25.0) - 0.5;
  return fine * 0.3 + mid * 0.5 + broad * 0.9;
}

// ---------- HORIZON ----------

// Low-frequency occlusion: a broad, irregular, soft-edged mass rather than a defined silhouette.
float horizonOcclusion(vec2 p, float index, float aspect) {
  float r1 = anHash(vec2(index, 1.0), 31.0);
  float r2 = anHash(vec2(index, 2.0), 33.0);
  float r3 = anHash(vec2(index, 3.0), 35.0);
  float r4 = anHash(vec2(index, 4.0), 37.0);
  vec2 centre = vec2((r1 - 0.5) * aspect * 0.8, mix(0.04, 0.34, r2) + (index > 1.5 ? 0.06 : 0.0));
  float tilt = radians(mix(-9.0, 9.0, r3));
  vec2 radius = vec2(mix(0.26, 0.5, r4), mix(0.09, 0.17, r3)) * u_shapeSize;
  vec2 local = rotate2(p - centre, tilt) / radius;
  float dist = (length(local) - 1.0) * min(radius.x, radius.y);
  float soft = mix(0.06, 0.2, u_softness);
  return anSoftMask(dist, soft, p + index * 3.7, soft * 1.6, 39.0 + index);
}

vec3 horizonScene(vec2 q, vec2 uv, float aspect, float shift) {
  vec3 ground = anLin(uPalette[0]);
  vec3 zenith = anLin(uPalette[1]);
  vec3 skyMid = anLin(uPalette[2]);
  vec3 glowCol = anLin(uPalette[3]);
  vec3 sunCol = anLin(uHighlight);
  vec3 haze = anLin(uAccent);

  // Coherent, mostly horizontal distortion: the atmosphere drifts sideways more than it rises.
  vec2 warp = anWarp(q, 0.85, 51.0) * u_distortion;
  vec2 p = q + warp * vec2(0.13, 0.05);

  // Horizon: tilted, gently and asymmetrically bowed, with slow undulation.
  vec2 hp = rotate2(p - vec2(0.0, u_horizon - 0.5), radians(u_angle));
  float side = smoothstep(-0.35, 0.45, hp.x);
  float bow = u_curve * mix(1.0, 0.3, side);
  float d = hp.y - bow * hp.x * hp.x + shift;
  d += (anFbm(vec2(hp.x * 1.2, 3.0), vec2(1.0), 57.0) - 0.5) * 0.06 * u_distortion;

  // Irregular atmospheric density: wide, flattened banks that thicken and thin the haze.
  float density = anExposureField(vec2(hp.x, hp.y * 1.7), vec2(0.7, 1.0), 59.0);
  float sunX = (u_lightX - 0.5) * aspect * 0.9;
  float spreadX = max(u_spread, 0.12) * aspect;

  float depth = max(u_bandWidth * 1.7 + 0.22, 0.2);
  float s = clamp(d / depth * (0.82 + 0.36 * density), 0.0, 1.0);
  s = pow(s, 0.8);
  // atmospheric colour separation: warm light climbs higher than blue before the sky takes over
  float sep = clamp(u_chromatic * 0.9, 0.0, 0.1);
  vec3 sS = vec3(s * (1.0 - sep), s, min(s * (1.0 + sep), 1.0));
  vec3 paleBlue = mix(skyMid, vec3(0.8, 0.9, 1.0), 0.4) * 1.1;
  vec4 stops = vec4(0.1, 0.24, 0.46, 0.92);
  vec3 skyR = anRamp5(sS.r, glowCol, haze, paleBlue, skyMid, zenith, stops);
  vec3 skyG = anRamp5(sS.g, glowCol, haze, paleBlue, skyMid, zenith, stops);
  vec3 skyB = anRamp5(sS.b, glowCol, haze, paleBlue, skyMid, zenith, stops);
  vec3 sky = vec3(skyR.r, skyG.g, skyB.b);

  // Soft localised illumination: a warm pool under the sun and a cooler lift higher up.
  float along = exp(-pow(abs(hp.x - sunX) / (spreadX * 1.25), 1.6));
  float plume = exp(-max(d, 0.0) / max(u_bandWidth * 0.55, 0.05)) * mix(0.5, 1.0, along);
  sky = mix(sky, mix(glowCol, haze, 0.35), plume * 0.35 * u_glow);
  vec2 poolC = vec2(-sunX * 0.6 + 0.1, 0.25);
  float coolPool = exp(-dot((hp - poolC) * vec2(1.0, 1.7), (hp - poolC) * vec2(1.0, 1.7)) / 0.18);
  sky += skyMid * coolPool * 0.18 * (0.6 + 0.8 * density);
  sky = mix(sky, zenith, smoothstep(0.1, 0.9, s) * (1.0 - along) * 0.16);

  // Sun pocket
  float pocketD = length(vec2((hp.x - sunX) / (spreadX * 0.42), (d - 0.002) / (0.022 + u_bandWidth * 0.05)));
  float pocket = exp(-pocketD * pocketD * 0.9) * u_glow;
  float core = exp(-pow(pocketD * 1.6, 2.0)) * u_glow;
  sky += sunCol * pocket * 0.8 + sunCol * core * 1.6;

  // Ground: a soft, directionally blurred edge whose width varies along the horizon.
  float edgeSoft = anBlurWidth(vec2(hp.x * 0.9, 2.0), mix(0.035, 0.17, clamp(u_blur, 0.0, 1.0)), 0.4, 61.0);
  float groundDepth = clamp(-d, 0.0, 2.0);
  vec3 under = mix(glowCol * 0.2, ground, 1.0 - exp(-groundDepth / max(0.022 + (1.0 - u_shadow) * 0.08, 0.015)));
  under = mix(under, ground, smoothstep(0.0, 0.32, groundDepth) * (0.7 + 0.3 * u_shadow));
  under += sunCol * exp(-pow(abs(hp.x - sunX) / (spreadX * 0.7), 2.0)) * exp(-groundDepth / 0.025) * u_glow * 0.35;
  vec3 col = mix(under, sky, smoothstep(-edgeSoft, edgeSoft * 0.55, d));

  // Optional occlusion fields: 0 disables them entirely.
  vec3 shadowCol = mix(ground, zenith, 0.3) * 0.4;
  float count = floor(u_shapeCount + 0.5);
  if (count > 0.5) {
    float occ = 0.0;
    for (int i = 0; i < 3; i++) {
      float fi = float(i);
      if (fi < count - 0.5) {
        float strength = fi < 0.5 ? 0.72 : (fi < 1.5 ? 0.5 : 0.38);
        occ = max(occ, horizonOcclusion(p, fi, aspect) * strength);
      }
    }
    occ *= smoothstep(-0.02, 0.12, d) * (1.0 - pocket * 0.7);
    col = mix(col, shadowCol, occ);
  }
  return col * (0.94 + 0.12 * density);
}

// ---------- LIGHT LEAK ----------

// One exposure field: independent position, rotation, width, length and gain. Returns the field's
// light as per-channel energy (colour-dependent diffusion) plus a separate white-core term.
void leakField(vec2 q, float aspect, int index, vec4 geo, vec2 lengthGain, vec3 tint, inout vec3 hdr) {
  float gain = lengthGain.y * (index == 3 ? u_coolAccent : 1.0);
  if (gain < 0.002) return;
  float fi = float(index);
  vec2 centre = vec2((geo.x - 0.5) * aspect, 0.5 - geo.y);
  float ang = radians(geo.z);
  float width = max(geo.w, 0.01);
  float len = max(lengthGain.x, 0.05);

  vec2 p = rotate2(q - centre, ang);
  // Coherent warp: the boundary wanders more toward the field's ends than at its middle.
  vec2 wv = anWarp(q * 0.9 + fi * 3.1, 1.0, 101.0 + fi);
  float ends = 0.3 + 0.9 * smoothstep(0.0, len * 0.6, abs(p.y));
  float lean = (anHash(vec2(fi, 5.0), 103.0) - 0.5) * 0.5;
  float u = p.x + (wv.x * 0.55 * u_distortion) * ends + p.y * p.y * lean * u_distortion + p.y * (wv.y * 0.35 * u_distortion);
  float v = p.y;
  // torn, irregular edge at a finer scale
  u += (anFbm(vec2(u * 7.0, v * 1.3 + fi * 4.0), vec2(1.0), 105.0 + fi) - 0.5) * 0.35 * width * (0.4 + u_distortion);

  // One side of each field falls away slowly, the other is crisp (like a gate edge).
  float flip = anHash(vec2(fi, 9.0), 107.0) > 0.5 ? -1.0 : 1.0;
  float side = (u * flip) < 0.0 ? 1.75 : 0.68;

  // Variable intensity along the length, with soft ends.
  float cap = exp(-pow(max(abs(v) - len * 0.5, 0.0) / (len * 0.3 + 0.03), 2.0));
  float along = 0.4 + 1.0 * smoothstep(0.15, 0.85, anFbm(vec2(fi * 7.0 + 2.0, v * 1.5 + 6.0), vec2(1.0), 109.0 + fi));

  // Filament streaks and dark gaps: fine across, very long along.
  float fil = anFbm(vec2(u * 58.0, v * 0.7 + fi * 5.0), vec2(1.0, 0.2), 111.0 + fi);
  float coarse = anFbm(vec2(u * 8.0, v * 0.55 + fi * 3.0), vec2(1.0, 0.45), 113.0 + fi);
  float filament = 1.0 + u_streak * (fil - 0.5) * 1.5;
  float gap = mix(1.0, smoothstep(0.12, 0.52, coarse), u_gaps);

  vec3 widths = width * side * anDiffuse(u_diffusion);
  vec3 prof = exp(-pow(abs(vec3(u)) / widths, vec3(1.6)));
  float envelope = cap * along * filament * gap * gain;
  hdr += tint * prof * envelope;

  // Overexposed core: narrow, steep, and equal in all channels so it burns to white.
  float coreProfile = exp(-pow(abs(u) / (width * side * 0.5), 2.2));
  hdr += anLin(uHighlight) * coreProfile * cap * along * gap * gain * gain * u_glow * 1.5;

  // Halation: faint red-orange light scattered well beyond the field.
  float hal = exp(-pow(abs(u) / (width * side * 2.3), 1.35)) * cap * (0.4 + 0.6 * along);
  hdr += vec3(1.0, 0.24, 0.06) * hal * gain * u_halation * 0.22;
}

vec3 leakScene(vec2 q, vec2 uv, float aspect) {
  vec3 hdr = vec3(0.0);
  // Light accumulates per field, before any exposure response is applied.
  vec3 red = anLin(uPalette[1]) * 0.8;
  vec3 orange = anLin(uPalette[2]) * 0.75;
  vec3 yellow = anLin(uPalette[3]) * 0.7;
  vec3 cool = anLin(uAccent) * 0.9;
  leakField(q, aspect, 0, vec4(u_lk0x, u_lk0y, u_lk0a, u_lk0w), vec2(u_lk0l, u_lk0g), red, hdr);
  leakField(q, aspect, 1, vec4(u_lk1x, u_lk1y, u_lk1a, u_lk1w), vec2(u_lk1l, u_lk1g), orange, hdr);
  leakField(q, aspect, 2, vec4(u_lk2x, u_lk2y, u_lk2a, u_lk2w), vec2(u_lk2l, u_lk2g), yellow, hdr);
  leakField(q, aspect, 3, vec4(u_lk3x, u_lk3y, u_lk3a, u_lk3w), vec2(u_lk3l, u_lk3g), cool, hdr);

  // Exposure is never perfectly even across the frame.
  hdr *= 0.8 + 0.4 * anExposureField(q * vec2(1.0, 0.6), vec2(0.8, 1.0), 121.0);

  // Frame-edge intrusion: irregular, patchy and only near the brightest fields.
  float strongest = max(max(u_lk0g, u_lk1g), u_lk2g);
  vec2 edgeD = min(uv, 1.0 - uv) * vec2(aspect, 1.0);
  float torn = (anFbm(uv * 9.0, vec2(1.0), 73.0) - 0.5) * 0.02 + (anNoise(uv * 150.0, 75.0) - 0.5) * 0.004;
  float edgeNear = min(edgeD.x, edgeD.y) + torn;
  float burnPatch = smoothstep(0.38, 0.85, anFbm(uv * 4.0 + 6.0, vec2(1.0), 77.0));
  float nearField = exp(-pow(abs((uv.x - u_lk0x) * aspect) / (max(u_lk0w, 0.05) * 2.4 + 0.05), 2.0));
  hdr += vec3(1.0, 0.3, 0.08) * exp(-max(edgeNear, 0.0) / 0.022) * u_edgeBurn * nearField * burnPatch * strongest;

  // Faint density drift so the unexposed base is not perfectly flat.
  hdr += anLin(uPalette[0]) * (anFbm(q * 1.3 + 2.0, vec2(1.0), 79.0) - 0.35) * 0.5;
  return max(hdr, vec3(0.0));
}

`;

export const ANALOGUE_COMPOSITOR_GLSL = `
// ---------- shared compositor ----------

vec3 analogueEvaluate(vec2 q, vec2 uv, float aspect) {
  if (uGenerator == 0) return midnightScene(q, uv, aspect);
  if (uGenerator == 3) return solarScene(q, uv, aspect);
  if (uGenerator == 8) return auroraScene(q, uv, aspect);
  if (uGenerator == 9) return contourScene(q, uv, aspect);
  if (uGenerator == 10) return meshScene(q, uv, aspect);
  return uGenerator == 4 ? horizonScene(q, uv, aspect, 0.0) : leakScene(q, uv, aspect);
}

vec4 analogueMain(vec2 uv, vec2 q, float aspect) {
  vec3 hdr = analogueEvaluate(q, uv, aspect);

  vec2 centred = (uv - 0.5) * vec2(aspect, 1.0);
  float vig = smoothstep(0.25, 1.15, length(centred * vec2(0.85, 1.0)));
  hdr *= 1.0 - u_vignette * 0.72 * vig * vig;

  hdr *= exp2(u_exposure * 1.5);
  float isLeak = (uGenerator == 5 || uGenerator == 3) ? 1.0 : 0.0;
  vec3 col = anFilmCurve(hdr, mix(0.2, 0.2 + u_clipping * 0.9, isLeak), mix(0.5, u_clipping, isLeak));

  // scan texture: vertical density variation, strongest in lit regions
  float lum0 = dot(col, vec3(0.2126, 0.7152, 0.0722));
  if (u_banding > 0.001) {
    float band = anBanding(uv);
    col *= 1.0 + band * u_banding * 0.2 * smoothstep(0.02, 0.5, lum0);
    col += band * u_banding * 0.005;
  }

  col = linearToSrgb(col);
  col = (col - 0.5) * u_contrast + 0.5;
  col = mix(vec3(dot(col, vec3(0.2126, 0.7152, 0.0722))), col, (uGenerator == 5 || uGenerator == 3) ? u_saturation : 1.0);

  vec2 pixel = uv * uFullResolution + uGrainShift;
  col = anGrain(max(col, vec3(0.0)), pixel);

  // sparse dust and abrasion, never a pattern
  if (u_dust > 0.001) {
    float cellSize = 5.0 * max(uFullResolution.y / 1500.0, 0.5);
    vec2 cell = floor(pixel / cellSize);
    float dust = step(1.0 - 0.0016 * u_dust, anHash(cell, 91.0));
    vec2 inCell = fract(pixel / cellSize) - 0.5;
    float speck = dust * smoothstep(0.5, 0.0, length(inCell * (0.6 + anHash(cell, 93.0))));
    col += speck * 0.18 * (anHash(cell, 95.0) > 0.5 ? 1.0 : -1.0);
  }
  return vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;
