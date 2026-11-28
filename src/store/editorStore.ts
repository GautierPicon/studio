import { create } from 'zustand';
import { isPaperLayer } from '../core/export/exportArtwork';
import { createDefaultParams, GENERATOR_BY_ID, mergePreset } from '../core/generators';
import type { PrintFinish } from '../core/print/printFinish';
import { createRng, randomSeed, stableSeed } from '../core/random/prng';
import type { EditorSection, GeneratorId, ParameterValues, PresetDefinition, DesignLayer } from '../types/design';

export type RandomizeScope = 'all' | EditorSection;
export type SidebarPanel = 'generators' | 'presets' | 'layers' | 'saved';

interface Snapshot {
  generator: GeneratorId;
  seed: number;
  params: ParameterValues;
  width: number;
  height: number;
  layers: DesignLayer[];
  /** Non-destructive Print Finish; null or absent = off. Part of the snapshot, so it is undoable. */
  printFinish?: PrintFinish | null;
}

interface EditorState extends Snapshot {
  designName: string;
  sidebarPanel: SidebarPanel;
  selectedLayerId: string;
  locks: string[];
  zoom: number;
  savedDesignIds: string[];
  past: Snapshot[];
  future: Snapshot[];
  setGenerator: (id: GeneratorId) => void;
  applyPreset: (preset: PresetDefinition) => void;
  setParam: (key: string, value: number | string | boolean) => void;
  setParams: (values: Partial<ParameterValues>, history?: boolean) => void;
  randomize: (scope: RandomizeScope) => void;
  applyVariation: (seed: number, params: ParameterValues) => void;
  setSeed: (seed: number) => void;
  setCanvasSize: (width: number, height: number, scaleLayers?: boolean) => void;
  setSidebarPanel: (panel: SidebarPanel) => void;
  setZoom: (zoom: number) => void;
  addLayer: (kind: DesignLayer['kind'], source?: string) => void;
  setPaperBackground: (presetId: string | null) => void;
  setPrintFinish: (next: PrintFinish | null, history?: boolean) => void;
  addTemplate: (template: 'release' | 'milestone' | 'sneak-peek') => void;
  updateLayer: (id: string, values: Partial<DesignLayer>, history?: boolean) => void;
  beginEdit: () => void;
  selectLayer: (id: string) => void;
  moveLayer: (id: string, direction: -1 | 1) => void;
  deleteLayer: (id: string) => void;
  duplicateLayer: (id: string) => void;
  toggleLock: (key: string) => void;
  undo: () => void;
  redo: () => void;
  loadSnapshot: (snapshot: Snapshot, designName?: string) => void;
  setDesignName: (name: string) => void;
  setSavedDesignIds: (ids: string[]) => void;
}

function cloneSnapshot(state: Snapshot): Snapshot {
  return {
    generator: state.generator,
    seed: state.seed,
    params: { ...state.params },
    width: state.width,
    height: state.height,
    layers: state.layers.map((layer) => ({ ...layer })),
    printFinish: state.printFinish ? { ...state.printFinish } : null,
  };
}

const initialLayer: DesignLayer = {
  id: 'layer-artwork', name: 'Midnight · Blue Hour', kind: 'artwork', visible: true, locked: false,
  opacity: 1, blendMode: 'normal', x: 0.5, y: 0.5, scale: 1, rotation: 0,
};

const initial: Snapshot = {
  generator: 'midnight', seed: 72631, params: mergePreset(GENERATOR_BY_ID.midnight.presets[0]), width: 1600, height: 1600,
  layers: [initialLayer],
  printFinish: null,
};

function id(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `layer-${Date.now().toString(36)}`;
}

function roundToStep(value: number, step: number): number {
  const places = step.toString().includes('.') ? step.toString().split('.')[1].length : 0;
  return Number((Math.round(value / step) * step).toFixed(places));
}

