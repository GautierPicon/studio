import type { GeneratorId, ParameterValues } from '../../types/design';
import { fragmentShaderFor, VERTEX_SHADER, type ShaderVariant } from '../shaders/artwork';

const UNIFORM_DEFAULTS: Record<string, number> = {
  horizon: 0.5, curve: 0, angle: 0, bandWidth: 0.1, glow: 0.65, diffusion: 0.7, distortion: 0.3,
  contrast: 1, exposure: 0, grain: 0.2, grainSize: 1, vignette: 0.35, chromatic: 0.04, bodySize: 0.2,
  gradientRotation: 90, stopCount: 4, stop0: 0, stop1: 0.33, stop2: 0.67, stop3: 1,
  stopOpacity0: 1, stopOpacity1: 1, stopOpacity2: 1, stopOpacity3: 1,
  bodyX: 0.5, bodyY: 0.5, orbitCount: 6, orbitSpacing: 0.1, eccentricity: 0.15, orbitWidth: 0.002,
  halftone: 0.3, dotSize: 0.32, inkCoverage: 0.75, roughness: 0.35, rings: 0.5, rotation: 0, fibre: 0.25,
  shapeCount: 2, shapeSize: 0.28, overlap: 0.5, gradientDir: 0, gradientDirectionOffset1: 0, gradientDirectionOffset2: 0,
  gradientPosition1X: 0, gradientPosition1Y: 0, gradientPosition2X: 0, gradientPosition2Y: 0,
  gradientFalloff1: 0.54, gradientFalloff2: 0.54, gradientIntensity1: 1, gradientIntensity2: 1,
  falloff: 0.7, legacyOrbitLayout: 0, shadow: 0.6, softness: 0.5,
  guides: 0, guideWidth: 0.0015, lightX: 0.5, lightY: 0.35, lightDirection: 0, spread: 0.7, separation: 0.04,
  streak: 0.45, blur: 0.7, saturation: 0.9,
  coolAccent: 0.5, edgeBurn: 0.3, banding: 0.4, clipping: 0.5, warmth: 0.5, dust: 0.3, gaps: 0.4, halation: 0.4, grainShadow: 1, grainMid: 1, grainHigh: 1, coronaReach: 1, coronaFalloff: 2.2, bleed: 0.4, spotInk: 0,
  fibreDensity: 0.3, fibreSize: 1, fibreVisibility: 0.3, fibreCurl: 0.2, fibreBias: 0, fibreAngle: 0, fibreLight: 0.5, tooth: 0.5, toothScale: 1,
  pulp: 0.3, inclusions: 0, relief: 0.5, cockle: 0.3, lightIntensity: 0.9, foldEnabled: 0, foldPosition: 0.5, foldAngle: 0, foldDepth: 0.5,
  foldSoftness: 0.4, foldCount: 2, foldWear: 0.5, age: 0, yellowing: 0.5, edgeWear: 0.4,
  printMethod: 0, printIntensity: 1, inkDensity: 1, inkAbsorption: 0.3, inkSpread: 0.4, inkVariation: 0.2, blackDensity: 0.8, underbase: 0, maxCoverage: 1,
  inkPooling: 0.3, inkDropout: 0, printSaturation: 1, printContrast: 1, colourFidelity: 0.2, limitedPalette: 0, registration: 0, inkWear: 0, inkCrack: 0,
  imperfections: 0, printDistort: 0.5, stipple: 0, printHalftone: 0, printFoldVis: 1, scanOn: 0, scanExposure: 0, scanSoftness: 0, scanGrain: 0, scanCast: 0,
  scanIllum: 0, scanStreak: 0, scanEdge: 0,
  lighting: 1, foldWander: 1, crumple: 0, crumpleScale: 1, crumpleDensity: 0.5, crumpleSoftness: 0.5, crumpleStress: 0.3,
  ...Object.fromEntries([0, 1, 2, 3].flatMap((index) => ['x', 'y', 'a', 'w', 'l', 'g'].map((key) => [`lk${index}${key}`, key === 'g' ? 0 : 0.5]))),
};

