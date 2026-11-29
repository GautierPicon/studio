import { useRef } from 'react';
import { bezierSpec, ease, parseBezier, sampleEasing } from '../../core/animation/easing';

/** Size of one progress unit in the editor, in px, and the margin that keeps the handles from being clipped. */
const UNIT = 130;
const PAD = 14;
/** While a custom curve is being edited the plot keeps a fixed, generous range so it doesn't rescale under the pointer. */
const EDIT_RANGE: [number, number] = [-0.4, 1.4];
const HANDLE_Y: [number, number] = [-1, 2];

/** A small drawing of an easing curve, for pickers and lists. */
export function MiniCurve({ easing, width = 34, height = 22 }: { easing: string; width?: number; height?: number }) {
  const points = sampleEasing(easing, 32);
  const low = Math.min(0, ...points.map(([, v]) => v));
  const high = Math.max(1, ...points.map(([, v]) => v));
  const path = points.map(([t, v], i) => `${i ? 'L' : 'M'}${(2 + t * (width - 4)).toFixed(1)},${(2 + (1 - (v - low) / (high - low)) * (height - 4)).toFixed(1)}`).join(' ');
  return <svg className="mini-curve" width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true"><path d={path} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}

/**
 * The curve drawn large. When the easing is a custom Bézier its two control points can be dragged; for the named
 * curves it is a read-only drawing sized to the curve, with a button that turns it into an editable curve.
 */
export function BezierEditor({ easing, onChange }: { easing: string; onChange: (spec: string) => void }) {
  const svg = useRef<SVGSVGElement>(null);
  const bezier = parseBezier(easing);
  const points = sampleEasing(easing, 64);
  const range: [number, number] = bezier ? EDIT_RANGE : [Math.min(0, Math.floor(Math.min(...points.map(([, v]) => v)) * 10) / 10), Math.max(1, Math.ceil(Math.max(...points.map(([, v]) => v)) * 10) / 10)];
  const toX = (x: number) => PAD + x * UNIT;
  const toY = (y: number) => PAD + (range[1] - y) * UNIT;
  const width = UNIT + PAD * 2;
  const height = (range[1] - range[0]) * UNIT + PAD * 2;
  const path = points.map(([t, v], i) => `${i ? 'L' : 'M'}${toX(t).toFixed(1)},${toY(v).toFixed(1)}`).join(' ');

  const drag = (handle: 0 | 1) => (event: React.PointerEvent<SVGCircleElement>) => {
    if (!bezier) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    const move = (moveEvent: PointerEvent) => {
      const box = svg.current?.getBoundingClientRect();
      if (!box) return;
      const scale = box.width / width;
      const x = Math.max(0, Math.min(1, ((moveEvent.clientX - box.left) / scale - PAD) / UNIT));
      const y = range[1] - ((moveEvent.clientY - box.top) / scale - PAD) / UNIT;
      const next = [...bezier] as [number, number, number, number];
      next[handle * 2] = x;
      next[handle * 2 + 1] = Math.max(HANDLE_Y[0], Math.min(HANDLE_Y[1], y));
      onChange(bezierSpec(...next));
    };
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  return <div className="bezier-editor">
    <svg ref={svg} viewBox={`0 0 ${width} ${height}`} width={width} height={height} role="img" aria-label="Easing curve">
      <rect x={toX(0)} y={toY(1)} width={UNIT} height={UNIT} className="bezier-box" />
      <line x1={toX(0)} y1={toY(0)} x2={toX(1)} y2={toY(1)} className="bezier-diagonal" />
      {bezier && <>
        <line x1={toX(0)} y1={toY(0)} x2={toX(bezier[0])} y2={toY(bezier[1])} className="bezier-arm" />
        <line x1={toX(1)} y1={toY(1)} x2={toX(bezier[2])} y2={toY(bezier[3])} className="bezier-arm" />
      </>}
      <path d={path} className="bezier-curve" />
      {bezier && ([0, 1] as const).map((handle) => <circle key={handle} className="bezier-handle" cx={toX(bezier[handle * 2])} cy={toY(bezier[handle * 2 + 1])} r="6.5" onPointerDown={drag(handle)} />)}
    </svg>
    {!bezier && <button type="button" className="btn bezier-custom" onClick={() => onChange(bezierSpec(0.25, ease(easing, 0.25) * 0.4, 0.75, 1 - (1 - ease(easing, 0.75)) * 0.4))}>Edit as custom curve</button>}
    {bezier && <code className="bezier-spec">{easing}</code>}
  </div>;
}
