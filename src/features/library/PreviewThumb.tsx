import { useEffect, useRef, useState } from 'react';
import { renderThumbnail } from '../../core/renderer/renderer';
import type { GeneratorId, ParameterValues } from '../../types/design';

interface Props { generator: GeneratorId; seed: number; params: ParameterValues; width?: number; height?: number; className?: string; }

/** Renders a small WebGL preview, only once it scrolls into view. */
export function PreviewThumb({ generator, seed, params, width = 160, height = 120, className = '' }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const element = ref.current;
    if (!element || typeof IntersectionObserver === 'undefined') { setVisible(true); return; }
    const observer = new IntersectionObserver(([entry]) => { if (entry?.isIntersecting) { setVisible(true); observer.disconnect(); } }, { rootMargin: '120px' });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (!visible || !ref.current) return;
    try { renderThumbnail({ generator, seed, params, width, height }, ref.current); }
    catch { /* the main canvas reports WebGL problems */ }
  }, [visible, generator, seed, params, width, height]);
  return <canvas className={`thumb ${className}`} ref={ref} width={width} height={height} aria-hidden="true" />;
}