const GENERATOR_INDEX: Record<GeneratorId, number> = { midnight: 0, lunar: 1, eclipse: 2, solar: 3, horizon: 4, leak: 5, 'midnight-v1': 0, 'lunar-v1': 1, 'solar-v1': 3, paper: 6, aurora: 8, contour: 9, mesh: 10, ripple: 11, strata: 12, halftone: 13 };
const COMBINED_ECLIPSE_TREATMENT = 5;
const COMPOSITION_MODES: Record<GeneratorId, string[]> = {
  midnight: ['Atmospheric horizon', 'Curved planetary limb', 'Diffused light leak', 'Off-centre colour field', 'Abstract optical blur', 'Minimal monochromatic atmosphere'],
  lunar: ['Large moon', 'Crescent', 'Eclipse', 'Twin phase'],
  eclipse: ['Overlapping discs', 'Transit', 'Alignment', 'Counterpoint', 'Near Orbit', 'Vertical Datum'],
  solar: [],
  horizon: [],
  leak: [],
  aurora: [],
  contour: [],
  mesh: [],
  ripple: [],
  strata: [],
  halftone: [],
  paper: [],
  'midnight-v1': ['Atmospheric horizon', 'Curved planetary limb', 'Diffused light leak', 'Off-centre colour field', 'Abstract optical blur', 'Minimal monochromatic atmosphere'],
  'lunar-v1': ['Total solar eclipse', 'Offset celestial body', 'Cropped planetary disc', 'Orbital alignment', 'Overlapping celestial bodies', 'Minimal astronomical diagram'],
  'solar-v1': ['Radiant horizon', 'Off-centre flare', 'Chromatic field'],
};

function compileShader(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader {
  const shader = gl.createShader(type);
  if (!shader) throw new Error('Unable to create a WebGL shader.');
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const message = gl.getShaderInfoLog(shader) || 'Unknown shader compilation error.';
    gl.deleteShader(shader);
    throw new Error(message);
  }
  return shader;
}

function parseColor(value: unknown): [number, number, number] {
  if (typeof value !== 'string') return [0, 0, 0];
  const hex = value.replace('#', '').trim();
  const normalized = hex.length === 3 ? hex.split('').map((part) => part + part).join('') : hex;
  const valueNumber = Number.parseInt(normalized, 16);
  if (!Number.isFinite(valueNumber) || normalized.length !== 6) return [0, 0, 0];
  return [(valueNumber >> 16 & 255) / 255, (valueNumber >> 8 & 255) / 255, (valueNumber & 255) / 255];
}

export interface RenderConfig {
  generator: GeneratorId;
  params: ParameterValues;
  seed: number;
  width: number;
  height: number;
  fullWidth?: number;
  fullHeight?: number;
  origin?: [number, number];
  tileSize?: [number, number];
  eclipsePass?: 'geometry' | 'gradient' | 'grain' | 'final';
  eclipseTreatment?: number;
  /** Print Finish pass: sample this flattened composition (set with setArtwork) through the paper in `params`. */
  print?: boolean;
  /** Position in an animation loop, 0 ≤ phase < 1, and how the whole picture moves through it. */
  phase?: number;
  motion?: { style: number; amount: number; flow: number };
  /** Pixel offset applied to film grain so each frame gets fresh grain. */
  grainShift?: [number, number];
}

interface CompiledProgram {
  program: WebGLProgram;
  uniforms: Map<string, WebGLUniformLocation | null>;
}

/** Which program draws this configuration. */
function variantFor(config: RenderConfig): ShaderVariant {
  if (config.print) return 'print';
  if (config.generator.endsWith('-v1')) return 'legacy';
  return config.generator as ShaderVariant;
}

export class ArtworkRenderer {
  readonly gl: WebGL2RenderingContext;
  readonly maxTextureSize: number;
  private positionBuffer: WebGLBuffer;
  private programs = new Map<ShaderVariant, CompiledProgram>();
  private current: CompiledProgram | null = null;
  private artworkTexture: WebGLTexture | null = null;