export const useEditorStore = create<EditorState>((set, get) => {
  const commit = (patch: Partial<Snapshot>) => set((state) => ({ ...patch, past: [...state.past, cloneSnapshot(state)].slice(-80), future: [] }));
  return {
    ...initial,
    designName: 'Untitled study',
    sidebarPanel: 'generators',
    selectedLayerId: initialLayer.id,
    locks: [],
    zoom: 1,
    savedDesignIds: [],
    past: [],
    future: [],
    setGenerator: (generator) => {
      const layerName = `${GENERATOR_BY_ID[generator].name} · Artwork`;
      const layers = get().layers.map((layer) => layer.kind === 'artwork' ? { ...layer, name: layerName } : layer);
      commit({ generator, seed: randomSeed(), params: createDefaultParams(generator), layers });
    },
    applyPreset: (preset) => {
      const layerName = `${preset.name}`;
      const layers = get().layers.map((layer) => layer.kind === 'artwork' ? { ...layer, name: layerName } : layer);
      commit({ generator: preset.generator, seed: preset.seed, params: mergePreset(preset), layers });
    },
    setParam: (key, value) => commit({ params: { ...get().params, [key]: value } }),
    setParams: (values, history = true) => {
      const defined = Object.fromEntries(Object.entries(values).filter((entry): entry is [string, NonNullable<typeof entry[1]>] => entry[1] !== undefined));
      if (history) commit({ params: { ...get().params, ...defined } });
      else set((state) => ({ params: { ...state.params, ...defined } }));
    },
    randomize: (scope) => {
      const state = get();
      const definition = GENERATOR_BY_ID[state.generator];
      const nextSeed = randomSeed();
      const rng = createRng(stableSeed(nextSeed, scope === 'all' ? 0 : definition.parameters.findIndex((parameter) => parameter.section === scope) + 1));
      const next: ParameterValues = { ...state.params };
      if (scope === 'all' || scope === 'Colours') {
        if (!state.locks.includes('palette')) {
          const palette = definition.palettes[Math.floor(rng() * definition.palettes.length)];
          ['background', 'color1', 'color2', 'color3'].forEach((key, index) => { next[key] = palette[index]; });
        }
      }
      for (const parameter of definition.parameters) {
        if (scope !== 'all' && parameter.section !== scope) continue;
        if (state.locks.includes(parameter.id)) continue;
        if (parameter.kind === 'select' && parameter.options?.length) {
          const current = parameter.options.indexOf(String(state.params[parameter.id] ?? ''));
          const alternatives = parameter.options.filter((_, index) => index !== current);
          if (alternatives.length) next[parameter.id] = alternatives[Math.floor(rng() * alternatives.length)];
          continue;
        }
        if (parameter.kind !== 'slider' || parameter.min === undefined || parameter.max === undefined) continue;
        const step = parameter.step ?? 0.01;
        const v = parameter.min + rng() * (parameter.max - parameter.min);
        next[parameter.id] = roundToStep(v, step);
      }
      commit({ params: next, seed: nextSeed });
    },
    applyVariation: (seed, params) => commit({ seed, params: { ...params } }),
    setSeed: (seed) => commit({ seed: Math.max(0, Math.floor(seed)) >>> 0 }),
    setCanvasSize: (width, height, scaleLayers = false) => {
      const state = get();
      const nextWidth = Math.max(16, Math.round(width));
      const nextHeight = Math.max(16, Math.round(height));
      const scale = Math.min(nextWidth / state.width, nextHeight / state.height);
      const layers = scaleLayers ? state.layers.map((layer) => ({ ...layer, scale: layer.scale * scale })) : state.layers;
      commit({ width: nextWidth, height: nextHeight, layers });
    },
    setSidebarPanel: (sidebarPanel) => set({ sidebarPanel }),
    setZoom: (zoom) => set({ zoom: Math.max(0.2, Math.min(4, zoom)) }),
    addLayer: (kind, source) => {
      const layer: DesignLayer = {
        id: id(), name: kind === 'text' ? 'New text' : kind === 'solid' ? 'Solid colour' : kind === 'shape' ? 'Circle' : kind === 'texture' ? 'Texture' : kind === 'logo' ? 'Logo' : kind === 'image' ? 'Image' : 'Artwork',
        kind, visible: true, locked: false, opacity: 1, blendMode: 'normal', x: 0.5, y: 0.5, scale: 1, rotation: 0,
        ...(kind === 'text' ? { content: 'New text', color: '#f5f3ed', fontFamily: 'Manrope, sans-serif', fontSize: 132, fontWeight: 500, letterSpacing: 0, align: 'center' as CanvasTextAlign } : {}),
        ...(kind === 'solid' ? { color: '#0b1423' } : {}),
        ...(kind === 'shape' ? { color: '#ebe8df' } : {}),
        ...(source ? { source } : {}),
      };
      commit({ layers: [...get().layers, layer] });
      set({ selectedLayerId: layer.id, sidebarPanel: 'layers' });
    },
    setPrintFinish: (printFinish, history = true) => {
      if (history) commit({ printFinish });
      else set({ printFinish });
    },
    setPaperBackground: (presetId) => {
      const layers = get().layers;
      const rest = layers.filter((layer) => !isPaperLayer(layer));
      if (!presetId) {
        // removing the substrate returns artwork to normal blending
        commit({ layers: rest.map((layer) => layer.kind === 'artwork' && (layer.blendMode === 'multiply' || layer.blendMode === 'screen') ? { ...layer, blendMode: 'normal' as const } : layer) });
        return;
      }
      const existing = layers.find((layer) => isPaperLayer(layer));
      const paper: DesignLayer = existing
        ? { ...existing, source: presetId, name: `Paper · ${presetId.replace('paper-', '')}` }
        : { id: id(), name: `Paper · ${presetId.replace('paper-', '')}`, kind: 'texture', visible: true, locked: false, opacity: 1, blendMode: 'normal', x: 0.5, y: 0.5, scale: 1, rotation: 0, source: presetId };
      // ink on light grounds prints into the sheet (multiply); light on dark grounds adds to it (screen)
      const ground = String(get().params.background ?? '#ffffff').replace('#', '');
      const value = Number.parseInt(ground.length === 6 ? ground : 'ffffff', 16);
      const luminance = (0.2126 * (value >> 16 & 255) + 0.7152 * (value >> 8 & 255) + 0.0722 * (value & 255)) / 255;
      const blendMode = luminance < 0.35 ? 'screen' as const : 'multiply' as const;
      commit({ layers: [paper, ...rest.map((layer) => layer.kind === 'artwork' ? { ...layer, blendMode } : layer)] });
    },
    addTemplate: (template) => {
      const textLayer = (name: string, content: string, x: number, y: number, fontSize: number, fontWeight: number, color = '#f5f2eb', letterSpacing = 0): DesignLayer => ({
        id: id(), name, kind: 'text', visible: true, locked: false, opacity: 1, blendMode: 'normal', x, y, scale: 1, rotation: 0,
        content, color, fontFamily: template === 'sneak-peek' && name === 'Feature title' ? 'DM Mono, monospace' : 'Manrope, sans-serif', fontSize, fontWeight, letterSpacing, align: 'center',
      });
      const layers = template === 'release' ? [
        textLayer('Brand', 'Elaris Browser', 0.5, 0.28, 40, 500, '#e2d9c8', 1),
        textLayer('Version', 'v0.1.0-alpha.1', 0.5, 0.49, 130, 600, '#f2eee5', -2),
        textLayer('Release status', 'Private Alpha', 0.5, 0.66, 25, 500, '#d6b076', 2),
        textLayer('Website', 'elarisbrowser.com', 0.5, 0.84, 17, 400, '#b8c0c5', 0.4),
      ] : template === 'milestone' ? [
        textLayer('Brand', 'ELARIS BROWSER', 0.5, 0.3, 22, 600, '#d5c7ad', 3),
        textLayer('Milestone', 'Coming Soon', 0.5, 0.51, 104, 500, '#f1eee7', -1),
        textLayer('Website', 'elarisbrowser.com', 0.5, 0.72, 17, 400, '#c7b690', 0.5),
      ] : [
        textLayer('Feature title', 'Feature name', 0.5, 0.43, 86, 500, '#f5f2eb', -1),
        textLayer('Feature subtitle', 'A first look at what’s next.', 0.5, 0.56, 28, 400, '#d6b076', 0),
        textLayer('Release identifier', 'ELARIS BROWSER  /  PRIVATE ALPHA', 0.5, 0.81, 15, 400, '#b9c0c2', 1.2),
      ];
      commit({ layers: [...get().layers, ...layers] });
      set({ selectedLayerId: layers[1]?.id ?? layers[0]?.id ?? '', sidebarPanel: 'layers' });
    },
    updateLayer: (layerId, values, history = true) => {
      const layers = get().layers.map((layer) => layer.id === layerId ? { ...layer, ...values } : layer);
      if (history) commit({ layers });
      else set({ layers });
    },
    beginEdit: () => set((state) => ({ past: [...state.past, cloneSnapshot(state)].slice(-80), future: [] })),
    selectLayer: (selectedLayerId) => set({ selectedLayerId }),
    moveLayer: (layerId, direction) => {
      const layers = [...get().layers];
      const index = layers.findIndex((layer) => layer.id === layerId);
      const nextIndex = index + direction;
      if (index < 0 || nextIndex < 0 || nextIndex >= layers.length) return;
      [layers[index], layers[nextIndex]] = [layers[nextIndex], layers[index]];
      commit({ layers });
    },
    deleteLayer: (layerId) => {
      const layers = get().layers.filter((layer) => layer.id !== layerId);
      if (!layers.length) return;
      commit({ layers });
      if (get().selectedLayerId === layerId) set({ selectedLayerId: layers[layers.length - 1].id });
    },
    duplicateLayer: (layerId) => {
      const layer = get().layers.find((item) => item.id === layerId);
      if (!layer) return;
      const copy = { ...layer, id: id(), name: `${layer.name} copy`, x: Math.min(0.95, layer.x + 0.025), y: Math.min(0.95, layer.y + 0.025) };
      const layers = [...get().layers];
      layers.splice(layers.indexOf(layer) + 1, 0, copy);
      commit({ layers });
      set({ selectedLayerId: copy.id });
    },
    toggleLock: (key) => set((state) => ({ locks: state.locks.includes(key) ? state.locks.filter((item) => item !== key) : [...state.locks, key] })),
    undo: () => set((state) => {
      const previous = state.past[state.past.length - 1];
      if (!previous) return state;
      return { ...previous, past: state.past.slice(0, -1), future: [cloneSnapshot(state), ...state.future] };
    }),
    redo: () => set((state) => {
      const next = state.future[0];
      if (!next) return state;
      return { ...next, past: [...state.past, cloneSnapshot(state)], future: state.future.slice(1) };
    }),
    loadSnapshot: (snapshot, designName = 'Untitled study') => set({ ...cloneSnapshot(snapshot), designName, past: [], future: [], selectedLayerId: snapshot.layers[snapshot.layers.length - 1]?.id ?? '' }),
    setDesignName: (designName) => set({ designName }),
    setSavedDesignIds: (savedDesignIds) => set({ savedDesignIds }),
  };
});
