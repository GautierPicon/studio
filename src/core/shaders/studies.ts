/**
 * Studies: Aurora (curtains of light), Contour (topographic lines) and Mesh (soft colour fields).
 *
 * They return linear HDR like the other analogue-family scenes, so they share the film curve,
 * grain, vignette and tiling behaviour. Every coordinate is a continuous function of `q`, which is
 * what lets the global motion warp and the parameter drift animate them without seams.
 */
export const AURORA_GLSL = `
// ---------- Aurora ----------

vec3 auroraRamp(float e) {
  vec3 c = anLin(uPalette[0]);
  c = mix(c, anLin(uPalette[1]), smoothstep(0.0, 0.35, e));
  c = mix(c, anLin(uPalette[2]), smoothstep(0.2, 0.8, e));
  c = mix(c, anLin(uPalette[3]), smoothstep(0.55, 1.4, e));
  return mix(c, anLin(uHighlight), smoothstep(1.2, 2.6, e));
}

vec3 auroraScene(vec2 q, vec2 uv, float aspect) {
  vec2 p = rotate2(q, radians(u_lightDirection));
  p += anWarp(p * 0.8 + 3.0, 1.0, 601.0) * u_distortion * 0.9;
  float count = floor(u_shapeCount + 0.5);
  float height = 0.08 + 0.2 * u_spread;
  float e = 0.0;
  for (int i = 0; i < 4; i++) {
    float fi = float(i);
    if (fi > count - 0.5) break;
    float yc = (0.5 - u_lightY) + (fi - (count - 1.0) * 0.5) * 0.16 * (0.6 + u_spread);
    float wave = sin(p.x * (1.4 + fi * 0.7) + fi * 2.1 + anHash(vec2(fi, 1.0), 603.0) * 6.28) * 0.1 * u_distortion
               + (anFbm(vec2(p.x * 1.3, fi * 5.0), vec2(1.0), 611.0 + fi) - 0.5) * 0.5 * u_distortion;
    float d = p.y - yc - wave;
    // curtains: a crisp lower hem and a long fade upward
    float hem = smoothstep(-(0.012 + 0.1 * u_softness), 0.0, d);
    float fade = exp(-pow(max(d, 0.0) / height, 1.3));
    float rays = anFbm(vec2(p.x * 9.0 + fi * 13.0, d * 1.2), vec2(1.0), 621.0 + fi);
    float body = hem * fade * mix(1.0, 0.3 + 1.4 * rays, u_streak);
    e += mix(1.0, 0.45, fi / 3.0) * body;
  }
  e *= u_glow * 1.5;
  e += u_diffusion * 0.1 * exp(-abs(p.y - (0.5 - u_lightY)) * 1.8);
  vec3 hdr = auroraRamp(e);
  hdr += anLin(uAccent) * 0.05 * (1.0 - smoothstep(0.0, 0.5, e));
  return max(hdr, vec3(0.0));
}
`;

export const CONTOUR_GLSL = `
// ---------- Contour ----------

vec3 contourScene(vec2 q, vec2 uv, float aspect) {
  vec2 p = q * (0.45 + (1.2 - u_spread) * 0.8);
  p += anWarp(p * 0.6 + 5.0, 1.0, 701.0) * u_distortion * 0.9;
  // two gentle octaves only: contours should read as terrain, not noise
  float h = 0.78 * anFbm(p * 0.9 + 2.0, vec2(1.0), 703.0) + 0.22 * anFbm(p * 2.0 + 13.0, vec2(1.0), 709.0);
  float density = mix(10.0, 64.0, clamp(u_rings, 0.0, 1.0));
  float level = h * density;
  float dist = abs(fract(level) - 0.5);                      // 0.5 at a contour, 0 midway
  float px = max(fwidth(level), 1e-4);
  float weight = mix(0.015, 0.12, clamp(u_orbitWidth * 120.0, 0.0, 1.0));
  float line = 1.0 - smoothstep(weight - px * 0.8, weight + px * 0.8, 0.5 - dist);
  // every fifth contour is heavier, like an index contour on a map
  float isIndex = step(fract(floor(level) / 5.0), 0.01);
  line = clamp(line * (0.7 + 0.5 * isIndex), 0.0, 1.0);
  vec3 fill = anLin(uPalette[0]);
  fill = mix(fill, anLin(uPalette[1]), smoothstep(0.15, 0.5, h) * u_softness);
  fill = mix(fill, anLin(uPalette[2]), smoothstep(0.4, 0.75, h) * u_softness);
  fill = mix(fill, anLin(uPalette[3]), smoothstep(0.65, 0.95, h) * u_softness);
  vec3 ink = anLin(uHighlight);
  vec3 col = mix(fill, ink * (0.7 + 0.8 * u_glow), line);
  col += anLin(uAccent) * line * u_glow * 0.25 * smoothstep(0.5, 0.9, h);
  return max(col, vec3(0.0));
}
`;

