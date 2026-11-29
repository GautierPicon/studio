import { Minus, Plus } from 'lucide-react';
import { useState } from 'react';
import { useEditorStore } from '../../store/editorStore';
import { IconButton } from '../../ui/primitives';
import { clamp, NumberField, SelectField, SliderField } from '../../ui/fields';
import type { ParameterValues } from '../../types/design';

const MIN_GAP = 0.025;
const TYPES = [{ value: 'linear', label: 'Linear' }, { value: 'radial', label: 'Radial' }, { value: 'angular', label: 'Angular' }];

interface Props {
  params: ParameterValues;
  colorKeys?: string[];
  allowElliptical?: boolean;
  onLive: (patch: ParameterValues) => void;
  onCommit: (patch: ParameterValues) => void;
}

/** Edits stop positions and opacity of the four-stop colour ramp; the colours themselves are the swatches listed below it. */
export function GradientEditor({ params, colorKeys, allowElliptical = false, onLive, onCommit }: Props) {
  const keys = colorKeys ?? ['background', 'color1', 'color2', 'color3'];
  const colours = keys.map((key) => typeof params[key] === 'string' ? params[key] as string : '#000000');
  const [selected, setSelected] = useState(1);
  const count = clamp(Math.round(typeof params.stopCount === 'number' ? params.stopCount : 4), 2, 4);
  const indexes = count === 2 ? [0, 3] : count === 3 ? [0, 1, 3] : [0, 1, 2, 3];
  const active = indexes.includes(selected) ? selected : indexes[0];
  const position = (index: number) => Number(params[`stop${index}`] ?? index / 3);
  const css = `linear-gradient(90deg, ${indexes.map((index) => `${colours[index]} ${Math.round(position(index) * 100)}%`).join(', ')})`;
  const fixed = (index: number) => index === 0 || index === 3;
  const bounds = (index: number) => {
    const order = indexes.indexOf(index);
    return [order > 0 ? position(indexes[order - 1]) + MIN_GAP : 0, order < indexes.length - 1 ? position(indexes[order + 1]) - MIN_GAP : 1] as const;
  };
  const drag = (event: React.PointerEvent<HTMLButtonElement>, index: number) => {
    if (!event.buttons || fixed(index)) return;
    const rect = event.currentTarget.parentElement?.getBoundingClientRect();
    if (!rect) return;
    const [lower, upper] = bounds(index);
    onLive({ [`stop${index}`]: clamp((event.clientX - rect.left) / rect.width, lower, upper) });
  };
  return <div className="gradient">
    <div className="gradient-bar">
      <div className="gradient-track" style={{ background: css }} />
      {indexes.map((index) => <button key={index} type="button" aria-label={`Colour stop ${indexes.indexOf(index) + 1}`} className={`gradient-stop ${active === index ? 'active' : ''}`} style={{ left: `${position(index) * 100}%`, background: colours[index] }}
        onPointerDown={(event) => { setSelected(index); if (!fixed(index)) { useEditorStore.getState().beginEdit(); event.currentTarget.setPointerCapture(event.pointerId); } }} onPointerMove={(event) => drag(event, index)} />)}
    </div>
    <div className="gradient-row">
      <SelectField bare label="Gradient type" value={String(params.gradientType ?? 'linear')} options={allowElliptical ? [...TYPES, { value: 'elliptical', label: 'Elliptical' }] : TYPES} onChange={(value) => onCommit({ gradientType: value })} />
      <NumberField label="Angle" value={Number(params.gradientRotation ?? 90)} min={0} max={360} suffix="°" onChange={(value) => onCommit({ gradientRotation: value })} width={104} />
      <span className="stepper"><IconButton label="Remove stop" size="sm" disabled={count <= 2} onClick={() => { onCommit({ stopCount: count - 1 }); setSelected(0); }}><Minus size={12} /></IconButton><b>{count}</b><IconButton label="Add stop" size="sm" disabled={count >= 4} onClick={() => { onCommit({ stopCount: count + 1 }); setSelected(count === 2 ? 1 : 2); }}><Plus size={12} /></IconButton></span>
    </div>
    {!fixed(active) && <SliderField label="Stop position" value={position(active)} min={bounds(active)[0]} max={bounds(active)[1]} step={0.005} scale={100} suffix="%" onBegin={() => useEditorStore.getState().beginEdit()} onChange={(value) => { if (!fixed(active)) onLive({ [`stop${active}`]: value }); }} />}
    <SliderField label="Stop opacity" value={Number(params[`stopOpacity${active}`] ?? 1)} min={0} max={1} step={0.01} scale={100} suffix="%" onBegin={() => useEditorStore.getState().beginEdit()} onChange={(value) => onLive({ [`stopOpacity${active}`]: value })} />
  </div>;
}
