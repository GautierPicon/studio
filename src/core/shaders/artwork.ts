import { ANALOGUE_COMPOSITOR_GLSL, ANALOGUE_HELPERS_GLSL, HORIZON_GLSL, LEAK_GLSL } from './analogue';
import { ECLIPSE_GLSL } from './eclipse';
import { LEGACY_GLSL } from './legacy';
import { LUNAR_GLSL } from './lunar';
import { MIDNIGHT_GLSL } from './midnight';
import { PAPER_GLSL } from './paper';
import { PRINT_GLSL } from './print';
import { SOLAR_GLSL } from './solar';
import { AURORA_GLSL, CONTOUR_GLSL, HALFTONE_GLSL, MESH_GLSL, RIPPLE_GLSL, STRATA_GLSL } from './studies';

export const VERTEX_SHADER = `#version 300 es
in vec2 aPosition;
out vec2 vUv;
void main() {
  vUv = aPosition * 0.5 + 0.5;
  gl_Position = vec4(aPosition, 0.0, 1.0);
}`;

/**
 * Every generator is its own program: the fragment shader is assembled from only the code that
 * generator needs. One shader holding all of them compiled slowly enough to hang some GPU drivers.
 */
export type ShaderVariant = 'midnight' | 'solar' | 'horizon' | 'leak' | 'aurora' | 'contour' | 'mesh' | 'ripple' | 'strata' | 'halftone' | 'eclipse' | 'lunar' | 'paper' | 'print' | 'legacy';

const COMMON = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;

uniform vec2 uResolution;
uniform vec2 uFullResolution;
uniform vec2 uOrigin;
uniform vec2 uTileSize;
uniform int uGenerator;
uniform int uLegacy;
uniform float uSeed;
uniform float uSeedHigh;
uniform float uPhase;
uniform int uMotionStyle;
uniform float uMotionAmount;
uniform float uFlow;
uniform vec2 uGrainShift;
uniform vec3 uPalette[4];
uniform float u_horizon;
uniform float u_compositionMode;
uniform float u_curve;
uniform float u_angle;
uniform float u_bandWidth;
uniform float u_glow;
uniform float u_diffusion;
uniform float u_distortion;
uniform float u_contrast;
uniform float u_exposure;
uniform float u_grain;
uniform float u_grainSize;
uniform float u_vignette;
uniform float u_chromatic;
uniform float u_gradientType;
uniform float u_gradientRotation;
uniform float u_stopCount;
uniform float u_stop0;
uniform float u_stop1;
uniform float u_stop2;
uniform float u_stop3;
uniform float u_stopOpacity0;
uniform float u_stopOpacity1;
uniform float u_stopOpacity2;
uniform float u_stopOpacity3;
uniform float u_bodySize;
uniform float u_bodyX;
uniform float u_bodyY;
uniform float u_orbitCount;
uniform float u_orbitSpacing;
uniform float u_eccentricity;
uniform float u_orbitWidth;
uniform float u_halftone;
uniform float u_dotSize;
uniform float u_inkCoverage;
uniform float u_roughness;
uniform float u_rings;
uniform float u_rotation;
uniform float u_fibre;
uniform float u_shapeCount;
uniform float u_shapeSize;
uniform float u_overlap;
uniform float u_gradientDir;
uniform float u_gradientDirectionOffset1;
uniform float u_gradientDirectionOffset2;
uniform float u_gradientPosition1X;
uniform float u_gradientPosition1Y;
uniform float u_gradientPosition2X;
uniform float u_gradientPosition2Y;
uniform float u_gradientFalloff1;
uniform float u_gradientFalloff2;
uniform float u_gradientIntensity1;
uniform float u_gradientIntensity2;
uniform float u_falloff;
uniform float u_shadow;
uniform float u_softness;
uniform float u_guides;
uniform float u_guideWidth;
uniform float u_legacyOrbitLayout;
uniform float u_lightX;
uniform float u_lightY;
uniform float u_lightDirection;
uniform float u_spread;
uniform float u_separation;
uniform float u_streak;
uniform float u_blur;
uniform float u_saturation;

const float PI = 3.14159265359;

float seedValue() {
  return mod(uSeed + uSeedHigh * 251.0, 65521.0);
}

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 345.45));
  p += dot(p, p + 34.345 + seedValue() * 0.000013);
  return fract(p.x * p.y);
}

float seedHash(float stream) {
  return fract(sin(seedValue() * 0.000131 + stream * 19.19) * 43758.5453);
}

float noise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x), mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x), f.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 r = mat2(1.6, -1.2, 1.2, 1.6);
  for (int i = 0; i < 4; i++) {
    v += noise2(p) * a;
    p = r * p;
    a *= 0.5;
  }
  return v;
}

float circleLine(vec2 p, vec2 center, float radius, float width) {
  float distanceToLine = abs(length(p - center) - radius);
  return 1.0 - smoothstep(width, width + fwidth(distanceToLine) * 1.7, distanceToLine);
}

