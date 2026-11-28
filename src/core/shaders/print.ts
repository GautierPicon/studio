/**
 * Print Finish: artwork printed onto a procedural paper stock.
 *
 * The composition is flattened to a texture (straight RGBA) and sampled here by global uv, so a tile
 * can look at any neighbouring pixel without seams. Stages, in order:
 *
 *   1  sample artwork            positional distortion from the paper's own height gradient
 *   2  evaluate paper            pigment, tooth, fibres, folds and wrinkles via paperEvaluate()
 *   3  artwork -> pigment        saturation / contrast / absorption muting / optional limited palette
 *   4  ink spread                12-tap spiral kernel, radius from method, absorption, softness
 *   5  coverage variation        pooling in recesses, dropout on peaks, unevenness, scuffs
 *   6  registration              per-channel (or per-spot-ink) offsets
 *   7  ink model                 transmissive on light stock, opaque (optional white underbase) on dark
 *   8  surface lighting          diffuse light from the paper's normal, so folds read through the ink
 *   9  wear                      ink loss and cracking along stressed creases and wrinkle crests
 *  10  scan                      exposure, cast, illumination, edge shading, grain
 *
 * Methods: 0 Fine Art, 1 Screen Print, 2 Risograph, 3 Offset, 4 Newsprint.
 */
