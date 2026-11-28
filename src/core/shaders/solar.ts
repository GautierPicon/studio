/**
 * Solar: intense abstract colour and exposure.
 *
 * Broad, irregular colour masses flowing through a two-stage optical warp, smeared along one
 * direction with a multi-tap kernel, anchored by a concentrated white-yellow core and cut by dark
 * occluding falloff. Light is accumulated as scalar exposure, then coloured by an emulsion-style
 * ramp (black, rich red, orange, yellow, white) with a faint per-channel offset.
 * Composition is expressive and large-scale; there are no frame-edge or filament effects.
 */
export const SOLAR_GLSL = `
// Overlapping, eased segments rather than abutting ones: neighbouring dyes always blend, so no
// colour boundary ever reads as an outline. Yellow reaches white slowly, over a wide range.
vec3 solarRamp(float e) {
  vec3 c = anLin(uPalette[0]);
  c = mix(c, anLin(uPalette[1]), smoothstep(0.0, 0.5, e));
  c = mix(c, anLin(uPalette[2]), smoothstep(0.25, 1.0, e));
  c = mix(c, anLin(uPalette[3]), smoothstep(0.6, 1.9, e));
  return mix(c, anLin(uHighlight), smoothstep(1.1, 2.7, e));
}

vec3 solarScene(vec2 q, vec2 uv, float aspect) {
  float flow = radians(u_lightDirection);
  vec2 dir = vec2(cos(flow), sin(flow));
  vec2 nrm = vec2(-dir.y, dir.x);

  // Two-stage warp: the second pass bends the first, giving flowing optical fields rather than noise.
  vec2 w1 = anWarp(q, 0.7, 501.0);
  vec2 w2 = anWarp(q + w1 * 1.3, 1.4, 503.0);
  vec2 p = q + (w1 * 0.6 + w2 * 0.24) * u_distortion;

  vec2 anchor = vec2((u_lightX - 0.5) * aspect, 0.5 - u_lightY);
  float scale = max(u_spread, 0.15);
  float smear = u_streak * 0.6;
  float e = 0.0;
  float count = floor(u_shapeCount + 0.5);

  for (int i = 0; i < 5; i++) {
    float fi = float(i);
    if (fi > count - 0.5) break;
    float r1 = anHash(vec2(fi, 1.0), 511.0);
    float r2 = anHash(vec2(fi, 2.0), 513.0);
    float r3 = anHash(vec2(fi, 3.0), 515.0);
    float r4 = anHash(vec2(fi, 4.0), 517.0);
    vec2 centre = anchor + dir * (r1 - 0.3) * 1.1 * scale + nrm * (r2 - 0.5) * 1.1 * scale * (i == 0 ? 0.0 : 1.0);
    vec2 rad = vec2(mix(0.3, 0.7, r3), mix(0.14, 0.36, r4)) * scale * 1.5;
    float weight = i == 0 ? 1.0 : mix(0.85, 0.3, fi / 4.0);
    // irregular, soft-edged boundary: one coherent displacement per mass
    vec2 irregular = anWarp((p - centre) * 1.3 + fi * 3.0, 1.0, 521.0 + fi) * u_softness * 2.4;
    float acc = 0.0;
    float wsum = 0.0;
    for (int t = -2; t <= 2; t++) {
      float ft = float(t);
      vec2 d = p - dir * ft * smear * 0.5 - centre;
      vec2 l = vec2(dot(d, dir), dot(d, nrm)) / rad + irregular;
      float k = exp(-ft * ft * 0.35);
      acc += exp(-pow(length(l), 1.8) * 2.1) * k;
      wsum += k;
    }
    // exposure inside a mass is never even: a slow, flow-stretched mottle modulates it
    float inner = 0.72 + 0.56 * anFbm(vec2(dot(p - centre, dir) * 1.6, dot(p - centre, nrm) * 3.4) + fi * 7.0, vec2(1.0), 561.0 + fi);
    e += weight * acc / wsum * inner;
  }

  // Concentrated highlight: tight core with a tail dragged back along the flow.
  vec2 dc = p - anchor;
  float along = dot(dc, dir);
  float tail = along < 0.0 ? 2.6 + smear * 4.0 : 0.8;
  vec2 lc = vec2(along / (0.2 * scale * tail), dot(dc, nrm) / (0.1 * scale));
  e += exp(-pow(length(lc), 1.5)) * u_glow * 4.4;

  // Dramatic falloff: soft dark masses cut across the field.
  for (int j = 0; j < 2; j++) {
    float fj = float(j);
    float s1 = anHash(vec2(fj, 7.0), 531.0);
    float s2 = anHash(vec2(fj, 8.0), 533.0);
    vec2 centre = anchor + dir * mix(0.25, 0.7, s1) * scale * (fj < 0.5 ? -1.0 : 1.2) + nrm * mix(0.35, 0.7, s2) * scale * (fj < 0.5 ? 1.0 : -1.0);
    vec2 rad = vec2(0.5, 0.26) * scale * 1.5;
    vec2 irregular = anWarp((p - centre) * 1.1 + fj * 9.0, 1.0, 541.0 + fj) * u_softness * 2.0;
    vec2 d = p - centre;
    vec2 l = vec2(dot(d, dir), dot(d, nrm)) / rad + irregular;
    e *= 1.0 - exp(-pow(length(l), 2.0) * 1.2) * u_shadow * 0.97;
  }

  e *= 0.82 + 0.36 * anExposureField(q * vec2(0.9, 1.1), vec2(1.0), 551.0);
  e = pow(max(e, 0.0), 1.25);
  // film-like shoulder: overexposure compresses progressively instead of ending at a threshold
  e = e / (1.0 + max(e - 1.4, 0.0) * 0.22);

  float sep = u_separation * 1.6;
  vec3 hdr = vec3(solarRamp(e * (1.0 + sep)).r, solarRamp(e).g, solarRamp(e * (1.0 - sep)).b);
  // halation: a faint red-orange bloom well outside the brightest regions
  hdr += vec3(1.0, 0.22, 0.05) * sqrt(max(e, 0.0)) * 0.12 * u_diffusion;
  hdr += anLin(uAccent) * 0.06 * (1.0 - smoothstep(0.0, 0.4, e));
  return max(hdr, vec3(0.0));
}
`;
