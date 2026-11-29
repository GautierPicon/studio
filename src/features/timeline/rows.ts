import { LAYER_TRACKS, valueAt, type Track } from '../../core/animation/keyframes';
import { GENERATOR_BY_ID } from '../../core/generators';
import { useEditorStore } from '../../store/editorStore';
import { useView } from '../canvas/viewStore';

/** One animatable value on the timeline: a layer property or a generator parameter. */
export interface TrackRow {
  key: string;
  label: string;
  group: 'Layer' | 'Parameters';
  keyframes: Track;
  /** The value at the playhead. */
  value: number;
  min: number;
  max: number;
  step: number;
  /** Multiplier for display (a 0–1 property shown as a percentage). */
  scale: number;
  suffix: string;
  setTrack: (track: Track | null, history?: boolean) => void;
  /** Edits the value at the playhead; a value that has keyframes is keyframed there. */
  setValue: (value: number, history?: boolean) => void;
}

export interface TimelineModel {
  rows: TrackRow[];
  /** Generator parameters that could be given a track, for the "add parameter" menu. */
  addable: { id: string; label: string }[];
  /** True when the rows are the generator's parameters (the artwork, or nothing, is selected). */
  showsParameters: boolean;
}

/** What the timeline shows for the current selection: the layer's properties, plus generator parameters for the artwork. */
export function useTimelineModel(): TimelineModel {
  const layers = useEditorStore((state) => state.layers);
  const selectedId = useEditorStore((state) => state.selectedLayerId);
  const params = useEditorStore((state) => state.params);
  const tracks = useEditorStore((state) => state.animation?.tracks);
  const generator = useEditorStore((state) => state.generator);
  const time = useView((state) => state.time);
  const store = useEditorStore.getState();

  const layer = layers.find((item) => item.id === selectedId);
  const rows: TrackRow[] = [];

  if (layer && layer.kind !== 'group') {
    for (const track of LAYER_TRACKS) {
      const keyframes = layer.keyframes?.[track.id] ?? [];
      rows.push({
        key: `layer:${layer.id}:${track.id}`, label: track.label, group: 'Layer', keyframes,
        value: valueAt(keyframes, time, layer[track.id]),
        min: track.min, max: track.max, step: track.step, scale: track.scale, suffix: track.suffix,
        setTrack: (next, history = true) => store.setLayerTrack(layer.id, track.id, next, history),
        setValue: (value, history = true) => store.updateLayer(layer.id, { [track.id]: value }, history),
      });
    }
  }

  const showsParameters = !layer || layer.kind === 'artwork';
  const definition = GENERATOR_BY_ID[generator];
  const addable: TimelineModel['addable'] = [];
  if (showsParameters) {
    for (const parameter of definition.parameters) {
      if (parameter.kind !== 'slider' || typeof params[parameter.id] !== 'number') continue;
      const keyframes = tracks?.[parameter.id] ?? [];
      if (!keyframes.length) { addable.push({ id: parameter.id, label: parameter.label }); continue; }
      rows.push({
        key: `param:${parameter.id}`, label: parameter.label, group: 'Parameters', keyframes,
        value: valueAt(keyframes, time, params[parameter.id] as number),
        min: parameter.min ?? 0, max: parameter.max ?? 1, step: parameter.step ?? 0.01, scale: 1, suffix: parameter.suffix ?? '',
        setTrack: (next, history = true) => store.setParamTrack(parameter.id, next, history),
        setValue: (value, history = true) => store.setParams({ [parameter.id]: value }, history),
      });
    }
  }
  return { rows, addable, showsParameters };
}
