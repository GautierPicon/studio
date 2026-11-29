import type { BlendMode, DesignLayer, ShapeKind } from '../../types/design';

/** Starting colours for new layers. Everything else about a layer is editable afterwards. */
export const LAYER_DEFAULT_COLOURS = { text: '#f5f3ed', solid: '#0b1423', shape: '#ebe8df' } as const;

export const FONT_OPTIONS = [
  { label: 'Manrope', value: 'Manrope, sans-serif' },
  { label: 'DM Mono', value: 'DM Mono, monospace' },
  { label: 'Helvetica', value: '"Helvetica Neue", Helvetica, Arial, sans-serif' },
  { label: 'Georgia', value: 'Georgia, serif' },
  { label: 'Palatino', value: 'Palatino, "Palatino Linotype", serif' },
  { label: 'Courier', value: '"Courier New", Courier, monospace' },
  { label: 'System', value: 'system-ui, sans-serif' },
] as const;

export const FONT_WEIGHTS = [{ label: 'Light', value: 300 }, { label: 'Regular', value: 400 }, { label: 'Medium', value: 500 }, { label: 'Semibold', value: 600 }, { label: 'Bold', value: 700 }, { label: 'Heavy', value: 800 }] as const;

export const BLEND_MODES: BlendMode[] = ['normal', 'multiply', 'screen', 'overlay', 'soft-light', 'hard-light', 'darken', 'lighten', 'difference'];

export const SHAPES: { id: ShapeKind; label: string }[] = [
  { id: 'circle', label: 'Circle' }, { id: 'square', label: 'Square' }, { id: 'rounded', label: 'Rounded' },
  { id: 'ring', label: 'Ring' }, { id: 'triangle', label: 'Triangle' }, { id: 'line', label: 'Line' },
];

const NAMES: Record<DesignLayer['kind'], string> = {
  text: 'Text', solid: 'Fill', shape: 'Shape', texture: 'Texture', logo: 'Logo', image: 'Image', artwork: 'Artwork', group: 'Group',
};

export function createLayer(id: string, kind: DesignLayer['kind'], source?: string): DesignLayer {
  return {
    id, name: NAMES[kind], kind, visible: true, locked: false, opacity: 1, blendMode: 'normal', x: 0.5, y: 0.5, scale: 1, rotation: 0,
    ...(kind === 'text' ? { content: 'New text', color: LAYER_DEFAULT_COLOURS.text, fontFamily: FONT_OPTIONS[0].value, fontSize: 132, fontWeight: 500, letterSpacing: 0, lineHeight: 1.16, align: 'center' as CanvasTextAlign } : {}),
    ...(kind === 'solid' ? { color: LAYER_DEFAULT_COLOURS.solid } : {}),
    ...(kind === 'shape' ? { color: LAYER_DEFAULT_COLOURS.shape, shape: 'circle' as ShapeKind, size: 0.32, thickness: 0.08 } : {}),
    ...(source ? { source } : {}),
  };
}
