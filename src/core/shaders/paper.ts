/**
 * Procedural paper material.
 *
 * A reusable library (every function is prefixed `paper`) plus a thin generator entry point.
 * Material space is resolution independent: one unit is 1/1500 of the canvas height, so a 900 px
 * preview and a 3840 px export show the same sheet, and arbitrary aspect ratios simply see more of it.
 *
 *   pigment     low-frequency colour and density drift, clustered pulp density
 *   fibres      seeded cellulose fibres: each has its own position, length, width, orientation,
 *               curvature, opacity and tint (jittered cells with neighbour search: no grid shows)
 *   height      fibres + paper tooth + coarse roughness + cockle, lit by restrained diffuse light
 *   inclusions  sparse pulp fragments, mineral specks and short fibres
 *   folds       a continuous height profile with irregular paths, lit like real creases
 *   ageing      yellowing, edge discolouration, pigment drift and sparse specks
 *
 * No texture images, no screen-space derivatives and no per-pixel state outside uv, so tiled exports
 * match the preview exactly.
 */
export const PAPER_GLSL = `
uniform float u_fibreDensity;
uniform float u_fibreSize;
uniform float u_fibreVisibility;
uniform float u_fibreCurl;
uniform float u_fibreBias;
uniform float u_fibreAngle;
uniform float u_fibreLight;
uniform float u_tooth;
uniform float u_toothScale;
uniform float u_pulp;
uniform float u_inclusions;
uniform float u_relief;
uniform float u_cockle;
uniform float u_lightIntensity;
uniform float u_foldEnabled;
uniform float u_foldPosition;
uniform float u_foldAngle;
uniform float u_foldDepth;
uniform float u_foldSoftness;
uniform float u_foldCount;
uniform float u_foldWear;
uniform float u_age;
uniform float u_yellowing;
uniform float u_edgeWear;
uniform float u_foldWander;
uniform float u_crumple;
uniform float u_crumpleScale;
uniform float u_crumpleDensity;
uniform float u_crumpleSoftness;
uniform float u_crumpleStress;

const float PAPER_UNITS = 1500.0;

// Size of one output pixel in material units. Features smaller than this fade out instead of aliasing.
float paperFootprint() { return PAPER_UNITS / max(uFullResolution.y, 1.0); }

float paperFade(float footprint, float featureSize) {
  return 1.0 - smoothstep(0.4, 1.0, footprint / max(featureSize, 1e-3));
}

// ---------- clustered bumps (non-grid stochastic structure) ----------

// Gaussian bumps at jittered positions with random radius and sign. Unlike value noise this has no
// axis-aligned lattice, so it reads as irregular paper structure rather than procedural noise.
float paperBumps(vec2 m, float cell, float radiusMul, float stream) {
  vec2 base = floor(m / cell);
  float sum = 0.0;
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 id = base + vec2(float(i), float(j));
      vec2 jitter = vec2(anHash(id, stream), anHash(id, stream + 1.0));
      float size = anHash(id, stream + 2.0);
      float polarity = anHash(id, stream + 3.0) * 2.0 - 1.0;
      vec2 centre = (id + 0.12 + 0.76 * jitter) * cell;
      float radius = cell * (0.26 + 0.24 * size) * radiusMul;
      vec2 d = m - centre;
      sum += polarity * exp(-dot(d, d) / (radius * radius));
    }
  }
  return sum;
}

// Pulp density: coherent clumps at two scales, mapped to roughly [0,1].
float paperDensity(vec2 m) {
  float broad = paperBumps(m, 150.0, 1.5, 601.0);
  float fine = paperBumps(m, 46.0, 1.3, 607.0);
  return clamp(0.5 + broad * 0.22 + fine * 0.14, 0.0, 1.0);
}

// ---------- fibres ----------

struct PaperFibre { float tone; float height; };

// One layer of fibres. Each jittered cell may hold up to two fibres; the 3x3 neighbourhood covers any
// fibre whose half length is under a cell, so fibres cross cell borders without a seam.
PaperFibre paperFibreLayer(vec2 m, float cell, vec2 lengthRange, vec2 widthRange, float probability, float stream, float footprint) {
  PaperFibre result = PaperFibre(0.0, 0.0);
  vec2 base = floor(m / cell);
  float sizeScale = u_fibreSize;
  float biasAngle = radians(u_fibreAngle);
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 id = base + vec2(float(i), float(j));
      for (int k = 0; k < 2; k++) {
        float s = stream + float(k) * 17.0;
        if (anHash(id, s + 0.5) > probability) continue;
        vec2 jitter = vec2(anHash(id, s), anHash(id, s + 1.0));
        vec2 centre = (id + jitter) * cell;
        float r1 = anHash(id, s + 2.0);
        float r2 = anHash(id, s + 3.0);
        float r3 = anHash(id, s + 4.0);
        float r4 = anHash(id, s + 5.0);
        float r5 = anHash(id, s + 6.0);
        float r6 = anHash(id, s + 7.0);
        // predominantly isotropic; a fraction follows an optional gentle direction
        float angle = r1 * 3.14159265;
        if (r6 < u_fibreBias) angle = biasAngle + (r1 - 0.5) * 0.7;
        float len = mix(lengthRange.x, lengthRange.y, r2 * r2) * sizeScale;
        float width = mix(widthRange.x, widthRange.y, r3) * (0.75 + 0.25 * sizeScale);
        float kappa = (r4 - 0.5) * 2.0 * u_fibreCurl * 0.8 / max(len, 1.0);
        vec2 local = rotate2(m - centre, angle);
        float along = abs(local.x) / (len * 0.5);
        if (along > 1.35) continue;
        float sag = local.y - kappa * local.x * local.x;
        float slope = 2.0 * kappa * local.x;
        float lateral = sag * inversesqrt(1.0 + slope * slope);
        float overshoot = max(abs(local.x) - len * 0.5, 0.0);
        float dist = length(vec2(overshoot, lateral));
        float taper = 1.0 - 0.55 * smoothstep(0.35, 1.0, along);
        float halfWidth = width * 0.5 * taper;
        float aa = max(footprint * 0.5, 0.38);
        float coverage = 1.0 - smoothstep(halfWidth - aa, halfWidth + aa, dist);
        // sub-pixel fibres keep their energy but lose contrast as they blur into the pixel
        coverage *= min(1.0, (width + aa) / (footprint + 0.5));
        float opacity = mix(0.25, 1.0, r5);
        float lightFibre = anHash(id, s + 8.0) < u_fibreLight ? 1.0 : -1.0;
        float pigment = 0.65 + 0.35 * anHash(id, s + 9.0);
        result.tone += lightFibre * opacity * pigment * coverage;
        result.height += opacity * coverage * 0.8;
      }
    }
  }
  return result;
}

PaperFibre paperFibres(vec2 m, float footprint) {
  float density = u_fibreDensity;
  float longest = 85.0 * u_fibreSize;
  PaperFibre fine = paperFibreLayer(m, 13.0 + 2.0 * u_fibreSize, vec2(4.0, 13.0), vec2(0.55, 1.0), density * 0.9, 611.0, footprint);
  PaperFibre mid = paperFibreLayer(m, 20.0 + 14.0 * u_fibreSize, vec2(12.0, 34.0), vec2(0.7, 1.3), density * 0.55, 623.0, footprint);
  PaperFibre longer = paperFibreLayer(m, max(longest * 0.58, 40.0), vec2(34.0, 85.0), vec2(0.8, 1.5), density * 0.3, 641.0, footprint);
  return PaperFibre(fine.tone + mid.tone + longer.tone, fine.height + mid.height + longer.height);
}

// ---------- height field ----------

// Fine tooth, coarser roughness and fibres. Fibre tone is reported through 'fibreTone'.
float paperHeight(vec2 m, float footprint, bool withFibres, out float fibreTone) {
  float scale = max(u_toothScale, 0.3);
  float toothFine = paperBumps(m, 3.1 * scale, 1.75, 661.0) * paperFade(footprint, 3.1 * scale);
  float toothMid = paperBumps(m, 7.4 * scale, 1.55, 667.0) * paperFade(footprint, 7.4 * scale);
  float rough = paperBumps(m, 19.0 * scale, 1.45, 673.0);
  float h = u_tooth * (0.7 * toothFine + 0.3 * toothMid) + u_roughness * 0.45 * rough;
  fibreTone = 0.0;
  if (withFibres) {
    PaperFibre f = paperFibres(m, footprint);
    h += f.height * 0.5 * (0.4 + u_fibreVisibility);
    fibreTone = f.tone;
  }
  return h;
}

// ---------- inclusions ----------

// Sparse dark pulp fragments, mineral specks and short fibres. Returns (darken, lighten, brown).
vec3 paperInclusions(vec2 m, float amount, float footprint) {
  if (amount < 0.002) return vec3(0.0);
  float cell = 58.0;
  vec2 base = floor(m / cell);
  float dark = 0.0;
  float light = 0.0;
  float brown = 0.0;
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 id = base + vec2(float(i), float(j));
      if (anHash(id, 691.0) > amount * 0.55) continue;
      vec2 centre = (id + vec2(anHash(id, 693.0), anHash(id, 695.0))) * cell;
      float kind = anHash(id, 697.0);
      float angle = anHash(id, 699.0) * 3.14159265;
      vec2 local = rotate2(m - centre, angle);
      float aa = max(footprint * 0.5, 0.2);
      if (kind < 0.42) {
        // pulp fragment: a small irregular dark flake
        vec2 radius = vec2(mix(1.4, 3.4, anHash(id, 701.0)), mix(0.7, 1.5, anHash(id, 703.0)));
        float d = length(local / radius) - 1.0;
        float shape = 1.0 - smoothstep(-0.15, 0.2 + aa / radius.y, d);
        dark = max(dark, shape * 0.6);
        brown = max(brown, shape * 0.5);
      } else if (kind < 0.75) {
        // mineral speck: tiny, light or dark
        float radius = mix(0.45, 0.95, anHash(id, 705.0));
        float d = length(local) - radius;
        float shape = (1.0 - smoothstep(-aa, aa, d)) * min(1.0, (radius * 2.0) / (footprint + 0.4));
        if (anHash(id, 707.0) > 0.5) light = max(light, shape * 0.6); else dark = max(dark, shape * 0.45);
      } else {
        // short natural fibre, slightly darker than the sheet
        float len = mix(6.0, 14.0, anHash(id, 709.0));
        float d = length(vec2(max(abs(local.x) - len * 0.5, 0.0), local.y));
        float shape = (1.0 - smoothstep(0.35 - aa, 0.35 + aa, d)) * min(1.0, 0.9 / (footprint + 0.4));
        dark = max(dark, shape * 0.5);
        brown = max(brown, shape * 0.3);
      }
    }
  }
  return vec3(dark, light, brown);
}

// ---------- folds ----------

// Crumpled sheet: a continuous wrinkle-height profile. Ridged noise is sampled through a coherent
// domain warp at three rotated scales, so ridges meet and cross softly instead of forming cells.
// Returns height in material units; 'stress' marks the lightened, strained crests.
float paperCrumpleHeight(vec2 m, out float stress) {
  stress = 0.0;
  if (u_crumple < 0.001) return 0.0;
  float freq = 1.0 / (520.0 * max(u_crumpleScale, 0.2));
  vec2 p = m * freq;
  p += anWarp(p * 0.8 + 2.0, 1.0, 811.0) * 1.7;
  p = rotate2(p, 0.62);
  float h = 0.0;
  float amp = 1.0;
  float crest = 0.0;
  float sharp = mix(2.6, 1.0, clamp(u_crumpleSoftness, 0.0, 1.0));
  for (int i = 0; i < 3; i++) {
    float n = anNoise(p * (1.0 + u_crumpleDensity * 0.55 * float(i)), 821.0 + float(i) * 5.0);
    float ridge = pow(1.0 - abs(2.0 * n - 1.0), sharp);
    h += amp * (ridge - 0.42);
    crest = max(crest, ridge * amp);
    p = rotate2(p, 1.15 + float(i) * 0.4) * 1.85 + vec2(7.3, 2.1);
    amp *= 0.5;
  }
  // slow, localised deformation: the sheet bulges and dishes between the creases
  h += (anNoise(m * freq * 0.45 + 3.0, 831.0) - 0.5) * 1.3;
  stress = smoothstep(0.55, 1.0, crest) * u_crumpleStress;
  return h * u_crumple * 4.2;
}

// Continuous height profile for up to three folds, with irregular paths, varying depth and wear.
// Heights are in material units; 'wear' marks the stressed, lightened line along the crease.
float paperFoldHeight(vec2 m, float aspect, out float wear, out float occlusion) {
  wear = 0.0;
  occlusion = 0.0;
  float crumpleStress;
  float crumple = paperCrumpleHeight(m, crumpleStress);
  wear = crumpleStress;
  if (u_foldEnabled < 0.5) return crumple;
  vec2 size = vec2(aspect * PAPER_UNITS, PAPER_UNITS);
  float count = floor(u_foldCount + 0.5);
  float total = crumple;
  for (int f = 0; f < 3; f++) {
    float ff = float(f);
    if (ff > count - 0.5) break;
    float angle = radians(u_foldAngle);
    float position = u_foldPosition;
    if (f == 1) { angle += radians(90.0 + (anHash(vec2(ff, 3.0), 721.0) - 0.5) * 8.0); position = 0.5 + (anHash(vec2(ff, 5.0), 723.0) - 0.5) * 0.12; }
    if (f == 2) { angle += radians(47.0 + (anHash(vec2(ff, 7.0), 725.0) - 0.5) * 22.0); position = 0.5 + (anHash(vec2(ff, 9.0), 727.0) - 0.5) * 0.5; }
    vec2 direction = vec2(cos(angle), sin(angle));
    vec2 normal = vec2(-direction.y, direction.x);
    vec2 centre = size * 0.5 + normal * (position - 0.5) * (abs(normal.x) * size.x + abs(normal.y) * size.y);
    float d = dot(m - centre, normal);
    float along = dot(m - centre, direction);
    // the crease wanders: a slow drift, a gentler ripple, and a fine tremor
    d += (anNoise(vec2(along / 210.0 + ff * 5.0, ff), 731.0) - 0.5) * 22.0 * u_foldWander;
    d += (anNoise(vec2(along / 55.0 + ff * 3.0, 2.0 + ff), 733.0) - 0.5) * 5.0 * u_foldWander;
    d += (anNoise(vec2(along / 9.0, 4.0 + ff), 735.0) - 0.5) * 0.9;
    float depthVariation = 0.65 + 0.7 * anNoise(vec2(along / 260.0 + ff * 7.0, 8.0 + ff), 737.0);
    float width = mix(3.2, 20.0, clamp(u_foldSoftness, 0.0, 1.0));
    float orientation = anHash(vec2(ff, 11.0), 739.0) > 0.5 ? 1.0 : -1.0;
    float depth = u_foldDepth * 5.2 * depthVariation;
    float sech = 1.0 / cosh(clamp(d / width, -12.0, 12.0));
    // a ridge or valley, with a broad shoulder where the sheet relaxes either side of the crease
    total += orientation * depth * (sech + 0.32 * exp(-abs(d) / (width * 6.0)));
    float core = exp(-pow(d / (width * 0.5), 2.0));
    wear = max(wear, core * (0.35 + 0.65 * anNoise(vec2(along / 5.0, ff), 741.0)) * u_foldWear * (0.5 + 0.5 * depthVariation));
    occlusion = max(occlusion, depth * sech * 0.011);
  }
  return total;
}

// ---------- the generator ----------

// Reusable material information for one point on the sheet. The paper generator lights it directly;
// Print Finish uses the same values to decide how ink sits on the surface.
struct PaperSurface {
  vec3 col;          // pigment with fibres, inclusions, ageing and fold wear applied (unlit)
  float lit;         // diffuse lighting term from the surface normal (1 = flat)
  float cockleShade; // broad sheet waviness shading
  float height;      // tooth / fibre height (material units)
  vec2 slope;        // combined height gradient: micro relief + folds + wrinkles
  vec2 micro;        // relief-scaled tooth / fibre gradient
  vec2 fold;         // fold + wrinkle gradient
  float occlusion;   // ambient occlusion in creases
  vec3 L;            // light direction
  float foldWear;    // 0..1 stressed crease / crest
  float density;     // pulp density 0..1
  float footprint;
  vec2 m;
  vec2 lightXY;
};

PaperSurface paperEvaluate(vec2 uv, float aspect) {
  float footprint = paperFootprint();
  vec2 m = uv * vec2(aspect, 1.0) * PAPER_UNITS;

  // light direction in image space (y down); elevation is fixed so the lighting stays restrained
  float lightAngle = radians(u_lightDirection);
  vec2 lightXY = vec2(cos(lightAngle), -sin(lightAngle));
  vec3 L = normalize(vec3(lightXY * 0.82, 0.57));

  // ---- base pigment ----
  vec3 paper = uPalette[0];
  float density = paperDensity(m);
  float drift = anFbm(m / 640.0 + 3.0, vec2(1.0), 751.0) - 0.5;
  vec3 col = paper * (1.0 + (density - 0.5) * u_pulp * 0.1 + drift * (0.014 + u_pulp * 0.02));
  // dense pulp is a touch warmer and darker, thin areas cooler and lighter
  col *= mix(vec3(1.0), vec3(1.0, 0.985, 0.955), (density - 0.5) * u_pulp * 1.2);

  // ---- surface height, three samples for the normal ----
  float e = max(footprint, 0.8);
  float tone0;
  float tone1;
  float tone2;
  float wear0;
  float occlusion;
  float h0 = paperHeight(m, footprint, true, tone0);
  float hx = paperHeight(m + vec2(e, 0.0), footprint, true, tone1);
  float hy = paperHeight(m + vec2(0.0, e), footprint, true, tone2);
  vec2 micro = vec2(hx - h0, hy - h0) / e;

  float foldWear;
  float f0 = paperFoldHeight(m, aspect, foldWear, occlusion);
  float fx = paperFoldHeight(m + vec2(e, 0.0), aspect, wear0, occlusion);
  float fy = paperFoldHeight(m + vec2(0.0, e), aspect, wear0, occlusion);
  vec2 fold = vec2(fx - f0, fy - f0) / e;

  vec3 normal = normalize(vec3(-(micro * u_relief * 0.95 + fold), 1.0));
  float lit = dot(normal, L) / L.z;

  // broad cockle: slow, gentle waviness of the sheet. Two smooth octaves only (never fractal clouds),
  // shaded against the same light, and kept to a couple of percent at most.
  vec2 cm = (m + lightXY * 60.0) / 520.0 + 9.0;
  vec2 cn = (m - lightXY * 60.0) / 520.0 + 9.0;
  float cockleA = anNoise(cm, 761.0) * 0.7 + anNoise(cm * 2.3 + 4.0, 763.0) * 0.3;
  float cockleB = anNoise(cn, 761.0) * 0.7 + anNoise(cn * 2.3 + 4.0, 763.0) * 0.3;
  float cockleShade = (cockleA - cockleB) * u_cockle * 0.55;

  // ---- fibres: lighter and darker cellulose, tinted independently ----
  float fibreVis = u_fibreVisibility;
  float lightTone = clamp(max(tone0, 0.0), 0.0, 1.0);
  float darkTone = clamp(max(-tone0, 0.0), 0.0, 1.0);
  col = mix(col, uPalette[2], lightTone * fibreVis * 0.8);
  col = mix(col, uPalette[1], darkTone * fibreVis * 0.42);

  // ---- inclusions ----
  float specks = u_inclusions + u_age * 0.3;
  vec3 inc = paperInclusions(m, specks, footprint);
  col *= 1.0 - inc.x * (0.55 + 0.3 * u_inclusions);
  col = mix(col, col * vec3(1.0, 0.82, 0.58), inc.z * 0.55);
  col += inc.y * 0.07;

  // ---- ageing: restrained, never parchment ----
  vec2 canvas = vec2(aspect, 1.0);
  vec2 edge = min(uv * canvas, (1.0 - uv) * canvas);
  float edgeDistance = min(edge.x, edge.y);
  float edgeNoise = anFbm(m / 120.0 + 5.0, vec2(1.0), 771.0);
  float edgeMask = exp(-max(edgeDistance - 0.004, 0.0) / (0.03 + 0.05 * edgeNoise)) * u_edgeWear;
  vec3 tint = uPalette[3];
  float yellow = u_age * u_yellowing * (0.75 + 0.5 * (drift + 0.5));
  col = mix(col, col * tint * 1.2, clamp(yellow * 0.5, 0.0, 0.6));
  col = mix(col, col * tint * 1.05, clamp(edgeMask * (0.35 + 0.5 * u_age), 0.0, 0.55));
  col *= 1.0 - u_age * 0.04 * (0.5 + 0.5 * density);

  // ---- folds: lightened stress line and soft ambient occlusion in the crease ----
  col = mix(col, col + (1.0 - col) * 0.5, clamp(foldWear, 0.0, 0.7));
  col *= 1.0 - occlusion;

  PaperSurface surface;
  surface.col = col;
  surface.lit = lit;
  surface.cockleShade = cockleShade;
  surface.height = h0;
  surface.slope = micro * u_relief * 0.95 + fold;
  surface.micro = micro * u_relief * 0.95;
  surface.fold = fold;
  surface.occlusion = occlusion;
  surface.L = L;
  surface.foldWear = foldWear;
  surface.density = density;
  surface.footprint = footprint;
  surface.m = m;
  surface.lightXY = lightXY;
  return surface;
}

vec4 paperMain(vec2 uv, vec2 q, float aspect) {
  PaperSurface surface = paperEvaluate(uv, aspect);
  vec3 col = surface.col;
  float lit = surface.lit;
  float cockleShade = surface.cockleShade;

  // ---- lighting: diffuse, restrained, with a faint additive sheen so dark stocks still show relief ----
  float shade = 1.0 + (lit - 1.0) * u_lightIntensity + cockleShade;
  float luminance = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = col * shade + (shade - 1.0) * 0.06 * (1.0 - smoothstep(0.0, 0.5, luminance));
  // highlight shoulder: near-white stock keeps visible lit faces on creases instead of clipping
  col = col / (1.0 + max(col - 0.9, 0.0) * 0.9);

  col = (col - 0.5) * u_contrast + 0.5;
  col *= exp2(u_exposure);

  // sub-quantisation dither keeps smooth tonal drift from banding; it is not film grain
  col += (anHash(floor(uv * uFullResolution), 801.0) - 0.5) * (1.0 / 255.0);
  return vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;
