import { useEffect, useRef } from 'react';
import { mergePreset } from '../core/generators';
import { auroraGenerator } from '../core/generators/studies';
import { ArtworkRenderer } from '../core/renderer/renderer';
import type { ParameterValues } from '../types/design';

const MAX_RENDER_SIDE = 1000;

function randomSeed(): number {
  const values = new Uint32Array(1);
  crypto.getRandomValues(values);
  return values[0];
}

function jitter(value: number, amount: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value + (Math.random() * 2 - 1) * amount));
}

function numberField(params: ParameterValues, key: string, fallback: number): number {
  const value = params[key];
  return typeof value === 'number' ? value : fallback;
}

function randomAurora(): { seed: number; params: ParameterValues } {
  const preset = auroraGenerator.presets[Math.floor(Math.random() * auroraGenerator.presets.length)];
  const base = mergePreset(preset);
  return {
    seed: randomSeed(),
    params: {
      ...base,
      lightY: jitter(numberField(base, 'lightY', 0.55), 0.1, 0.2, 0.8),
      lightDirection: jitter(numberField(base, 'lightDirection', 0), 16, -40, 40),
      shapeCount: 2 + Math.floor(Math.random() * 3),
      spread: jitter(numberField(base, 'spread', 0.55), 0.18, 0.1, 1),
      distortion: jitter(numberField(base, 'distortion', 0.55), 0.16, 0, 1),
      glow: jitter(numberField(base, 'glow', 0.85), 0.18, 0.4, 1.3),
      streak: jitter(numberField(base, 'streak', 0.6), 0.2, 0, 1),
    },
  };
}

export default function AuroraBackground() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const { seed, params } = randomAurora();
    let renderer: ArtworkRenderer;
    try {
      renderer = new ArtworkRenderer(canvas);
    } catch (error) {
      console.warn('Aurora background unavailable, using the CSS fallback.', error);
      return;
    }
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const cssWidth = canvas.clientWidth || window.innerWidth;
    const cssHeight = canvas.clientHeight || window.innerHeight;
    const scale = Math.min(1, MAX_RENDER_SIDE / (Math.max(cssWidth, cssHeight) * dpr));
    const width = Math.max(1, Math.round(cssWidth * dpr * scale));
    const height = Math.max(1, Math.round(cssHeight * dpr * scale));
    renderer.render({ generator: 'aurora', params, seed, width, height });
    return () => renderer.dispose();
  }, []);

  return <canvas ref={canvasRef} className="mobile-notice__canvas" aria-hidden="true" />;
}
