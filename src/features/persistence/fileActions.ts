import { GENERATOR_BY_ID, mergePreset } from '../../core/generators';
import { createLayer } from '../../core/layers/layers';
import { useEditorStore } from '../../store/editorStore';
import { toast } from '../../ui/toast';
import { DEFAULT_CANVAS, type DesignDocument } from '../../types/design';
import { validateDesign } from './designs';

type Loadable = Pick<DesignDocument, 'generator' | 'seed' | 'params' | 'width' | 'height' | 'layers' | 'name'> & Partial<Pick<DesignDocument, 'printFinish' | 'animation'>>;

export function loadDocument(doc: Loadable) {
  useEditorStore.getState().loadSnapshot({ generator: doc.generator, seed: doc.seed, params: doc.params, width: doc.width, height: doc.height, layers: doc.layers, printFinish: doc.printFinish ?? null, animation: doc.animation ?? null }, doc.name);
}

export function newDesign() {
  const preset = GENERATOR_BY_ID.midnight.presets[0];
  const layer = { ...createLayer('layer-artwork', 'artwork'), name: preset.name };
  useEditorStore.getState().loadSnapshot({ generator: 'midnight', seed: preset.seed, params: mergePreset(preset), ...DEFAULT_CANVAS, layers: [layer] }, 'Untitled study');
  useEditorStore.getState().setSidebarPanel('create');
  toast('New design');
}

export async function openDesignFile(file: File) {
  try {
    const raw = await file.text();
    let input: unknown;
    try { input = JSON.parse(raw); } catch { toast('That file is not valid JSON.'); return; }
    const result = validateDesign(input);
    if (!result.ok) { toast(result.errors[0] ?? 'This design file is invalid.'); return; }
    loadDocument(result.document);
    toast('Design opened');
  } catch { toast('Could not read that design file.'); }
}