vec2 rotate2(vec2 p, float a) {
  float s = sin(a), c = cos(a);
  return mat2(c, -s, s, c) * p;
}

vec3 luminanceMix(vec3 color, float amount) {
  float l = dot(color, vec3(0.2126, 0.7152, 0.0722));
  return mix(vec3(l), color, amount);
}

vec3 srgbToLinear(vec3 color) {
  vec3 low = color / 12.92;
  vec3 high = pow((color + 0.055) / 1.055, vec3(2.4));
  return mix(low, high, step(vec3(0.04045), color));
}

vec3 linearToSrgb(vec3 color) {
  color = max(color, vec3(0.0));
  vec3 low = color * 12.92;
  vec3 high = 1.055 * pow(color, vec3(1.0 / 2.4)) - 0.055;
  return mix(low, high, step(vec3(0.0031308), color));
}

vec3 linearToOklab(vec3 color) {
  vec3 lms = vec3(
    dot(color, vec3(0.4122214708, 0.5363325363, 0.0514459929)),
    dot(color, vec3(0.2119034982, 0.6806995451, 0.1073969566)),
    dot(color, vec3(0.0883024619, 0.2817188376, 0.6299787005))
  );
  lms = pow(max(lms, vec3(0.0)), vec3(1.0 / 3.0));
  return vec3(
    dot(lms, vec3(0.2104542553, 0.7936177850, -0.0040720468)),
    dot(lms, vec3(1.9779984951, -2.4285922050, 0.4505937099)),
    dot(lms, vec3(0.0259040371, 0.7827717662, -0.8086757660))
  );
}

vec3 oklabToLinear(vec3 color) {
  float l = color.x + 0.3963377774 * color.y + 0.2158037573 * color.z;
  float m = color.x - 0.1055613458 * color.y - 0.0638541728 * color.z;
  float s = color.x - 0.0894841775 * color.y - 1.2914855480 * color.z;
  l = l * l * l;
  m = m * m * m;
  s = s * s * s;
  return vec3(
    dot(vec3(l, m, s), vec3(4.0767416621, -3.3077115913, 0.2309699292)),
    dot(vec3(l, m, s), vec3(-1.2684380046, 2.6097574011, -0.3413193965)),
    dot(vec3(l, m, s), vec3(-0.0041960863, -0.7034186147, 1.7076147010))
  );
}

vec3 mixOklab(vec3 first, vec3 second, float amount) {
  vec3 a = linearToOklab(srgbToLinear(first));
  vec3 b = linearToOklab(srgbToLinear(second));
  return linearToSrgb(oklabToLinear(mix(a, b, amount)));
}

float gradientPosition(vec2 uv, vec2 q) {
  float aspect = uFullResolution.x / max(uFullResolution.y, 1.0);
  if (u_gradientType > 1.5) return fract(atan(q.y, q.x) / (2.0 * PI) + 0.5);
  if (u_gradientType > 0.5) return clamp(length(q) / (0.5 * length(vec2(aspect, 1.0))), 0.0, 1.0);
  vec2 direction = vec2(cos(radians(u_gradientRotation)), sin(radians(u_gradientRotation)));
  float range = 0.5 * length(vec2(aspect, 1.0));
  return clamp(dot(q, direction) / max(range, 0.01) + 0.5, 0.0, 1.0);
}

vec3 sampleGradient(float position) {
  float t = clamp(position, 0.0, 1.0);
  vec3 p0 = mix(uPalette[0], uPalette[0], 1.0 - u_stopOpacity0);
  vec3 p1 = mix(uPalette[1], uPalette[0], 1.0 - u_stopOpacity1);
  vec3 p2 = mix(uPalette[2], uPalette[0], 1.0 - u_stopOpacity2);
  vec3 p3 = mix(uPalette[3], uPalette[0], 1.0 - u_stopOpacity3);
  if (u_stopCount < 2.5) return mixOklab(p0, p3, smoothstep(u_stop0, u_stop3, t));
  if (u_stopCount < 3.5) {
    if (t <= u_stop1) return mixOklab(p0, p1, smoothstep(u_stop0, u_stop1, t));
    return mixOklab(p1, p3, smoothstep(u_stop1, u_stop3, t));
  }
  if (t <= u_stop1) return mixOklab(p0, p1, smoothstep(u_stop0, u_stop1, t));
  if (t <= u_stop2) return mixOklab(p1, p2, smoothstep(u_stop1, u_stop2, t));
  return mixOklab(p2, p3, smoothstep(u_stop2, u_stop3, t));
}


