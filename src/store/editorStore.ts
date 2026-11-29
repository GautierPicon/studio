import { create } from 'zustand';
import { isPaperLayer } from '../core/export/exportArtwork';
import { createDefaultParams, GENERATOR_BY_ID, mergePreset } from '../core/generators';
import { LAYER_TRACKS, upsertKeyframe, type LayerKeyframes, type LayerTrackId, type Track } from '../core/animation/keyframes';
import { DEFAULT_ANIMATION, type AnimationSettings } from '../core/animation/motion';
import { useView } from '../features/canvas/viewStore';
import type { PrintFinish } from '../core/print/printFinish';
import { createLayer } from '../core/layers/layers';
import { ancestorsOf, withDescendants } from '../core/layers/tree';
import { createRng, randomSeed, stableSeed } from '../core/random/prng';
import type { EditorSection, GeneratorId, ParameterValues, PresetDefinition, DesignLayer } from '../types/design';

export type RandomizeScope = 'all' | EditorSection;
export type SidebarPanel = 'create' | 'layers' | 'library';

interface Snapshot {
  generator: GeneratorId;
  seed: number;
  params: ParameterValues;
  width: number;
  height: number;
  layers: DesignLayer[];
  /** Non-destructive Print Finish; null or absent = off. Part of the snapshot, so it is undoable. */
  printFinish?: PrintFinish | null;
  /** Loop settings for the animated preview and video / GIF export; null until motion is first set up. */
  animation?: AnimationSettings | null;
}

interface EditorState extends Snapshot {
  designName: string;
  sidebarPanel: SidebarPanel;
  /** Primary selection (what the inspector edits). */
  selectedLayerId: string;
  /** Every selected layer, including the primary one. */
  selectedLayerIds: string[];
  locks: string[];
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
  addLayer: (kind: DesignLayer['kind'], source?: string) => void;
  setPaperBackground: (presetId: string | null) => void;
  setPrintFinish: (next: PrintFinish | null, history?: boolean) => void;
  setAnimation: (next: AnimationSettings | null, history?: boolean) => void;
  /** Replaces one keyframed property of a layer; null or an empty track removes it. */
  setLayerTrack: (layerId: string, property: LayerTrackId, track: Track | null, history?: boolean) => void;
  /** Replaces all of a layer's keyframes at once (used by the animate in / out presets and Clear). */
  setLayerKeyframes: (layerId: string, keyframes: LayerKeyframes | undefined, history?: boolean) => void;
  /** Replaces one keyframed generator parameter; null or an empty track removes it. */
  setParamTrack: (paramId: string, track: Track | null, history?: boolean) => void;
  updateLayer: (id: string, values: Partial<DesignLayer>, history?: boolean) => void;
  beginEdit: () => void;
  selectLayer: (id: string) => void;
  setSelection: (ids: string[]) => void;
  toggleSelect: (id: string) => void;
  updateLayers: (patches: Record<string, Partial<DesignLayer>>, history?: boolean) => void;
  deleteLayers: (ids: string[]) => void;
  /** Moves a layer next to another one; `above` puts it in front. */
  reorderLayer: (id: string, targetId: string, above: boolean) => void;
  /** Wraps the layers in a new group placed where the topmost one was. */
  groupLayers: (ids: string[]) => void;
  /** Dissolves a group, handing its children to the group's parent. */
  ungroup: (groupId: string) => void;
  /** Inserts copies of the given layers (new ids, nudged by `offset`) above the current selection and selects them. */
  insertLayers: (layers: DesignLayer[], offset?: number) => void;
  moveLayer: (id: string, direction: -1 | 1) => void;
  deleteLayer: (id: string) => void;
  duplicateLayer: (id: string) => void;
  toggleLock: (key: string) => void;
  undo: () => void;
  redo: () => void;
  loadSnapshot: (snapshot: Snapshot, designName?: string) => void;
  setDesignName: (name: string) => void;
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
    animation: state.animation ? { ...state.animation } : null,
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
  animation: null,
};