  constructor(readonly canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
    if (!gl) throw new Error('WebGL 2 is unavailable in this browser. Enable hardware acceleration or try a browser with WebGL 2 support.');
    this.gl = gl;
    this.maxTextureSize = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number;
    const buffer = gl.createBuffer();
    if (!buffer) throw new Error('Unable to allocate the renderer geometry.');
    this.positionBuffer = buffer;
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
  }

  /** Each generator has its own small program, compiled the first time it is drawn and then kept. */
  private use(variant: ShaderVariant): CompiledProgram {
    const { gl } = this;
    let compiled = this.programs.get(variant);
    if (!compiled) {
      const vertex = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
      const fragment = compileShader(gl, gl.FRAGMENT_SHADER, fragmentShaderFor(variant));
      const program = gl.createProgram();
      if (!program) throw new Error('Unable to create the WebGL renderer.');
      gl.attachShader(program, vertex);
      gl.attachShader(program, fragment);
      gl.linkProgram(program);
      gl.deleteShader(vertex);
      gl.deleteShader(fragment);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        const message = gl.getProgramInfoLog(program) || 'Unknown shader link error.';
        gl.deleteProgram(program);
        throw new Error(message);
      }
      compiled = { program, uniforms: new Map() };
      this.programs.set(variant, compiled);
    }
    this.current = compiled;
    gl.useProgram(compiled.program);
    return compiled;
  }

  /** Uploads the flattened composition for Print Finish. Done once per export, not per tile. */
  setArtwork(source: TexImageSource): void {
    const { gl } = this;
    const size = Math.max((source as HTMLCanvasElement).width, (source as HTMLCanvasElement).height);
    if (size > this.maxTextureSize) throw new Error(`Print Finish needs a ${size} px texture but this GPU allows ${this.maxTextureSize} px.`);
    if (!this.artworkTexture) this.artworkTexture = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.artworkTexture);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }

  render(config: RenderConfig): void {
    const { gl } = this;
    const width = Math.max(1, Math.round(config.width));
    const height = Math.max(1, Math.round(config.height));
    if (width > this.maxTextureSize || height > this.maxTextureSize) throw new Error(`This render tile exceeds the GPU limit of ${this.maxTextureSize} px.`);
    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
    }
    gl.viewport(0, 0, width, height);
    const { program } = this.use(variantFor(config));
    gl.bindBuffer(gl.ARRAY_BUFFER, this.positionBuffer);
    const position = gl.getAttribLocation(program, 'aPosition');
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
    const origin = config.origin ?? [0, 0];
    const tileSize = config.tileSize ?? [1, 1];
    this.uniform2f('uResolution', width, height);
    this.uniform2f('uFullResolution', config.fullWidth ?? config.width / tileSize[0], config.fullHeight ?? config.height / tileSize[1]);
    this.uniform2f('uOrigin', origin[0], origin[1]);
    this.uniform2f('uTileSize', tileSize[0], tileSize[1]);
    this.uniform1i('uGenerator', config.print ? 7 : GENERATOR_INDEX[config.generator]);
    if (config.print) {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.artworkTexture);
      this.uniform1i('uArtwork', 0);
      for (const [uniform, key, fallback] of [['uInkA', 'inkA', '#3d5fd6'], ['uInkB', 'inkB', '#ff4fa3']] as const) {
        const location = this.location(uniform);
        if (location) gl.uniform3fv(location, parseColor(config.params[key] ?? fallback));
      }
    }
    this.uniform1f('uPhase', config.phase ?? 0);
    this.uniform1i('uMotionStyle', config.motion?.style ?? -1);
    this.uniform1f('uMotionAmount', config.motion?.amount ?? 0);
    this.uniform1f('uFlow', config.motion?.flow ?? 0);
    this.uniform2f('uGrainShift', config.grainShift?.[0] ?? 0, config.grainShift?.[1] ?? 0);
    this.uniform1i('uLegacy', config.generator.endsWith('-v1') ? 1 : 0);
    const seed = config.seed >>> 0;
    this.uniform1f('uSeed', seed & 0xffff);
    this.uniform1f('uSeedHigh', seed >>> 16);
    const mode = config.params.compositionMode;
    this.uniform1f('u_compositionMode', typeof mode === 'string' ? Math.max(0, COMPOSITION_MODES[config.generator].indexOf(mode)) : 0);
    const gradientTypes: Record<string, number> = { linear: 0, radial: 1, angular: 2, elliptical: 3 };
    this.uniform1f('u_gradientType', typeof config.params.gradientType === 'string' ? gradientTypes[config.params.gradientType] ?? 0 : 0);
    const colors = ['background', 'color1', 'color2', 'color3'].map((key) => parseColor(config.params[key]));
    for (let index = 0; index < 4; index++) {
      const location = this.location(`uPalette[${index}]`);
      if (location) gl.uniform3fv(location, colors[index]);
    }
    const eclipseHighlight = this.location('uEclipseHighlight');
    if (eclipseHighlight) gl.uniform3fv(eclipseHighlight, parseColor(config.params.highlight ?? '#e5e4e0'));
    for (const [uniform, key, fallback] of [['uHighlight', 'highlight', '#ffffff'], ['uAccent', 'accent', '#ffffff']] as const) {
      const location = this.location(uniform);
      if (location) gl.uniform3fv(location, parseColor(config.params[key] ?? fallback));
    }
    const eclipsePass = { geometry: 0, gradient: 1, grain: 2, final: 3 }[config.eclipsePass ?? 'final'];
    this.uniform1i('uEclipsePass', eclipsePass);
    const savedTreatment = config.params.eclipseTreatment;
    this.uniform1i('uEclipseTreatment', config.eclipseTreatment ?? (typeof savedTreatment === 'number' ? savedTreatment : COMBINED_ECLIPSE_TREATMENT));
    for (const [key, fallback] of Object.entries(UNIFORM_DEFAULTS)) {
      const value = config.params[key];
      const number = typeof value === 'boolean' ? Number(value) : typeof value === 'number' ? value : fallback;
      this.uniform1f(`u_${key}`, Number.isFinite(number) ? number : fallback);
    }
    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }

  readPixels(): Uint8ClampedArray {
    const { gl } = this;
    const width = this.canvas.width;
    const height = this.canvas.height;
    const raw = new Uint8Array(width * height * 4);
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, raw);
    const pixels = new Uint8ClampedArray(raw.length);
    const stride = width * 4;
    for (let y = 0; y < height; y++) pixels.set(raw.subarray((height - y - 1) * stride, (height - y) * stride), y * stride);
    return pixels;
  }

  dispose(): void {
    this.programs.forEach(({ program }) => this.gl.deleteProgram(program));
    this.programs.clear();
    this.gl.deleteBuffer(this.positionBuffer);
    if (this.artworkTexture) this.gl.deleteTexture(this.artworkTexture);
  }

  private location(name: string): WebGLUniformLocation | null {
    const current = this.current;
    if (!current) return null;
    if (!current.uniforms.has(name)) current.uniforms.set(name, this.gl.getUniformLocation(current.program, name));
    return current.uniforms.get(name) ?? null;
  }

  private uniform1f(name: string, value: number): void {
    const location = this.location(name);
    if (location) this.gl.uniform1f(location, value);
  }

  private uniform1i(name: string, value: number): void {
    const location = this.location(name);
    if (location) this.gl.uniform1i(location, value);
  }

  private uniform2f(name: string, x: number, y: number): void {
    const location = this.location(name);
    if (location) this.gl.uniform2f(location, x, y);
  }
}

let thumbnailRenderer: ArtworkRenderer | null = null;

export function renderThumbnail(config: Omit<RenderConfig, 'origin' | 'tileSize'>, canvas: HTMLCanvasElement): void {
  if (!thumbnailRenderer) thumbnailRenderer = new ArtworkRenderer(document.createElement('canvas'));
  thumbnailRenderer.render(config);
  const pixels = thumbnailRenderer.readPixels();
  canvas.width = config.width;
  canvas.height = config.height;
  const context = canvas.getContext('2d');
  if (!context) return;
  context.putImageData(new ImageData(pixels, config.width, config.height), 0, 0);
}

export function resetThumbnailRenderer(): void {
  thumbnailRenderer?.dispose();
  thumbnailRenderer = null;
}
