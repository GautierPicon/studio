import { Copy, Lock, Trash2, Unlock } from 'lucide-react';
import { BLEND_MODES, FONT_OPTIONS, FONT_WEIGHTS, SHAPES } from '../../core/layers/layers';
import { isPaperLayer } from '../../core/export/exportArtwork';
import { useEditorStore } from '../../store/editorStore';
import { canMoveLayer, DEFAULT_LAYER_MOTION, LAYER_MOTIONS, type LayerMotion, type LayerMotionStyle } from '../../core/animation/layerMotion';
import { ancestorsOf, descendantIds } from '../../core/layers/tree';
import { ColorField, NumberField, Section, Segmented, SelectField, SliderField, SwitchField, TextField } from '../../ui/fields';
import { IconButton } from '../../ui/primitives';
import type { BlendMode, DesignLayer, ShapeKind } from '../../types/design';
import { PaperEditor } from './PaperEditor';

const ALIGN = [{ value: 'left', label: 'Left' }, { value: 'center', label: 'Centre' }, { value: 'right', label: 'Right' }] as const;
const BLEND_OPTIONS = BLEND_MODES.map((mode) => ({ value: mode, label: mode.replace('-', ' ').replace(/^\w/, (letter) => letter.toUpperCase()) }));
const WEIGHT_OPTIONS = FONT_WEIGHTS.map((weight) => ({ value: weight.value, label: weight.label }));

