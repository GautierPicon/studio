import { useEditorStore } from '../../store/editorStore';
import { GeneratorInspector } from './GeneratorInspector';
import { LayerInspector } from './LayerInspector';

/** Right-hand panel: the selected layer's settings, or the generator's when the artwork is selected. */
export function Inspector() {
  const layers = useEditorStore((state) => state.layers);
  const selectedId = useEditorStore((state) => state.selectedLayerId);
  const selected = layers.find((layer) => layer.id === selectedId);
  return <aside className="inspector" aria-label="Inspector">
    {selected && selected.kind !== 'artwork' ? <LayerInspector key={selected.id} layer={selected} /> : <GeneratorInspector artwork={selected} />}
  </aside>;
}
