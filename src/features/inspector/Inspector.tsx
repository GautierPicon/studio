import { layerAtTime } from '../../core/animation/keyframes';
import { useEditorStore } from '../../store/editorStore';
import { useView } from '../canvas/viewStore';
import { GeneratorInspector } from './GeneratorInspector';
import { LayerInspector } from './LayerInspector';

/** Right-hand panel: the selected layer's settings, or the generator's when the artwork is selected. */
export function Inspector() {
  const layers = useEditorStore((state) => state.layers);
  const selectedId = useEditorStore((state) => state.selectedLayerId);
  const time = useView((state) => state.time);
  const stored = layers.find((layer) => layer.id === selectedId);
  // Fields show animated properties as they are at the playhead; editing one keyframes it there.
  const selected = stored ? layerAtTime(stored, time) : undefined;
  return <aside className="inspector" aria-label="Inspector">
    {selected && selected.kind !== 'artwork' ? <LayerInspector key={selected.id} layer={selected} /> : <GeneratorInspector artwork={selected} />}
  </aside>;
}
