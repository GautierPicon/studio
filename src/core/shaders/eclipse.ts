/**
 * Eclipse is rendered as four explicit stages: circle coverage, tonal shading,
 * per-disc grain, then ordered opaque compositing. The debug pass uniform can
 * expose each stage without changing the production export path.
 */
export const ECLIPSE_GLSL = `
uniform int uEclipsePass;
uniform int uEclipseTreatment;
uniform vec3 uEclipseHighlight;

float eclipseCircleSdf(vec2 point, vec2 center, float radius) {
  return length(point - center) - radius;
}

float eclipseCircleCoverage(float distanceToEdge) {
  float antialiasWidth = max(fwidth(distanceToEdge), 1.0 / max(uFullResolution.y, 1.0));
  return 1.0 - smoothstep(-antialiasWidth * 0.5, antialiasWidth * 0.5, distanceToEdge);
}

vec3 eclipseGradient(float position) {
  bool expandedRange = uEclipseTreatment == 1 || uEclipseTreatment == 5;
  vec3 darkestInk = uEclipseTreatment == 5 ? vec3(0.0) : (expandedRange ? vec3(0.008) : uPalette[1]);
  vec3 brightestPaper = uEclipseTreatment == 5 ? vec3(0.99) : (expandedRange ? vec3(0.975) : uEclipseHighlight);
  vec3 stop0 = srgbToLinear(mix(darkestInk, uPalette[0], 1.0 - u_stopOpacity0));
  vec3 stop1 = srgbToLinear(mix(uPalette[2], uPalette[0], 1.0 - u_stopOpacity1));
  vec3 stop2 = srgbToLinear(mix(uPalette[3], uPalette[0], 1.0 - u_stopOpacity2));
  vec3 stop3 = srgbToLinear(mix(brightestPaper, uPalette[0], 1.0 - u_stopOpacity3));
  float t = clamp(position, 0.0, 1.0);
  float start;
  float finish;
  vec3 first;
  vec3 second;

  if (u_stopCount < 2.5) {
    start = u_stop0;
    finish = u_stop3;
    first = stop0;
    second = stop3;
  } else if (u_stopCount < 3.5) {
    if (t <= u_stop1) {
      start = u_stop0;
      finish = u_stop1;
      first = stop0;
      second = stop1;
    } else {
      start = u_stop1;
      finish = u_stop3;
      first = stop1;
      second = stop3;
    }
  } else if (t <= u_stop1) {
    start = u_stop0;
    finish = u_stop1;
    first = stop0;
    second = stop1;
  } else if (t <= u_stop2) {
    start = u_stop1;
    finish = u_stop2;
    first = stop1;
    second = stop2;
  } else {
    start = u_stop2;
    finish = u_stop3;
    first = stop2;
    second = stop3;
  }

  float localPosition = clamp((t - start) / max(finish - start, 0.001), 0.0, 1.0);
  return linearToSrgb(mix(first, second, localPosition));
}

float eclipseTonePosition(vec2 point, vec2 center, float radius, float direction, vec2 fieldOffset, float falloffInput) {
  vec2 local = (point - center) / max(radius, 0.001) - fieldOffset;
  vec2 rotated = rotate2(local, radians(-direction));
  float position;

  if (u_gradientType < 0.5) {
    vec2 axis = vec2(cos(radians(direction)), sin(radians(direction)));
    position = dot(local, axis) * 0.5 + 0.5;
  } else if (u_gradientType < 1.5) {
    position = 1.0 - length(local) / 1.52;
  } else if (u_gradientType < 2.5) {
    position = fract(atan(rotated.y, rotated.x) / (2.0 * PI) + 0.5);
  } else {
    vec2 ellipse = rotated * vec2(0.68, 1.18);
    position = 1.0 - length(ellipse) / 1.2;
  }

  float falloff = exp2((0.5 - clamp(falloffInput, 0.0, 1.0)) * 2.0);
  float tonePosition = pow(clamp(position, 0.0, 1.0), falloff);
  if (uEclipseTreatment == 2 || uEclipseTreatment == 5) {
    float eased = tonePosition * tonePosition * (3.0 - 2.0 * tonePosition);
    tonePosition = pow(eased, 1.35);
  }
  return tonePosition;
}

float eclipsePixelHash(vec2 pixelCell, float stream) {
  uvec2 cell = uvec2(max(floor(pixelCell), vec2(0.0)));
  uint hash = cell.x * 0x9e3779b9u;
  hash ^= cell.y * 0x85ebca6bu;
  hash ^= uint(seedValue()) + uint(stream * 4099.0);
  hash ^= hash >> 16u;
  hash *= 0x7feb352du;
  hash ^= hash >> 15u;
  hash *= 0x846ca68bu;
  hash ^= hash >> 16u;
  return float(hash & 0x00ffffffu) / 16777215.0;
}

float eclipseFilmGrain(vec2 pixel, float luminance, float stream, float tonalPosition) {
  float grainScale = max(u_grainSize, 1.0);
  vec2 samplePoint = floor(pixel / grainScale);
  float noise = (eclipsePixelHash(samplePoint, stream) - 0.5) * 1.4;
  float midtoneWeight = smoothstep(0.012, 0.16, luminance) * (1.0 - smoothstep(0.84, 0.995, luminance));
  float transitionWeight = mix(0.42, 1.0, 1.0 - abs(tonalPosition * 2.0 - 1.0));
  float strength = (uEclipseTreatment == 3 || uEclipseTreatment == 5) ? 0.24 : 0.12;
  return noise * u_grain * strength * midtoneWeight * transitionWeight;
}

vec3 eclipseDiscTone(
  vec2 point,
  vec2 center,
  float radius,
  float direction,
  vec2 highlightOffset,
  vec2 pixel,
  float grainStream,
  float toneStart,
  float toneEnd,
  float falloff,
  float intensity,
  bool useInkDensity,
  bool includeGrain
) {
  float rawFieldPosition = eclipseTonePosition(point, center, radius, direction, highlightOffset, falloff);
  float fieldPosition = mix(0.5, rawFieldPosition, clamp(intensity, 0.0, 1.0));
  float tonePosition = mix(toneStart, toneEnd, fieldPosition);
  vec3 tone = eclipseGradient(tonePosition);
  if (includeGrain) {
    float luminance = dot(tone, vec3(0.2126, 0.7152, 0.0722));
    tone = clamp(tone + vec3(eclipseFilmGrain(pixel, luminance, grainStream, fieldPosition)), 0.0, 1.0);
  }
  if (useInkDensity) {
    vec3 linearTone = srgbToLinear(tone);
    float luminance = dot(linearTone, vec3(0.2126, 0.7152, 0.0722));
    float transition = smoothstep(0.035, 0.24, luminance) * (1.0 - smoothstep(0.72, 0.96, luminance));
    float stochasticInk = (eclipsePixelHash(floor(pixel / max(u_grainSize, 1.0)), grainStream + 17.0) - 0.5) * 2.0;
    float opticalDensity = -log(max(luminance, 0.025));
    opticalDensity += stochasticInk * 0.28 * transition;
    float densityLum = exp(-max(opticalDensity, 0.0));
    linearTone *= densityLum / max(luminance, 0.001);
    tone = linearToSrgb(clamp(linearTone, 0.0, 1.0));
  }
  return tone;
}

float eclipseOptionalHalftone(vec2 pixel, float luminance) {
  if (u_halftone <= 0.001) return 0.0;
  float cellSize = max(uFullResolution.y * 0.009, 7.0);
  vec2 screen = rotate2(pixel / cellSize, radians(22.5));
  vec2 local = fract(screen) - 0.5;
  float dotRadius = mix(0.08, 0.44, 1.0 - luminance);
  float distanceToDot = length(local);
  float aa = max(fwidth(distanceToDot), 0.002);
  return (1.0 - smoothstep(dotRadius - aa, dotRadius + aa, distanceToDot)) * u_halftone;
}

vec3 eclipse(vec2 uv, vec2 q) {
  float aspect = uFullResolution.x / max(uFullResolution.y, 1.0);
  float baseRadius = max(u_shapeSize * 0.44, 0.06);
  float offset = baseRadius * mix(0.66, 0.32, clamp(u_overlap, 0.0, 1.0));
  float mode = u_compositionMode;

  // Each circle owns its center, radius and tonal direction. The composition
  // rotation turns their arrangement while preserving mathematically circular edges.
  vec2 center1 = vec2(-baseRadius * 0.28, offset * 0.60);
  vec2 center2 = vec2(baseRadius * 0.28, -offset * 0.96);
  float radius1 = baseRadius;
  float radius2 = baseRadius * 0.92;
  float direction1 = u_gradientDir + u_gradientDirectionOffset1 + u_gradientRotation + u_rotation;
  float secondaryTurn = 180.0;

  if (mode > 0.5 && mode < 1.5) {
    center1 = vec2(-baseRadius * 0.48, baseRadius * 0.08);
    center2 = vec2(baseRadius * 0.25, -baseRadius * 0.14);
    radius2 = baseRadius * 0.72;
    secondaryTurn = 155.0;
  } else if (mode > 1.5 && mode < 2.5) {
    center1 = vec2(-aspect * 0.52, baseRadius * 0.10);
    center2 = vec2(aspect * 0.14, -baseRadius * 0.08);
    radius1 = baseRadius * 1.12;
    radius2 = baseRadius * 0.74;
    secondaryTurn = 95.0;
  } else if (mode > 2.5 && mode < 3.5) {
    center1 = vec2(-baseRadius * 0.70, baseRadius * 0.50);
    center2 = vec2(baseRadius * 0.78, -baseRadius * 0.44);
    radius1 = baseRadius * 0.84;
    radius2 = baseRadius * 0.78;
    secondaryTurn = 135.0;
  } else if (mode > 3.5 && mode < 4.5) {
    center1 = vec2(-baseRadius * 0.48, baseRadius * 0.14);
    center2 = vec2(baseRadius * (0.18 - u_overlap * 0.07), baseRadius * (-0.38 + u_overlap * 0.07));
    radius1 = baseRadius * 0.78;
    radius2 = baseRadius * 0.78;
    secondaryTurn = -95.0;
    if (u_legacyOrbitLayout > 0.5) {
      center2 = vec2(baseRadius * 0.18, -baseRadius * 0.38);
      radius1 = baseRadius * 0.82;
      radius2 = baseRadius * 0.70;
    }
  } else if (mode > 4.5) {
    center1 = vec2(-baseRadius * 0.08, offset * 1.06);
    center2 = vec2(baseRadius * 0.10, -offset * 1.02);
    radius1 = baseRadius * 0.88;
    radius2 = baseRadius * 0.94;
    secondaryTurn = 180.0;
  }

  center1 = rotate2(center1, radians(u_rotation));
  center2 = rotate2(center2, radians(u_rotation));
  vec2 center3 = mix(center1, center2, 0.5) + rotate2(vec2(offset * 0.82, offset * 0.56), radians(u_rotation));
  float radius3 = baseRadius * 0.57;
  float direction3 = u_gradientDir - 90.0 + u_rotation;
  float direction2 = direction1 + secondaryTurn + u_gradientDirectionOffset2;

  float distance1 = eclipseCircleSdf(q, center1, radius1);
  float distance2 = eclipseCircleSdf(q, center2, radius2);
  float distance3 = eclipseCircleSdf(q, center3, radius3);
  float coverage1 = eclipseCircleCoverage(distance1);
  float coverage2 = eclipseCircleCoverage(distance2);
  float coverage3 = eclipseCircleCoverage(distance3);

  vec3 ground = uPalette[0];
  vec3 col = ground;
  if (u_guides > 0.5) {
    float lineDistance = abs(q.x);
    float lineWidth = max(u_guideWidth, 0.00028);
    float lineAntialias = max(fwidth(q.x), 1.0 / max(uFullResolution.x, 1.0));
    float lineCoverage = 1.0 - smoothstep(lineWidth * 0.5, lineWidth * 0.5 + lineAntialias, lineDistance);
    float lineEnd = u_legacyOrbitLayout > 0.5
      ? 1.0
      : 1.0 - smoothstep(0.44 - lineAntialias, 0.44 + lineAntialias, abs(q.y));
    col = mix(col, vec3(0.006), lineCoverage * lineEnd * 0.98);
  }

  bool geometryOnly = uEclipsePass == 0;
  bool includeGrain = uEclipsePass >= 2;
  bool finalPass = uEclipsePass == 3;
  vec2 pixel = floor(uv * uFullResolution);
  float toneStart1 = 0.02;
  float toneEnd1 = 0.78;
  float toneStart2 = 0.12;
  float toneEnd2 = 0.92;
  if (mode < 0.5 || (mode > 4.5 && mode < 5.5)) {
    toneEnd1 = 0.68;
    toneStart2 = 0.18;
    toneEnd2 = 0.86;
  } else if (mode > 1.5 && mode < 2.5) {
    toneEnd1 = 0.86;
    toneEnd2 = 0.98;
  }
  if (uEclipseTreatment == 1 || uEclipseTreatment == 5) {
    toneStart1 = 0.0;
    toneEnd1 = 1.0;
    toneStart2 = 0.0;
    toneEnd2 = 1.0;
  }
  bool useInkDensity = uEclipseTreatment == 4 || uEclipseTreatment == 5;
  float falloff1 = u_gradientFalloff1;
  float falloff2 = u_gradientFalloff2;
  vec3 disc1 = geometryOnly
    ? vec3(0.58)
    : eclipseDiscTone(q, center1, radius1, direction1, vec2(u_gradientPosition1X, u_gradientPosition1Y), pixel, 1.0, toneStart1, toneEnd1, falloff1, u_gradientIntensity1, useInkDensity, includeGrain);
  vec3 disc2 = geometryOnly
    ? vec3(0.10)
    : eclipseDiscTone(q, center2, radius2, direction2, vec2(u_gradientPosition2X, u_gradientPosition2Y), pixel, 2.0, toneStart2, toneEnd2, falloff2, u_gradientIntensity2, useInkDensity, includeGrain);
  vec3 disc3 = geometryOnly
    ? vec3(0.30)
    : eclipseDiscTone(q, center3, radius3, direction3, vec2(0.0), pixel, 3.0, 0.04, 0.8, u_falloff, 1.0, useInkDensity, includeGrain);

  col = mix(col, disc1, coverage1);
  col = mix(col, disc2, coverage2);
  if (u_shapeCount > 2.5) col = mix(col, disc3, coverage3);

  float formCoverage = max(coverage1, coverage2);
  if (u_shapeCount > 2.5) formCoverage = max(formCoverage, coverage3);
  if (finalPass && u_halftone > 0.001) {
    float luminance = dot(col, vec3(0.2126, 0.7152, 0.0722));
    float halftone = eclipseOptionalHalftone(pixel, luminance) * formCoverage;
    col = mix(col, vec3(0.025), halftone * 0.36);
  }
  if (finalPass && u_roughness > 0.001) {
    float printNoise = noise2(pixel * 0.11 + seedValue() * 0.007) - 0.5;
    float luminance = dot(col, vec3(0.2126, 0.7152, 0.0722));
    float printWeight = u_legacyOrbitLayout > 0.5
      ? 1.0
      : smoothstep(0.015, 0.12, luminance) * (1.0 - smoothstep(0.90, 0.995, luminance)) * formCoverage;
    col = clamp(col + vec3(printNoise * u_roughness * 0.018 * printWeight), 0.0, 1.0);
  }
  return col;
}
`;