export function LayerInspector({ layer }: { layer: DesignLayer }) {
  const update = useEditorStore((state) => state.updateLayer);
  const duplicate = useEditorStore((state) => state.duplicateLayer);
  const remove = useEditorStore((state) => state.deleteLayer);
  const layerCount = useEditorStore((state) => state.layers.length);
  const begin = () => useEditorStore.getState().beginEdit();
  const live = (values: Partial<DesignLayer>) => update(layer.id, values, false);
  const commit = (values: Partial<DesignLayer>) => update(layer.id, values);
  const paperLayer = isPaperLayer(layer);
  const fonts: { value: string; label: string }[] = [...FONT_OPTIONS];
  if (layer.fontFamily && !fonts.some((font) => font.value === layer.fontFamily)) fonts.push({ value: layer.fontFamily, label: layer.fontFamily.split(',')[0].replace(/["']/g, '') });
  return <>
    <header className="inspector-head">
      <input className="inspector-title-input" aria-label="Layer name" value={layer.name} onChange={(event) => commit({ name: event.target.value })} />
      <span className="inspector-kind">{paperLayer ? 'Paper' : layer.kind}</span>
      <span className="inspector-head-actions">
        <IconButton label={layer.locked ? 'Unlock layer' : 'Lock layer'} size="sm" onClick={() => commit({ locked: !layer.locked })}>{layer.locked ? <Lock size={13} /> : <Unlock size={13} />}</IconButton>
        <IconButton label="Duplicate layer" size="sm" onClick={() => duplicate(layer.id)}><Copy size={13} /></IconButton>
        <IconButton label="Delete layer" size="sm" disabled={layerCount === 1} onClick={() => remove(layer.id)}><Trash2 size={13} /></IconButton>
      </span>
    </header>
    <div className="inspector-scroll">
      {paperLayer ? <PaperEditor layer={layer} /> : <>
        {layer.kind === 'text' && <Section title="Text">
          <TextField multiline label="Text content" value={layer.content ?? ''} onFocus={begin} onChange={(content) => live({ content })} />
          <SelectField label="Typeface" value={layer.fontFamily ?? FONT_OPTIONS[0].value} options={fonts} onChange={(fontFamily) => commit({ fontFamily })} />
          <SelectField label="Weight" value={layer.fontWeight ?? 500} options={WEIGHT_OPTIONS} onChange={(fontWeight) => commit({ fontWeight })} />
          <div className="field-pair"><NumberField label="Size" value={layer.fontSize ?? 120} min={4} max={2000} suffix="px" onChange={(fontSize) => commit({ fontSize })} /><Segmented label="Alignment" value={(layer.align ?? 'center') as 'left' | 'center' | 'right'} options={ALIGN} onChange={(align) => commit({ align })} /></div>
          <SliderField label="Letter spacing" value={layer.letterSpacing ?? 0} min={-20} max={80} step={0.5} suffix="px" onBegin={begin} onChange={(letterSpacing) => live({ letterSpacing })} />
          <SliderField label="Line height" value={layer.lineHeight ?? 1.16} min={0.6} max={2.4} step={0.01} onBegin={begin} onChange={(lineHeight) => live({ lineHeight })} />
          <ColorField label="Colour" value={layer.color ?? '#ffffff'} onBegin={begin} onChange={(color) => live({ color })} onCommit={(color) => commit({ color })} />
        </Section>}
        {layer.kind === 'shape' && <Section title="Shape">
          <SelectField label="Form" value={layer.shape ?? 'circle'} options={SHAPES.map((shape) => ({ value: shape.id, label: shape.label }))} onChange={(shape: ShapeKind) => commit({ shape })} />
          <SliderField label="Size" value={layer.size ?? 0.32} min={0.02} max={1.5} step={0.005} scale={100} suffix="%" onBegin={begin} onChange={(size) => live({ size })} />
          {(layer.shape === 'ring' || layer.shape === 'line') && <SliderField label="Weight" value={layer.thickness ?? 0.08} min={0.005} max={0.5} step={0.005} scale={100} suffix="%" onBegin={begin} onChange={(thickness) => live({ thickness })} />}
          <ColorField label="Colour" value={layer.color ?? '#ffffff'} onBegin={begin} onChange={(color) => live({ color })} onCommit={(color) => commit({ color })} />
        </Section>}
        {layer.kind === 'solid' && <Section title="Fill"><ColorField label="Colour" value={layer.color ?? '#000000'} onBegin={begin} onChange={(color) => live({ color })} onCommit={(color) => commit({ color })} /></Section>}
        {layer.kind !== 'solid' && layer.kind !== 'group' && <TransformSection layer={layer} />}
      </>}
      <AppearanceSection layer={layer} />
      {!paperLayer && <CompositingSection layer={layer} />}
      {canMoveLayer(layer) && <LayerMotionSection layer={layer} />}
    </div>
  </>;
}

export function TransformSection({ layer, defaultOpen = true }: { layer: DesignLayer; defaultOpen?: boolean }) {
  const commit = (values: Partial<DesignLayer>) => useEditorStore.getState().updateLayer(layer.id, values);
  return <Section title="Transform" defaultOpen={defaultOpen}>
    <div className="grid-2">
      <NumberField label="X" value={layer.x * 100} min={0} max={100} suffix="%" onChange={(value) => commit({ x: value / 100 })} />
      <NumberField label="Y" value={layer.y * 100} min={0} max={100} suffix="%" onChange={(value) => commit({ y: value / 100 })} />
      <NumberField label="Scale" value={layer.scale * 100} min={1} max={1000} suffix="%" onChange={(value) => commit({ scale: value / 100 })} />
      <NumberField label="Rotate" value={layer.rotation} min={-360} max={360} suffix="°" onChange={(rotation) => commit({ rotation })} />
    </div>
  </Section>;
}

export function AppearanceSection({ layer, defaultOpen = true }: { layer: DesignLayer; defaultOpen?: boolean }) {
  const store = useEditorStore.getState();
  return <Section title="Appearance" defaultOpen={defaultOpen}>
    <SliderField label="Opacity" value={layer.opacity} min={0} max={1} step={0.01} scale={100} suffix="%" onBegin={() => store.beginEdit()} onChange={(opacity) => useEditorStore.getState().updateLayer(layer.id, { opacity }, false)} />
    <SelectField label="Blend" value={layer.blendMode} options={BLEND_OPTIONS} onChange={(blendMode: BlendMode) => useEditorStore.getState().updateLayer(layer.id, { blendMode })} />
  </Section>;
}

/** Select items can't have an empty value. */
const NO_MASK = 'none';

/** Clipping and masking: how this layer's shape is limited by other layers. */
export function CompositingSection({ layer, defaultOpen = false }: { layer: DesignLayer; defaultOpen?: boolean }) {
  const layers = useEditorStore((state) => state.layers);
  const update = useEditorStore((state) => state.updateLayer);
  // a layer can't be masked by itself, by anything inside it, by a group it sits in, or by a layer already masked by it
  const blocked = new Set([layer.id, ...descendantIds(layers, layer.id), ...ancestorsOf(layers, layer).map((group) => group.id)]);
  const options = [{ value: NO_MASK, label: 'None' }, ...layers.filter((item) => !blocked.has(item.id) && item.maskId !== layer.id && !isPaperLayer(item)).reverse().map((item) => ({ value: item.id, label: item.name }))];
  return <Section title="Clip & mask" defaultOpen={defaultOpen || !!layer.clip || !!layer.maskId}>
    {layer.kind !== 'artwork' && <SwitchField label="Clip to layer below" hint="Show this layer only where the layer beneath it is drawn" checked={!!layer.clip} onChange={(clip) => update(layer.id, { clip })} />}
    <SelectField label="Mask" value={layer.maskId ?? NO_MASK} options={options} onChange={(value: string) => update(layer.id, { maskId: value === NO_MASK ? undefined : value, maskInvert: value === NO_MASK ? undefined : layer.maskInvert })} />
    {layer.maskId && <SwitchField label="Invert mask" hint="Hide the layer where the mask is drawn instead" checked={!!layer.maskInvert} onChange={(maskInvert) => update(layer.id, { maskInvert })} />}
  </Section>;
}

/** Looping movement for one layer. It plays with the artwork's loop in the preview and in GIF / video export. */
export function LayerMotionSection({ layer }: { layer: DesignLayer }) {
  const update = useEditorStore((state) => state.updateLayer);
  const motion = layer.motion ?? { ...DEFAULT_LAYER_MOTION, style: 'none' as LayerMotionStyle };
  const set = (patch: Partial<LayerMotion>, history = true) => update(layer.id, { motion: { ...motion, ...patch } }, history);
  const active = motion.style !== 'none';
  return <Section title="Motion" defaultOpen={active}>
    <SelectField label="Movement" value={motion.style} options={LAYER_MOTIONS.map(({ value, label }) => ({ value, label }))} onChange={(style: LayerMotionStyle) => set({ style, ...(layer.motion ? {} : { amount: DEFAULT_LAYER_MOTION.amount }) })} />
    {active && motion.style !== 'spin' && <SliderField label="Amount" value={motion.amount} min={0} max={1} step={0.01} scale={100} suffix="%" onBegin={() => useEditorStore.getState().beginEdit()} onChange={(amount) => set({ amount }, false)} />}
    {active && <SliderField label="Start offset" value={motion.offset} min={0} max={1} step={0.01} scale={100} suffix="%" onBegin={() => useEditorStore.getState().beginEdit()} onChange={(offset) => set({ offset }, false)} />}
    {active && <p className="field-hint">Press play on the canvas toolbar (or P) to see it. The loop length is shared with the artwork.</p>}
  </Section>;
}