export const MESH_GLSL = `
// ---------- Mesh ----------

vec3 meshScene(vec2 q, vec2 uv, float aspect) {
  vec2 p = q + anWarp(q * 0.9 + 9.0, 1.0, 801.0) * u_distortion * 0.8;
  vec2 focus = vec2((u_lightX - 0.5) * aspect, 0.5 - u_lightY);
  float sigma = 0.12 + 0.4 * u_spread;
  float count = floor(u_shapeCount + 0.5);
  vec3 sum = anLin(uPalette[0]) * 0.06;
  float weight = 0.06;
  for (int i = 0; i < 6; i++) {
    float fi = float(i);
    if (fi > count - 0.5) break;
    vec2 centre = vec2((anHash(vec2(fi, 1.0), 811.0) - 0.5) * aspect * 0.95, (anHash(vec2(fi, 2.0), 813.0) - 0.5) * 0.95);
    centre = mix(centre, focus, 0.25 * (1.0 - u_softness));
    vec3 tint = i == 0 ? anLin(uPalette[1]) : i == 1 ? anLin(uPalette[2]) : i == 2 ? anLin(uPalette[3]) : i == 3 ? anLin(uAccent) : i == 4 ? anLin(uPalette[1]) : anLin(uPalette[2]);
    float d2 = dot(p - centre, p - centre);
    float w = exp(-d2 / (sigma * sigma * (0.5 + anHash(vec2(fi, 3.0), 815.0))));
    sum += tint * w;
    weight += w;
  }
  vec3 col = sum / max(weight, 1e-4);
  // a soft light pooling at the focus gives the field somewhere to rest the eye
  col += anLin(uHighlight) * u_glow * 0.22 * exp(-dot(p - focus, p - focus) / (sigma * sigma * 1.4));
  return max(col, vec3(0.0));
}
`;

// ---------- Ripple ----------

export const RIPPLE_GLSL = `
vec3 rippleRamp(float e) {
  vec3 c = anLin(uPalette[0]);
  c = mix(c, anLin(uPalette[1]), smoothstep(0.0, 0.4, e));
  c = mix(c, anLin(uPalette[2]), smoothstep(0.3, 0.85, e));
  c = mix(c, anLin(uPalette[3]), smoothstep(0.65, 1.35, e));
  return mix(c, anLin(uHighlight), smoothstep(1.15, 2.2, e));
}

vec3 rippleScene(vec2 q, vec2 uv, float aspect) {
  vec2 p = q + anWarp(q * 0.8 + 4.0, 1.0, 901.0) * u_distortion * 0.45;
  vec2 focus = vec2((u_lightX - 0.5) * aspect, 0.5 - u_lightY);
  float count = floor(u_shapeCount + 0.5);
  float wavelength = mix(0.34, 0.05, clamp(u_rings, 0.0, 1.0));
  float k = 6.2831853 / wavelength;
  // the rings travel outward by exactly two wavelengths per loop, so the loop closes; they stand still when Flow is 0
  float travel = uFlow > 0.0 ? uPhase * 2.0 : 0.0;
  float reach = 0.55 + 2.4 * (1.0 - clamp(u_softness, 0.0, 1.0));
  float h = 0.0;
  float norm = 0.0;
  for (int i = 0; i < 4; i++) {
    float fi = float(i);
    if (fi > count - 0.5) break;
    vec2 c = i == 0 ? focus : vec2((anHash(vec2(fi, 1.0), 903.0) - 0.5) * aspect * 0.9, (anHash(vec2(fi, 2.0), 905.0) - 0.5) * 0.9);
    float r = length(p - c);
    float decay = exp(-r * reach);
    h += sin(k * r - 6.2831853 * travel + fi * 1.7) * decay;
    norm += decay;
  }
  float level = 0.5 + 0.5 * h / max(norm, 0.35);
  float crest = pow(clamp(level, 0.0, 1.0), 3.0);
  float e = level * 0.9 + crest * u_glow * 1.1;
  e *= 0.55 + 0.45 * exp(-length(p - focus) * 0.7);
  vec3 hdr = rippleRamp(e);
  hdr += anLin(uAccent) * 0.05 * (1.0 - level);
  return max(hdr, vec3(0.0));
}
`;

// ---------- Strata ----------

