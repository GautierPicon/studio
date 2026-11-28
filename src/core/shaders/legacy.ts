/**
 * Legacy (v1) Midnight, Lunar and Solar renderers, kept verbatim so designs saved before the
 * redesign render exactly as they did. Recovered from the pre-redesign build.
 */
export const LEGACY_GLSL = `
vec3 midnight(vec2 uv, vec2 q) {
  float aspect = uFullResolution.x / max(uFullResolution.y, 1.0);
  float seed = seedValue();
  float seedX = seedHash(17.0);
  float seedY = seedHash(41.0);
  vec2 p = rotate2(q, radians(u_angle) + (seedX - 0.5) * 0.3);
  float warpA = fbm(p * vec2(1.25, 1.7) + vec2(seedX * 4.3, seedY * 3.7)) - 0.5;
  float warpB = fbm(p * vec2(2.4, 3.1) + vec2(-seedY * 2.1, seedX * 5.4)) - 0.5;
  float broad = max(u_bandWidth, 0.12);
  float mode = u_compositionMode;
  float limbCurve = mode > 0.5 && mode < 1.5 ? 0.28 + u_curve * 0.42 : u_curve;
  float seedBend = (seedY - 0.5) * 0.34;
  float arc = (0.5 - u_horizon) + (limbCurve + seedBend) * (p.x * p.x / max(aspect * aspect, 0.1) - 0.12) + (seedX - 0.5) * 0.15;
  float phase = (seedX - 0.5) * 1.8;
  float wave = sin(p.x * (1.45 + seedX * 1.7) + phase) * 0.055
    + sin(p.x * (2.6 + seedY * 1.3) - phase * 1.65) * 0.024;
  float organic = (warpA * 0.24 + warpB * 0.075) * u_distortion;
  float centerY = arc + wave + organic;
  float d = p.y - centerY;
  float width = broad * mix(0.82, 0.58, u_diffusion);
  float envelope = 0.26 + 0.74 * exp(-pow((p.x / max(aspect, 0.4) - (seedX - 0.5) * 0.58) * 1.32, 2.0));

  vec3 dark = uPalette[0];
  vec3 shadowBlue = uPalette[1];
  vec3 atmosphere = uPalette[2];
  vec3 highlight = uPalette[3];
  if (mode > 4.5) {
    dark = vec3(dot(dark, vec3(0.2126, 0.7152, 0.0722)));
    shadowBlue = vec3(dot(shadowBlue, vec3(0.2126, 0.7152, 0.0722)));
    atmosphere = vec3(dot(atmosphere, vec3(0.2126, 0.7152, 0.0722)));
    highlight = vec3(dot(highlight, vec3(0.2126, 0.7152, 0.0722)));
  }

  vec3 col = dark;
  float lightField = 0.0;
  float highlightField = 0.0;

  if (mode < 2.0 || mode > 4.5) {
    float above = smoothstep(-width * 0.35, width * 2.8, d);
    float deepFalloff = 1.0 - smoothstep(-width * 3.2, -width * 0.32, d);
    float atmosphericShelf = exp(-pow(abs(d) / max(width * 2.0, 0.24), 1.55));
    float coreBand = exp(-pow(abs(d) / max(width * 0.92, 0.1), 1.8));
    float softHighlight = exp(-pow((d - width * 0.36) / max(width * 0.82, 0.13), 2.0));
    float veil = exp(-pow((d + width * 0.6) / max(width * 3.7, 0.42), 2.0));
    float xAsymmetry = 0.38 + 0.62 * exp(-pow((p.x / max(aspect, 0.5) + 0.25 - seedX * 0.42) * 1.4, 2.0));
    col = mix(dark, shadowBlue, above * 0.46);
    col = mix(col, dark, deepFalloff * 0.7);
    col = mix(col, atmosphere, atmosphericShelf * envelope * u_glow * 0.43);
    col = mix(col, atmosphere, coreBand * envelope * u_glow * 0.72);
    col = mix(col, highlight, softHighlight * xAsymmetry * u_glow * 0.72);
    col = mix(col, shadowBlue, veil * u_diffusion * envelope * 0.18);
    vec2 cloudAt = vec2((seedX - 0.5) * aspect * 0.78, centerY + width * (0.9 + seedY * 0.45));
    vec2 cloudP = p - cloudAt;
    float diffuseCloud = exp(-length(vec2(cloudP.x * 0.72, cloudP.y * 1.08)) / max(width * 2.35, 0.34));
    col = mix(col, highlight, diffuseCloud * u_diffusion * u_glow * 0.19);
    lightField = atmosphericShelf * envelope;
    highlightField = softHighlight * xAsymmetry;
  } else if (mode < 2.5) {
    float side = seedX < 0.5 ? -1.0 : 1.0;
    vec2 leakAt = vec2(side * aspect * 0.48, (seedY - 0.5) * 0.58 + (0.5 - u_horizon) * 0.3);
    vec2 leakP = rotate2(p - leakAt, (seedY - 0.5) * 0.48);
    float plume = exp(-length(vec2(leakP.x * 0.5, leakP.y * 0.82)) / max(broad * 1.22, 0.34));
    float bloom = exp(-length(vec2(leakP.x * 1.0, leakP.y * 1.38)) / max(broad * 0.62, 0.19));
    float spill = exp(-abs(leakP.x) / max(aspect * 0.78, 0.5)) * exp(-abs(leakP.y + leakP.x * 0.2) / max(broad * 1.6, 0.3));
    float veil = exp(-pow(abs(leakP.y + leakP.x * 0.12) / max(broad * 2.9, 0.52), 1.35))
      * exp(-pow(abs(leakP.x) / max(aspect * 0.92, 0.58), 1.7));
    lightField = clamp(plume * 0.72 + spill * 0.2 + veil * 0.18, 0.0, 1.0);
    highlightField = bloom * 0.9;
    col = mix(dark, shadowBlue, plume * 0.36 + veil * 0.08);
    col = mix(col, atmosphere, lightField * 0.76);
    col = mix(col, highlight, highlightField * u_glow * 0.7);
  } else if (mode < 3.5) {
    vec2 fieldAt = vec2((seedX - 0.5) * aspect * 0.76, (0.5 - u_horizon) + (seedY - 0.5) * 0.26);
    vec2 fieldP = p - fieldAt;
    float field = exp(-pow(length(vec2(fieldP.x * 0.82, fieldP.y * 1.12)) / max(broad * 0.8, 0.21), 1.45));
    float halo = exp(-pow(abs(fieldP.y + fieldP.x * 0.18) / max(broad * 1.18, 0.3), 1.45))
      * exp(-pow(abs(fieldP.x) / max(aspect * 0.66, 0.46), 1.7));
    float distantWash = exp(-length(vec2((fieldP.x + aspect * 0.22) * 0.54, (fieldP.y - 0.14) * 0.74)) / max(broad * 1.8, 0.4));
    lightField = clamp(field * 0.9 + halo * 0.32 + distantWash * 0.12, 0.0, 1.0);
    highlightField = exp(-pow(length(fieldP * vec2(1.1, 1.46)) / max(broad * 0.48, 0.16), 1.8)) * 0.9;
    col = mix(dark, shadowBlue, halo * 0.52);
    col = mix(col, atmosphere, lightField * u_glow);
    col = mix(col, highlight, highlightField * u_glow * 0.88);
  } else {
    vec2 centerA = vec2((seedX - 0.55) * aspect * 0.76, (0.5 - u_horizon) + (seedY - 0.5) * 0.4);
    vec2 centerB = vec2((0.52 - seedY) * aspect * 0.86, -centerA.y * 0.62 - 0.1);
    vec2 pa = p - centerA;
    vec2 pb = p - centerB;
    float cloudA = exp(-length(vec2(pa.x * 0.75, pa.y * 1.08)) / max(broad * 0.94, 0.22));
    float cloudB = exp(-length(vec2(pb.x * 0.9, pb.y * 0.96)) / max(broad * 0.82, 0.2));
    float smudge = exp(-pow(abs(p.y - centerY - warpA * 0.11) / max(broad * 1.65, 0.3), 1.3))
      * exp(-pow(abs(p.x - centerA.x * 0.15) / max(aspect * 0.7, 0.5), 1.4));
    float opticalStreak = exp(-pow(abs((p.y - centerB.y) - (p.x - centerB.x) * (0.22 + seedY * 0.2)) / max(broad * 0.56, 0.12), 1.3))
      * exp(-pow(abs(p.x - centerB.x) / max(aspect * 0.58, 0.4), 1.4));
    lightField = clamp(cloudA * 0.7 + cloudB * 0.48 + smudge * 0.22 + opticalStreak * 0.2, 0.0, 1.0);
    highlightField = max(cloudA * 0.72, cloudB * 0.5) * exp(-pow((p.x - centerA.x) / max(aspect * 0.68, 0.42), 2.0));
    col = mix(dark, shadowBlue, max(cloudA, cloudB) * 0.42);
    col = mix(col, atmosphere, lightField * u_glow * 0.9);
    col = mix(col, highlight, highlightField * u_glow * 0.76);
  }

  float asymmetricShade = 1.0 - u_vignette * (0.34 * smoothstep(aspect * 0.22, aspect * 1.12, abs(p.x + 0.17)) + 0.22 * smoothstep(0.2, 0.78, abs(p.y - 0.06)));
  col *= max(asymmetricShade, 0.22);
  float chromaWash = exp(-length(vec2((p.x + aspect * 0.5) * 0.72, (p.y - centerY) * 0.44)) / max(broad * 2.4, 0.3));
  col = mix(col, mix(col, atmosphere, 0.19), chromaWash * u_chromatic * 3.0);
  return col;
}

vec3 lunar(vec2 uv, vec2 q) {
  float angle = radians(u_rotation);
  vec2 qr = rotate2(q, angle);
  float aspect = uFullResolution.x / max(uFullResolution.y, 1.0);
  float mode = u_compositionMode;
  float seed = seedValue();
  float seedX = seedHash(13.0);
  float seedY = seedHash(29.0);
  float seedScale = seedHash(67.0);
  vec2 center = vec2((u_bodyX - 0.5) * aspect, (0.5 - u_bodyY));
  if (mode < 0.5) center = vec2((seedX - 0.5) * 0.25 * aspect, (seedY - 0.5) * 0.2);
  else if (mode > 1.5 && mode < 2.5) center += vec2((seedX < 0.5 ? 1.0 : -1.0) * aspect * 0.18, (seedY - 0.5) * 0.16);
  else if (mode > 2.5 && mode < 3.5) center = vec2((seedX - 0.5) * 0.24 * aspect, (seedY - 0.5) * 0.16);
  else if (mode > 4.5) center = vec2((u_bodyX - 0.5) * aspect * 0.66, (0.5 - u_bodyY) * 0.66);
  float radius = u_bodySize * 0.5 * mix(0.9, 1.1, seedScale);
  if (mode > 1.5 && mode < 2.5) radius = max(radius, 0.39);
  if (mode > 4.5) radius *= 0.72;
  vec2 relative = qr - center;
  float bodyDist = length(relative);
  float edge = max(fwidth(bodyDist) * 1.4, 0.001);
  float bodyMask = 1.0 - smoothstep(radius - edge, radius + edge, bodyDist);
  vec2 lightDirection = normalize(vec2(0.58 + (seedX - 0.5) * 0.4, 0.45 + (seedY - 0.5) * 0.3));
  float terminator = dot(relative / max(radius, 0.001), lightDirection);
  float litSide = smoothstep(-0.018, 0.018, terminator);
  float shadowSide = 1.0 - litSide;
  vec3 moon = mix(uPalette[1], uPalette[2], litSide);
  float surfaceNoise = noise2(relative * 145.0 + seed * 0.0007) - 0.5;
  moon += vec3(surfaceNoise * u_roughness * 0.018);

  vec3 col = uPalette[0];
  if (mode < 0.5) {
    float coronaRadius = radius * 1.16;
    float corona = 1.0 - smoothstep(coronaRadius - edge, coronaRadius + edge, bodyDist);
    col = mix(col, uPalette[3], corona * 0.58);
    vec2 eclipseOffset = vec2((seedX - 0.5) * 0.06, (seedY - 0.5) * 0.04);
    float eclipseDist = length(relative - eclipseOffset);
    float eclipseMask = 1.0 - smoothstep(radius * 0.8 - edge, radius * 0.8 + edge, eclipseDist);
    col = mix(col, uPalette[1], eclipseMask);
  } else {
    col = mix(col, moon, bodyMask);
  }

  float secondBodyMask = 0.0;
  if (mode > 3.5 && mode < 4.5) {
    vec2 secondCenter = center + vec2((seedX < 0.5 ? 1.0 : -1.0) * radius * 0.82, -radius * 0.62);
    vec2 secondRelative = qr - secondCenter;
    float secondDist = length(secondRelative);
    secondBodyMask = 1.0 - smoothstep(radius * 0.51 - edge, radius * 0.51 + edge, secondDist);
    float secondLitSide = smoothstep(-0.018, 0.018, dot(secondRelative / max(radius * 0.51, 0.001), lightDirection));
    col = mix(col, mix(uPalette[1], uPalette[2], secondLitSide), secondBodyMask);
  }

  float orbitInk = 0.0;
  float orbitOuter = radius + 0.045;
  for (int i = 0; i < 12; i++) {
    if (float(i) >= u_orbitCount) break;
    float r = orbitOuter + (float(i) + 1.0) * u_orbitSpacing;
    vec2 ep = relative;
    ep.y /= max(1.0 - u_eccentricity * (0.25 + float(i) * 0.025), 0.58);
    float line = circleLine(ep, vec2(0.0), r, max(u_orbitWidth, 0.0011));
    float angleAt = atan(ep.y, ep.x);
    float dash = step(0.12, noise2(vec2(angleAt * 2.4 + float(i) * 8.0, float(i) * 5.7 + seed * 0.01)));
    orbitInk = max(orbitInk, line * mix(1.0, dash, 0.16));
  }
  float outerRing = circleLine(relative, vec2(0.0), radius * 1.08, 0.0014) * u_rings;
  float crossH = (1.0 - smoothstep(0.0011, 0.0023, abs(relative.y))) * (1.0 - smoothstep(radius * 1.9, radius * 1.9 + 0.025, abs(relative.x)));
  float crossV = (1.0 - smoothstep(0.0011, 0.0023, abs(relative.x))) * (1.0 - smoothstep(radius * 1.9, radius * 1.9 + 0.025, abs(relative.y)));
  float tickRadius = length(relative);
  float tickAngle = atan(relative.y, relative.x);
  float tickMark = step(0.94, hash21(vec2(floor((tickAngle + PI) * 34.0), 19.0 + seed * 0.01)));
  float ticks = tickMark * (1.0 - smoothstep(0.002, 0.0045, abs(tickRadius - (radius + 0.18))));
  vec3 ink = uPalette[1];
  float lineOpacity = mode > 4.5 ? 0.42 : 0.78;
  col = mix(col, ink, clamp((orbitInk * 0.76 + outerRing * 0.72 + (crossH + crossV) * 0.22 + ticks * 0.64) * u_inkCoverage * lineOpacity, 0.0, 0.95));
  float cell = max(u_dotSize * 175.0, 24.0);
  vec2 grid = qr * cell;
  vec2 local = fract(grid) - 0.5;
  float dotRadius = mix(0.06, 0.45, clamp(shadowSide * u_halftone, 0.0, 1.0));
  float dotDistance = length(local);
  float dot = 1.0 - smoothstep(dotRadius, dotRadius + fwidth(dotDistance) * 1.4, dotDistance);
  float halfMask = bodyMask * dot * u_halftone * smoothstep(-0.1, 0.68, -terminator);
  col = mix(col, ink, halfMask * 0.68);
  float paper = (noise2(uv * uFullResolution * 0.72 + seed * 0.003) - 0.5) * u_fibre * 0.012;
  float fibre = (noise2(uv * vec2(uFullResolution.x * 0.32, uFullResolution.y * 0.018) + seed * 0.002) - 0.5) * u_fibre * 0.009;
  vec2 speckCell = floor(uv * vec2(92.0, 107.0));
  vec2 speckLocal = fract(uv * vec2(92.0, 107.0)) - 0.5;
  float fleck = step(0.997, hash21(speckCell + seed)) * (1.0 - smoothstep(0.018, 0.06, length(speckLocal)));
  if (mode > 2.5 && mode < 3.5) col = mix(col, ink, (crossH + crossV) * 0.28);
  col = mix(col, ink, fleck * u_roughness * 0.2);
  col += vec3(paper + fibre);
  return col;
}

vec3 solar(vec2 uv, vec2 q) {
  float aspect = uFullResolution.x / max(uFullResolution.y, 1.0);
  float mode = u_compositionMode;
  float seed = seedValue();
  float seedX = seedHash(23.0);
  float seedY = seedHash(47.0);
  vec2 lightAt = vec2((u_lightX - 0.5) * aspect, 0.5 - u_lightY);
  if (mode < 0.5) lightAt += vec2((seedX - 0.5) * aspect * 0.36, (seedY - 0.5) * 0.28);
  else if (mode > 0.5 && mode < 1.5) lightAt += vec2((seedX - 0.5) * aspect * 0.42, (seedY - 0.5) * 0.36);
  else if (mode > 1.5) lightAt = vec2((seedX - 0.5) * aspect * 0.76, (seedY - 0.5) * 0.65);

  float angle = radians(u_lightDirection + (seedY - 0.5) * 24.0);
  vec2 axis = rotate2(q, angle);
  vec2 lightP = rotate2(q - lightAt, angle * 0.56);
  float cloudA = fbm(q * vec2(1.5, 1.15) + vec2(seedX * 4.6, seedY * 2.7)) - 0.5;
  float cloudB = fbm(q * vec2(2.3, 1.7) + vec2(seedY * 3.1, seedX * 5.8)) - 0.5;
  float warpedHorizon = (0.5 - u_horizon) + cloudA * u_distortion * 0.14 + cloudB * u_distortion * 0.045;
  float bandD = axis.y - warpedHorizon;
  float spread = max(0.12, u_spread * 0.36 + u_blur * 0.075);
  float arcEnvelope = 0.18 + 0.82 * exp(-pow((axis.x / max(aspect, 0.5) - (seedX - 0.5) * 0.56) * 1.4, 2.0));
  float broadBand = exp(-pow(abs(bandD) / max(spread * 1.38, 0.2), 1.35)) * arcEnvelope;
  float risingHaze = exp(-pow((bandD - spread * 0.62) / max(spread * 1.75, 0.3), 2.0)) * arcEnvelope;
  float deepFade = 1.0 - smoothstep(-spread * 2.05, -spread * 0.22, bandD);

  float flare = exp(-pow(length(vec2(lightP.x * 0.86, lightP.y * 1.22)) / max(spread * 0.96, 0.22), 1.65));
  float plume = exp(-pow(abs(lightP.x) / max(aspect * (0.46 + u_streak * 0.35), 0.42), 1.45))
    * exp(-pow(abs(lightP.y + lightP.x * 0.14) / max(spread * (0.78 + u_streak * 0.42), 0.24), 1.55));
  float warmPool = exp(-pow(length(vec2((lightP.x + aspect * 0.15) * 0.7, (lightP.y - spread * 0.72) * 0.96)) / max(spread * 1.14, 0.27), 1.45));
  float hotCore = exp(-pow(length(vec2(lightP.x * 1.05, lightP.y * 1.35)) / max(spread * 0.48, 0.14), 2.0));

  vec3 col = uPalette[0];
  col = mix(col, uPalette[1], clamp(broadBand * 0.36 + warmPool * 0.46, 0.0, 0.68));
  col = mix(col, uPalette[2], clamp(plume * 0.42 + flare * 0.54 + risingHaze * 0.18, 0.0, 0.78));
  col = mix(col, uPalette[3], clamp(hotCore * u_glow * 0.62 + plume * u_streak * 0.16, 0.0, 0.68));
  col = mix(col, uPalette[0], deepFade * (0.42 + 0.26 * (1.0 - flare)));
  float edgeNegative = smoothstep(0.38, 0.88, length(q * vec2(0.82, 1.0)));
  col = mix(col, uPalette[0], edgeNegative * u_vignette * 0.42);
  float coolEdge = exp(-length(vec2((lightP.x - aspect * 0.28) * 0.58, (lightP.y + spread * 0.3) * 0.78)) / max(spread * 2.2, 0.5));
  col = mix(col, uPalette[1], coolEdge * (mode > 0.5 && mode < 1.5 ? 0.24 : 0.12));
  return luminanceMix(col, u_saturation);
}

vec4 legacyMain(vec2 uv, vec2 q, float aspect) {
  vec3 col;
  if (uGenerator == 1) col = lunar(uv, q);
  else if (uGenerator == 2) col = eclipse(uv, q);
  else if (uGenerator == 3) col = solar(uv, q);
  else col = midnight(uv, q);

  float vignette = 1.0 - smoothstep(0.18, 1.3, length((uv - 0.5) * vec2(aspect, 1.0)));
  if (uGenerator == 0) col *= mix(1.0 - u_vignette, 1.0, vignette);
  else if (uGenerator == 3) col *= mix(0.88, 1.0, vignette * 0.86);

  if (uGenerator != 2) {
    vec2 grainPoint = floor(uv * uFullResolution / max(u_grainSize * 1.7, 0.7));
    float fineGrain = (hash21(grainPoint + vec2(1.7, 3.1)) + hash21(grainPoint + vec2(7.2, 11.4))
      + hash21(grainPoint + vec2(18.1, 4.8)) + hash21(grainPoint + vec2(31.6, 22.7))) - 2.0;
    float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
    // Keep grain achromatic and inside the tonal field: black ink and paper highlights
    // stay anchored while the transitional values carry a fine print-like texture.
    float tonalWeight = smoothstep(0.012, 0.13, lum) * (1.0 - smoothstep(0.86, 0.995, lum));
    float grainAmount = fineGrain * u_grain * 0.022 * tonalWeight;
    if (uGenerator == 1) grainAmount *= 0.64;
    col += vec3(grainAmount);
  }

  if (uGenerator == 0 || uGenerator == 3) {
    float sep = uGenerator == 0 ? u_chromatic : u_separation;
    float redNoise = fbm((uv + vec2(sep * 0.03, 0.0)) * 6.0 + seedValue() * 0.0001) - 0.5;
    col.r += redNoise * sep * 0.2;
    col.b -= redNoise * sep * 0.15;
  }

  col = (col - 0.5) * u_contrast + 0.5;
  col *= exp2(u_exposure);
  col = clamp(col, 0.0, 1.0);
  return vec4(col, 1.0);
}
`;