// How far each noise octave has travelled round its loop. Every octave moves on a closed path in noise
// space at its own speed and direction, so the field boils and drifts instead of sliding rigidly. The
// offset is zero at phase 0 (frame 0 is the still design) and periodic (the last frame meets the first).
vec2 flowOffset(float k) {
  if (uFlow <= 0.0) return vec2(0.0);
  float t = 6.2831853 * uPhase;
  float a0 = k * 2.1 + 0.7;
  float a = a0 + t * (mod(k, 2.0) < 0.5 ? 1.0 : 2.0) * (mod(k, 3.0) < 1.5 ? 1.0 : -1.0);
  return uFlow * (0.55 - 0.08 * k) * (vec2(cos(a), sin(a)) - vec2(cos(a0), sin(a0)));
}
`;

const MOTION = `
// Slow whole-picture motion. Each term is a difference of sines that is zero at phase 0 and repeats
// once per loop, so frame 0 matches the still design and the last frame flows into the first.
vec2 motionShift(vec2 q) {
  if (uMotionStyle < 0 || uMotionAmount <= 0.0) return q;
  float t = 6.2831853 * uPhase;
  if (uMotionStyle == 0) return q + uMotionAmount * 0.022 * vec2(sin(t + q.y * 3.1) - sin(q.y * 3.1), cos(t + q.x * 2.7) - cos(q.x * 2.7));
  if (uMotionStyle == 1) return q * (1.0 + uMotionAmount * 0.03 * sin(t));
  return rotate2(q, uMotionAmount * 0.04 * sin(t));
}

`;

/** The scene function an analogue-family variant evaluates, and the blocks it is made of. */
const ANALOGUE_SCENES: Partial<Record<ShaderVariant, { blocks: string[]; call: string }>> = {
  midnight: { blocks: [MIDNIGHT_GLSL], call: 'midnightScene(q, uv, aspect)' },
  solar: { blocks: [SOLAR_GLSL], call: 'solarScene(q, uv, aspect)' },
  horizon: { blocks: [HORIZON_GLSL], call: 'horizonScene(q, uv, aspect, 0.0)' },
  leak: { blocks: [LEAK_GLSL], call: 'leakScene(q, uv, aspect)' },
  aurora: { blocks: [AURORA_GLSL], call: 'auroraScene(q, uv, aspect)' },
  contour: { blocks: [CONTOUR_GLSL], call: 'contourScene(q, uv, aspect)' },
  mesh: { blocks: [MESH_GLSL], call: 'meshScene(q, uv, aspect)' },
  ripple: { blocks: [RIPPLE_GLSL], call: 'rippleScene(q, uv, aspect)' },
  strata: { blocks: [STRATA_GLSL], call: 'strataScene(q, uv, aspect)' },
  halftone: { blocks: [HALFTONE_GLSL], call: 'halftoneScene(q, uv, aspect)' },
};

/** Final colour for one variant: which main function runs. */
const MAIN_BODY: Record<Exclude<ShaderVariant, keyof typeof ANALOGUE_SCENES>, string> = {
  legacy: 'outColor = legacyMain(uv, q, aspect);',
  print: 'outColor = printMain(uv, aspect);',
  paper: 'outColor = paperMain(uv, q, aspect);',
  lunar: 'outColor = lunarMain(uv, q, aspect);',
  // Eclipse keeps its own tonal, grain and compositing path.
  eclipse: `vec3 col = eclipse(uv, q);
  col = (col - 0.5) * u_contrast + 0.5;
  col *= exp2(u_exposure);
  outColor = vec4(clamp(col, 0.0, 1.0), 1.0);`,
};

function blocksFor(variant: ShaderVariant): string {
  const scene = ANALOGUE_SCENES[variant];
  if (scene) {
    return [ANALOGUE_HELPERS_GLSL, ...scene.blocks, `vec3 analogueEvaluate(vec2 q, vec2 uv, float aspect) { return ${scene.call}; }`, ANALOGUE_COMPOSITOR_GLSL].join('\n');
  }
  switch (variant) {
    case 'eclipse': return ECLIPSE_GLSL;
    case 'lunar': return [ANALOGUE_HELPERS_GLSL, LUNAR_GLSL].join('\n');
    case 'paper': return [ANALOGUE_HELPERS_GLSL, PAPER_GLSL].join('\n');
    case 'print': return [ANALOGUE_HELPERS_GLSL, PAPER_GLSL, PRINT_GLSL].join('\n');
    default: return [ANALOGUE_HELPERS_GLSL, ECLIPSE_GLSL, LEGACY_GLSL].join('\n');
  }
}

const mainFor = (variant: ShaderVariant): string => (ANALOGUE_SCENES[variant] ? 'outColor = analogueMain(uv, q, aspect);' : MAIN_BODY[variant as keyof typeof MAIN_BODY]);

const cache = new Map<ShaderVariant, string>();

export function fragmentShaderFor(variant: ShaderVariant): string {
  let source = cache.get(variant);
  if (!source) {
    source = `${COMMON}${blocksFor(variant)}

${MOTION}void main() {
  vec2 uv = uOrigin + vec2(vUv.x, 1.0 - vUv.y) * uTileSize;
  float aspect = uFullResolution.x / max(uFullResolution.y, 1.0);
  vec2 q = motionShift((uv - 0.5) * vec2(aspect, -1.0));
  ${mainFor(variant)}
}`;
    cache.set(variant, source);
  }
  return source;
}