export const STRATA_GLSL = `
vec3 strataScene(vec2 q, vec2 uv, float aspect) {
  vec2 p = rotate2(q, radians(u_lightDirection));
  // two scales of ridge displace the bands, so the layers fold like sediment rather than ruled lines
  float ridge = (anFbm(vec2(p.x * (0.8 + u_spread * 2.0), p.y * 0.35) + 3.0, vec2(1.0), 921.0) - 0.5) * u_distortion * 1.6
              + (anFbm(vec2(p.x * 3.5, p.y * 1.2) + 9.0, vec2(1.0), 923.0) - 0.5) * u_distortion * 0.4;
  float y = (p.y + ridge + 0.5) * mix(5.0, 30.0, clamp(u_rings, 0.0, 1.0));
  float band = floor(y);
  float within = fract(y);
  vec3 c0 = anLin(uPalette[0]);
  vec3 c1 = anLin(uPalette[1]);
  vec3 c2 = anLin(uPalette[2]);
  vec3 c3 = anLin(uPalette[3]);
  vec3 c4 = anLin(uHighlight);
  vec4 stops = vec4(0.25, 0.5, 0.75, 1.0);
  vec3 here = anRamp5(anHash(vec2(band, 3.0), 931.0), c0, c1, c2, c3, c4, stops);
  vec3 above = anRamp5(anHash(vec2(band + 1.0, 3.0), 931.0), c0, c1, c2, c3, c4, stops);
  // each layer fades into the next across its upper edge; softness sets how far
  vec3 col = mix(here, above, smoothstep(1.0 - 0.02 - 0.6 * u_softness, 1.0, within));
  // light falls off down through each layer, and a thin shadow sits where one meets the next
  col *= 1.0 - u_glow * 0.5 * within;
  col *= 1.0 - 0.35 * u_glow * smoothstep(0.06, 0.0, within);
  col += c4 * u_glow * 0.06 * smoothstep(0.9, 1.0, within);
  return max(col, vec3(0.0));
}
`;

// ---------- Halftone ----------

export const HALFTONE_GLSL = `
// Inverse of the film curve the analogue compositor applies, so printed colours land where they were chosen.
vec3 halftoneUnfilm(vec3 c) {
  vec3 k = vec3(1.1, 1.08, 1.04) * 1.125;
  return -log(1.0 - min(c, vec3(0.985))) / k;
}

// One screen: dots on a grid rotated by 'angle', each sized by the field sampled at its own centre.
float halftoneScreen(vec2 p, float angle, float pitch, float index, vec2 focus) {
  vec2 pr = rotate2(p, angle);
  vec2 cell = floor(pr / pitch);
  vec2 centre = (cell + 0.5) * pitch;
  vec2 at = rotate2(centre, -angle);
  float field = anFbm(at * 1.2 + index * 7.0, vec2(1.0), 941.0 + index) + (0.5 - length(at - focus * (0.4 + 0.3 * index))) * 0.5 * (1.0 - u_softness);
  float tone = smoothstep(0.28, 1.05, field + (u_glow - 0.5) * 0.4);
  float radius = sqrt(tone) * pitch * 0.5;
  float d = length(pr - centre);
  float aa = pitch * 0.05;
  return 1.0 - smoothstep(radius - aa, radius + aa, d);
}

vec3 halftoneScene(vec2 q, vec2 uv, float aspect) {
  vec2 p = q + anWarp(q * 0.7 + 6.0, 1.0, 951.0) * u_distortion * 0.35;
  vec2 focus = vec2((u_lightX - 0.5) * aspect, 0.5 - u_lightY);
  float pitch = mix(0.085, 0.016, clamp(u_rings, 0.0, 1.0));
  vec3 paper = anLin(uPalette[0]);
  vec3 ink1 = anLin(uPalette[1]);
  vec3 ink2 = anLin(uPalette[2]);
  vec3 ink3 = anLin(uPalette[3]);
  // inks multiply into a light sheet; on a dark sheet they are opaque light inks instead
  float dark = 1.0 - step(0.25, dot(paper, vec3(0.2126, 0.7152, 0.0722)));
  vec3 col = paper;
  float c1 = halftoneScreen(p, radians(15.0), pitch, 0.0, focus);
  float c2 = halftoneScreen(p, radians(75.0), pitch, 1.0, focus);
  float c3 = halftoneScreen(p, radians(45.0), pitch, 2.0, focus) * 0.85;
  col = mix(col * mix(vec3(1.0), ink1, c1), mix(col, ink1, c1), dark);
  col = mix(col * mix(vec3(1.0), ink2, c2), mix(col, ink2, c2), dark);
  col = mix(col * mix(vec3(1.0), ink3, c3), mix(col, ink3, c3), dark);
  return halftoneUnfilm(max(col, vec3(0.0)));
}
`;