export const PRINT_GLSL = `
uniform sampler2D uArtwork;
uniform vec3 uInkA;
uniform vec3 uInkB;
uniform float u_printMethod;
uniform float u_printIntensity;
uniform float u_inkDensity;
uniform float u_inkAbsorption;
uniform float u_inkSpread;
uniform float u_inkVariation;
uniform float u_blackDensity;
uniform float u_underbase;
uniform float u_maxCoverage;
uniform float u_inkPooling;
uniform float u_inkDropout;
uniform float u_printSaturation;
uniform float u_printContrast;
uniform float u_colourFidelity;
uniform float u_limitedPalette;
uniform float u_registration;
uniform float u_inkWear;
uniform float u_inkCrack;
uniform float u_imperfections;
uniform float u_printDistort;
uniform float u_stipple;
uniform float u_printHalftone;
uniform float u_printFoldVis;
uniform float u_scanOn;
uniform float u_scanExposure;
uniform float u_scanSoftness;
uniform float u_scanGrain;
uniform float u_scanCast;
uniform float u_scanIllum;
uniform float u_scanStreak;
uniform float u_scanEdge;

float printLuma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }

// Artwork in linear light with straight alpha, blurred by 'radius' (material units) with a spiral kernel.
vec4 printArt(vec2 uv, float aspect, float radius) {
  vec2 unit = 1.0 / vec2(PAPER_UNITS * aspect, PAPER_UNITS);
  vec4 centre = texture(uArtwork, uv);
  if (radius < 0.3) return vec4(srgbToLinear(centre.rgb), centre.a);
  vec3 sum = srgbToLinear(centre.rgb) * centre.a * 1.5;
  float alpha = centre.a * 1.5;
  float weight = 1.5;
  for (int i = 0; i < 12; i++) {
    float angle = float(i) * 2.39996323;
    float r = sqrt((float(i) + 0.5) / 12.0) * radius;
    vec4 t = texture(uArtwork, uv + vec2(cos(angle), sin(angle)) * r * unit);
    float w = 1.0 - 0.5 * r / radius;
    sum += srgbToLinear(t.rgb) * t.a * w;
    alpha += t.a * w;
    weight += w;
  }
  return vec4(alpha > 1e-4 ? sum / alpha : vec3(0.0), alpha / weight);
}

// Tone decisions per channel for stipple (random thresholds) or a rotated fine screen.
vec3 printScreen(vec3 s, vec2 m) {
  vec3 d = 1.0 - s;
  vec3 dots = d;
  float amount = 0.0;
  if (u_printMethod > 0.5 && u_printMethod < 1.5 && u_stipple > 0.01) {
    float cell = 2.1;
    // one threshold shared by all channels: greys stay grey, only tone is stippled
    // smooth-noise thresholds make rounded, irregular dots; a little cell hash keeps the grain fine
    float blob = anNoise(rotate2(m, 0.52) / (cell * 0.95), 961.0);
    float thr = clamp(0.5 + (blob - 0.5) * 1.7 + (anHash(floor(m / cell), 963.0) - 0.5) * 0.35, 0.0, 1.0);
    for (int c = 0; c < 3; c++) dots[c] = smoothstep(thr - 0.12, thr + 0.12, d[c]);
    amount = u_stipple;
  } else if (u_printMethod > 2.5 && u_printMethod < 3.5 && u_printHalftone > 0.01) {
    float cell = 3.2;
    float angles[3] = float[3](0.2618, 0.7854, 1.309);
    for (int c = 0; c < 3; c++) {
      vec2 g = rotate2(m, angles[c]) / cell;
      float thr = 0.1 + 0.8 * (0.5 + 0.25 * (cos(6.2831853 * g.x) + cos(6.2831853 * g.y)));
      dots[c] = smoothstep(thr - 0.09, thr + 0.09, d[c]);
    }
    amount = u_printHalftone;
  }
  return 1.0 - mix(d, dots, amount);
}

vec4 printMain(vec2 uv, float aspect) {
  PaperSurface P = paperEvaluate(uv, aspect);
  vec2 unit = 1.0 / vec2(PAPER_UNITS * aspect, PAPER_UNITS);
  vec3 paperLin = srgbToLinear(clamp(P.col, 0.0, 1.0));
  float paperLum = printLuma(paperLin);
  float method = u_printMethod;

  // (1) the artwork sits on the sheet: creases and wrinkles shift it a little, as a real print would
  vec2 foldSlope = P.fold * u_printFoldVis;
  vec2 artUv = uv + foldSlope * 16.0 * u_printDistort * unit;

  // (4) ink spread: method, absorption and scan softness all widen the printed edge
  float wobble = method > 0.5 && method < 1.5 ? 0.5 + 0.9 * anNoise(P.m / 5.0, 905.0) : 1.0;
  float radius = 0.3 + u_inkSpread * (0.5 + 1.5 * u_inkAbsorption) * wobble * 2.2 + u_scanSoftness * u_scanOn * 1.6;

  // (6) registration
  float reg = u_registration;
  vec2 regA = vec2(1.0, 0.45) * reg * unit;
  vec2 regB = vec2(-0.8, -1.0) * reg * unit;
  vec4 art = printArt(artUv, aspect, radius);
  vec3 a;
  float alpha = art.a;
  vec3 s;
  vec3 original = mix(srgbToLinear(uPalette[0]), art.rgb, art.a);

  if (method > 1.5 && method < 2.5) {
    // Risograph: two spot inks separated from the artwork, each printed with its own registration
    vec4 artA = printArt(artUv + regA, aspect, radius);
    vec4 artB = printArt(artUv + regB, aspect, radius);
    vec3 sA = linearToSrgb(artA.rgb);
    vec3 sB = linearToSrgb(artB.rgb);
    float dA = clamp(1.0 - sA.r * 0.8 - sA.g * 0.2, 0.0, 1.0) * artA.a;
    float dB = clamp(1.0 - sB.g * 0.75 - sB.b * 0.25, 0.0, 1.0) * artB.a;
    dA = pow(dA, 0.85) * u_inkDensity;
    dB = pow(dB, 0.85) * u_inkDensity;
    // riso solids are fairly even with a fine pigment mottle; only the tonal range breathes
    float grainA = 1.0 - u_inkVariation * (0.1 + 0.28 * anNoise(P.m / 1.6, 951.0)) * (0.8 + P.density * 0.4);
    float grainB = 1.0 - u_inkVariation * (0.1 + 0.28 * anNoise(P.m / 1.6, 953.0)) * (0.8 + P.density * 0.4);
    float pool = clamp(-P.height * 0.35, -1.0, 1.0);
    dA = clamp(dA * grainA * (1.0 + u_inkPooling * pool * 0.4), 0.0, 1.0);
    dB = clamp(dB * grainB * (1.0 + u_inkPooling * pool * 0.4), 0.0, 1.0);
    float wearMask = 1.0 - u_inkWear * max(smoothstep(0.62, 1.0, P.occlusion / (0.0572 * max(u_foldDepth, 0.05))) * (0.3 + 0.7 * smoothstep(0.25, 0.8, anFbm(P.m / 70.0 + 13.0, vec2(1.0), 915.0))) * 0.9, P.foldWear * 0.3);
    dA *= wearMask;
    dB *= wearMask;
    vec3 inkA = srgbToLinear(uInkA);
    vec3 inkB = srgbToLinear(uInkB);
    // third plate: a near-black ink picks up the darks, as in a real riso job
    vec4 artK = printArt(artUv - regA * 0.6, aspect, radius);
    float dK = smoothstep(0.4, 0.07, printLuma(linearToSrgb(artK.rgb))) * artK.a * u_inkDensity;
    dK *= 1.0 - u_inkVariation * (0.06 + 0.2 * anNoise(P.m / 1.6, 955.0));
    vec3 inkK = srgbToLinear(vec3(0.075, 0.075, 0.09));
    vec3 printed = paperLin * mix(vec3(1.0), inkA, dA) * mix(vec3(1.0), inkB, dB) * mix(vec3(1.0), inkK, clamp(dK * wearMask, 0.0, 1.0));
    a = printed;
    alpha = 1.0;
  } else {
    // (3) artwork colours -> pigment
    s = linearToSrgb(art.rgb);
    float l = printLuma(s);
    s = mix(vec3(l), s, u_printSaturation);
    s = (s - 0.5) * u_printContrast + 0.5;
    s = mix(s, vec3(printLuma(s)), clamp(u_inkAbsorption * 0.2, 0.0, 0.4));
    if (u_limitedPalette > 1.5) s = floor(clamp(s, 0.0, 1.0) * u_limitedPalette + 0.5) / u_limitedPalette;
    s = clamp(s, 0.0, 1.0);
    if (reg > 0.01) {
      // misregistered colour records: red and blue plates shift against green
      s.r = linearToSrgb(printArt(artUv + regA, aspect, radius).rgb).r;
      s.b = linearToSrgb(printArt(artUv + regB, aspect, radius).rgb).b;
      s = clamp(mix(vec3(l), s, u_printSaturation), 0.0, 1.0);
    }
    s = printScreen(s, P.m);
    a = srgbToLinear(s);

    // (5) coverage variation. Rough, absorbent stock holds ink less evenly.
    float rough = clamp(u_tooth * 0.9 + u_roughness * 0.8 + u_pulp * 0.1, 0.0, 1.3);
    float v = (anNoise(P.m / 2.2, 901.0) - 0.5) + (anNoise(P.m / 7.0, 903.0) - 0.5) * 0.7;
    float pool = clamp(-P.height * 0.35, -1.0, 1.0);
    // Ink thickness varies (pooling in recesses, thin ink on rough stock) without opening holes in solids:
    // it acts as a Beer-Lambert exponent on the ink's reflectance, so blacks stay black and midtones breathe.
    float thickness = u_inkDensity * (1.0 + u_inkPooling * pool * 0.35 - u_inkVariation * rough * (0.15 + 0.8 * abs(v)));
    thickness = clamp(thickness, 0.25, 1.7);
    // Coverage is only lost where ink is genuinely absent: dropout on peaks, wear, cracking, scuffs.
    float cov = clamp(alpha * u_maxCoverage, 0.0, 1.0);
    float peak = smoothstep(0.55, 1.0, 0.5 + P.height * 0.45 + v * 0.35);
    cov *= 1.0 - u_inkDropout * peak;
    // (9) wear: ink lost along stressed creases and crests, cracked into flakes
    // wear follows the crease centre (a smooth worn line), not the paper's beaded stress mask
    float creaseCentre = smoothstep(0.62, 1.0, P.occlusion / (0.0572 * max(u_foldDepth, 0.05))) * (0.3 + 0.7 * smoothstep(0.25, 0.8, anFbm(P.m / 70.0 + 13.0, vec2(1.0), 915.0)));
    float wearSignal = max(creaseCentre * 0.9, P.foldWear * 0.3) * min(u_printFoldVis, 1.0);
    float crack = smoothstep(0.5, 0.78, anFbm(P.m / 6.0, vec2(1.0), 911.0));
    cov *= 1.0 - u_inkWear * wearSignal * (0.75 + 0.25 * crack);
    cov *= 1.0 - u_inkCrack * wearSignal * crack * 0.7;
    float scuff = smoothstep(0.66, 0.95, anFbm(P.m * vec2(1.0 / 90.0, 1.0 / 55.0), vec2(1.0), 921.0));
    cov *= 1.0 - u_imperfections * 0.1 * scuff;
    cov = clamp(cov, 0.0, 1.0);

    // (7) ink model: transmissive on light stock, opaque on dark stock
    float floorR = mix(0.07, 0.0035, clamp(u_blackDensity, 0.0, 1.0)) * (1.0 + u_inkAbsorption * 0.5);
    vec3 inkRefl = pow(max(a, vec3(floorR)), vec3(thickness));
    vec3 transmissive = mix(paperLin, paperLin * inkRefl, cov);
    transmissive = mix(transmissive, mix(paperLin, inkRefl * paperLum, cov), u_colourFidelity * 0.5);

    float lightness = max(a.r, max(a.g, a.b));
    float opaqueCover = cov * clamp(thickness, 0.0, 1.0) * mix(smoothstep(0.012, 0.3, lightness), 1.0, u_underbase);
    vec3 opaqueInk = mix(a, vec3(0.9) * max(a, vec3(floorR)), u_underbase);
    vec3 opaque = mix(paperLin, opaqueInk * (1.0 - P.occlusion), opaqueCover);

    float lightStock = smoothstep(0.16, 0.45, paperLum);
    a = mix(opaque, transmissive, lightStock);
  }

  // (8) surface lighting from the same normal that shaped the paper
  vec2 slope = P.micro + P.fold * u_printFoldVis;
  vec3 normal = normalize(vec3(-slope, 1.0));
  float lit = dot(normal, P.L) / P.L.z;
  float shade = 1.0 + (lit - 1.0) * u_lightIntensity + P.cockleShade;
  vec3 printed = a * shade;
  // a faint lift so relief still reads on dark stock; light stock keeps its blacks untouched
  printed += (shade - 1.0) * 0.05 * (1.0 - smoothstep(0.0, 0.18, printLuma(printed))) * (1.0 - smoothstep(0.16, 0.45, paperLum));

  // master intensity: 0 shows the original artwork on a plain sheet
  printed = mix(original, printed, clamp(u_printIntensity, 0.0, 1.0));

  // (10) scan
  vec2 pixel = uv * uFullResolution;
  if (u_scanOn > 0.5) {
    printed *= exp2(u_scanExposure);
    printed *= vec3(1.0 + 0.05 * u_scanCast, 1.0, 1.0 - 0.06 * u_scanCast);
    float illum = 1.0 + u_scanIllum * (0.07 * dot(uv - 0.5, vec2(0.7, -0.5)) + 0.04 * (anFbm(uv * vec2(aspect, 1.0) * 1.1 + 4.0, vec2(1.0), 931.0) - 0.5));
    printed *= illum;
    vec2 edge = min(uv, 1.0 - uv) * vec2(aspect, 1.0);
    printed *= 1.0 - u_scanEdge * 0.16 * exp(-min(edge.x, edge.y) / 0.045);
    printed *= 1.0 + u_scanStreak * 0.014 * (anNoise(vec2(P.m.y / 1.4, P.m.x / 520.0), 941.0) - 0.5) * 2.0;
  }
  vec3 col = linearToSrgb(max(printed, vec3(0.0)));
  if (u_scanOn > 0.5 && u_scanGrain > 0.001) {
    float cell = 0.85;
    float g = (anNoise(P.m / cell, 951.0) - 0.5) * 0.7 + (anNoise(P.m / (cell * 2.4), 953.0) - 0.5) * 0.5;
    col += g * u_scanGrain * 0.045 * (0.4 + 0.6 * printLuma(col));
  }
  col += (anHash(floor(pixel), 803.0) - 0.5) * (1.0 / 255.0);
  return vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;