/**
 * A value that has keyframes is edited by keyframing it: the change lands as a keyframe at the playhead,
 * and the stored resting value is left alone. Everything else is edited in place.
 */
function keyLayerPatch(layer: DesignLayer, patch: Partial<DesignLayer>, time: number): Partial<DesignLayer> {
  const tracks = layer.keyframes;
  if (!tracks) return patch;
  const next: Partial<DesignLayer> = { ...patch };
  let keyframes: LayerKeyframes | undefined;
  for (const { id } of LAYER_TRACKS) {
    const value = patch[id];
    const track = tracks[id];
    if (typeof value !== 'number' || !track || track.length === 0) continue;
    keyframes ??= { ...tracks };
    keyframes[id] = upsertKeyframe(track, time, value);
    delete next[id];
  }
  return keyframes ? { ...next, keyframes } : next;
}

/** Removes layers and their descendants, and clears masks that pointed at anything removed. */
function withoutLayers(layers: DesignLayer[], ids: string[]): DesignLayer[] {
  const gone = new Set(withDescendants(layers, ids));
  return layers.filter((layer) => !gone.has(layer.id)).map((layer) => (layer.maskId && gone.has(layer.maskId) ? { ...layer, maskId: undefined, maskInvert: undefined } : layer));
}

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
    sidebarPanel: 'create',
    selectedLayerId: initialLayer.id,
    selectedLayerIds: [initialLayer.id],
    locks: [],
    past: [],
    future: [],
    setGenerator: (generator) => {
      const layerName = `${GENERATOR_BY_ID[generator].name} · Artwork`;
      const layers = get().layers.map((layer) => layer.kind === 'artwork' ? { ...layer, name: layerName } : layer);
      // keyframes name this generator's parameters, so they don't carry over to another one
      const { animation } = get();
      const cleared = animation?.tracks ? (({ tracks: _tracks, ...rest }) => rest)(animation) : animation;
      commit({ generator, seed: randomSeed(), params: createDefaultParams(generator), layers, animation: cleared });
    },
    applyPreset: (preset) => {
      const layerName = `${preset.name}`;
      const layers = get().layers.map((layer) => layer.kind === 'artwork' ? { ...layer, name: layerName } : layer);
      commit({ generator: preset.generator, seed: preset.seed, params: mergePreset(preset), layers });
    },
    setParam: (key, value) => commit({ params: { ...get().params, [key]: value } }),
    setParams: (values, history = true) => {
      const defined = Object.fromEntries(Object.entries(values).filter((entry): entry is [string, NonNullable<typeof entry[1]>] => entry[1] !== undefined));
      // keyframed parameters are edited by keyframing them at the playhead
      const animation = get().animation;
      let tracks = animation?.tracks;
      if (tracks) {
        for (const key of Object.keys(defined)) {
          const value = defined[key];
          if (typeof value !== 'number' || !tracks[key]?.length) continue;
          tracks = { ...tracks, [key]: upsertKeyframe(tracks[key], useView.getState().time, value) };
          delete defined[key];
        }
      }
      const keyed = tracks && tracks !== animation?.tracks && animation ? { animation: { ...animation, tracks } } : {};
      if (history) commit({ params: { ...get().params, ...defined }, ...keyed });
      else set((state) => ({ params: { ...state.params, ...defined }, ...keyed }));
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
    addLayer: (kind, source) => {
      const layer = createLayer(id(), kind, source);
      commit({ layers: [...get().layers, layer] });
      set({ selectedLayerId: layer.id, selectedLayerIds: [layer.id], sidebarPanel: 'layers' });
    },
    setPrintFinish: (printFinish, history = true) => {
      if (history) commit({ printFinish });
      else set({ printFinish });
    },
    setAnimation: (animation, history = true) => {
      if (history) commit({ animation });
      else set({ animation });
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
    updateLayer: (layerId, values, history = true) => {
      const time = useView.getState().time;
      const layers = get().layers.map((layer) => layer.id === layerId ? { ...layer, ...keyLayerPatch(layer, values, time) } : layer);
      if (history) commit({ layers });
      else set({ layers });
    },
    beginEdit: () => set((state) => ({ past: [...state.past, cloneSnapshot(state)].slice(-80), future: [] })),
    selectLayer: (selectedLayerId) => set({ selectedLayerId, selectedLayerIds: selectedLayerId ? [selectedLayerId] : [] }),
    setSelection: (ids) => set({ selectedLayerId: ids[ids.length - 1] ?? '', selectedLayerIds: ids }),
    toggleSelect: (layerId) => set((state) => {
      const ids = state.selectedLayerIds.includes(layerId) ? state.selectedLayerIds.filter((item) => item !== layerId) : [...state.selectedLayerIds, layerId];
      return { selectedLayerIds: ids, selectedLayerId: ids[ids.length - 1] ?? '' };
    }),
    updateLayers: (patches, history = true) => {
      const time = useView.getState().time;
      const layers = get().layers.map((layer) => patches[layer.id] ? { ...layer, ...keyLayerPatch(layer, patches[layer.id], time) } : layer);
      if (history) commit({ layers });
      else set({ layers });
    },
    setLayerKeyframes: (layerId, keyframes, history = true) => {
      const empty = !keyframes || Object.values(keyframes).every((track) => !track || track.length === 0);
      const layers = get().layers.map((layer) => (layer.id === layerId ? { ...layer, keyframes: empty ? undefined : keyframes } : layer));
      if (history) commit({ layers });
      else set({ layers });
    },
    setLayerTrack: (layerId, property, track, history = true) => {
      const layer = get().layers.find((item) => item.id === layerId);
      if (!layer) return;
      const keyframes: LayerKeyframes = { ...layer.keyframes };
      if (track && track.length) keyframes[property] = track;
      else delete keyframes[property];
      get().setLayerKeyframes(layerId, keyframes, history);
    },
    setParamTrack: (paramId, track, history = true) => {
      const animation = get().animation ?? DEFAULT_ANIMATION;
      const tracks = { ...animation.tracks };
      if (track && track.length) tracks[paramId] = track;
      else delete tracks[paramId];
      const { tracks: _drop, ...rest } = animation;
      get().setAnimation(Object.keys(tracks).length ? { ...rest, tracks } : rest, history);
    },
    reorderLayer: (layerId, targetId, above) => {
      const moving = get().layers.find((layer) => layer.id === layerId);
      if (!moving || layerId === targetId) return;
      const rest = get().layers.filter((layer) => layer.id !== layerId);
      const index = rest.findIndex((layer) => layer.id === targetId);
      if (index < 0) return;
      const target = rest[index];
      // dropping beside a layer adopts its group; a group can't be dropped into itself
      const parentId = ancestorsOf(get().layers, target).some((group) => group.id === layerId) ? moving.parentId : target.parentId;
      rest.splice(index + (above ? 1 : 0), 0, { ...moving, parentId });
      commit({ layers: rest });
    },
    insertLayers: (source, offset = 0) => {
      if (!source.length) return;
      const layers = get().layers;
      const renamed = new Map(source.map((layer) => [layer.id, id()]));
      const exists = (target?: string) => (target ? layers.some((layer) => layer.id === target) : false);
      // links inside the copied set follow the copies; links to layers that still exist are kept
      const copies = source.map((layer) => ({
        ...layer, id: renamed.get(layer.id)!, x: Math.min(1, layer.x + offset), y: Math.min(1, layer.y + offset),
        parentId: layer.parentId && renamed.has(layer.parentId) ? renamed.get(layer.parentId) : exists(layer.parentId) ? layer.parentId : undefined,
        maskId: layer.maskId && renamed.has(layer.maskId) ? renamed.get(layer.maskId) : exists(layer.maskId) ? layer.maskId : undefined,
      }));
      const anchor = Math.max(-1, ...get().selectedLayerIds.map((selected) => layers.findIndex((layer) => layer.id === selected)));
      const next = [...layers];
      next.splice(anchor < 0 ? next.length : anchor + 1, 0, ...copies);
      commit({ layers: next });
      set({ selectedLayerId: copies[copies.length - 1].id, selectedLayerIds: copies.map((layer) => layer.id), sidebarPanel: 'layers' });
    },
    groupLayers: (ids) => {
      const layers = get().layers;
      const members = layers.filter((layer) => ids.includes(layer.id) && layer.kind !== 'artwork' && !isPaperLayer(layer));
      if (!members.length) return;
      const top = members[members.length - 1];
      const group: DesignLayer = { ...createLayer(id(), 'group'), parentId: top.parentId };
      const memberIds = new Set(members.map((layer) => layer.id));
      // members already inside a selected group stay there; only the outermost ones move into the new group
      const next = layers.flatMap((layer) => {
        if (layer.id === top.id) return [{ ...layer, parentId: group.id }, group];
        if (memberIds.has(layer.id) && !ancestorsOf(layers, layer).some((ancestor) => memberIds.has(ancestor.id))) return [{ ...layer, parentId: group.id }];
        return [layer];
      });
      commit({ layers: next });
      set({ selectedLayerId: group.id, selectedLayerIds: [group.id] });
    },
    ungroup: (groupId) => {
      const layers = get().layers;
      const group = layers.find((layer) => layer.id === groupId && layer.kind === 'group');
      if (!group) return;
      const children = layers.filter((layer) => layer.parentId === groupId);
      commit({ layers: layers.filter((layer) => layer.id !== groupId).map((layer) => (layer.parentId === groupId ? { ...layer, parentId: group.parentId } : layer)) });
      set({ selectedLayerIds: children.map((layer) => layer.id), selectedLayerId: children[children.length - 1]?.id ?? '' });
    },
    deleteLayers: (ids) => {
      const layers = withoutLayers(get().layers, ids);
      if (!layers.length) return;
      commit({ layers });
      set({ selectedLayerId: layers[layers.length - 1].id, selectedLayerIds: [layers[layers.length - 1].id] });
    },
    moveLayer: (layerId, direction) => {
      const layers = [...get().layers];
      const index = layers.findIndex((layer) => layer.id === layerId);
      const nextIndex = index + direction;
      if (index < 0 || nextIndex < 0 || nextIndex >= layers.length) return;
      [layers[index], layers[nextIndex]] = [layers[nextIndex], layers[index]];
      commit({ layers });
    },
    deleteLayer: (layerId) => {
      const layers = withoutLayers(get().layers, [layerId]);
      if (!layers.length) return;
      commit({ layers });
      if (get().selectedLayerId === layerId) set({ selectedLayerId: layers[layers.length - 1].id, selectedLayerIds: [layers[layers.length - 1].id] });
    },
    duplicateLayer: (layerId) => {
      const layer = get().layers.find((item) => item.id === layerId);
      if (!layer) return;
      if (layer.kind === 'group') {
        // a group is copied with everything inside it
        const wanted = withDescendants(get().layers, [layerId]);
        set({ selectedLayerId: layerId, selectedLayerIds: [layerId] });
        get().insertLayers(get().layers.filter((item) => wanted.includes(item.id)), 0.025);
        return;
      }
      const copy = { ...layer, id: id(), name: `${layer.name} copy`, x: Math.min(0.95, layer.x + 0.025), y: Math.min(0.95, layer.y + 0.025) };
      const layers = [...get().layers];
      layers.splice(layers.indexOf(layer) + 1, 0, copy);
      commit({ layers });
      set({ selectedLayerId: copy.id, selectedLayerIds: [copy.id] });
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
    loadSnapshot: (snapshot, designName = 'Untitled study') => set({ ...cloneSnapshot(snapshot), designName, past: [], future: [], selectedLayerId: snapshot.layers[snapshot.layers.length - 1]?.id ?? '', selectedLayerIds: snapshot.layers.slice(-1).map((layer) => layer.id) }),
    setDesignName: (designName) => set({ designName }),
  };
});
