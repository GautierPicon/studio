import * as Menu from '@radix-ui/react-dropdown-menu';
import { ArrowDown, ArrowUp, Circle, Copy, Eye, EyeOff, Image as ImageIcon, Layers3, MoreHorizontal, Sparkles, Square, Trash2, Type } from 'lucide-react';
import { isPaperLayer } from '../../core/export/exportArtwork';
import { useEditorStore } from '../../store/editorStore';
import { IconButton } from '../../ui/primitives';
import type { DesignLayer } from '../../types/design';

function LayerIcon({ layer }: { layer: DesignLayer }) {
  if (isPaperLayer(layer)) return <Layers3 size={14} />;
  switch (layer.kind) {
    case 'text': return <Type size={14} />;
    case 'shape': return <Circle size={14} />;
    case 'solid': return <Square size={14} />;
    case 'artwork': return <Sparkles size={14} />;
    default: return <ImageIcon size={14} />;
  }
}

export function LayersPanel({ onImportImage }: { onImportImage: () => void }) {
  const layers = useEditorStore((state) => state.layers);
  const selectedId = useEditorStore((state) => state.selectedLayerId);
  const { addLayer, selectLayer, updateLayer, moveLayer, duplicateLayer, deleteLayer } = useEditorStore.getState();
  return <div className="panel-scroll">
    <div className="add-row">
      <button type="button" onClick={() => addLayer('text')}><Type size={14} />Text</button>
      <button type="button" onClick={() => addLayer('shape')}><Circle size={14} />Shape</button>
      <button type="button" onClick={() => addLayer('solid')}><Square size={14} />Fill</button>
      <button type="button" onClick={onImportImage}><ImageIcon size={14} />Image</button>
    </div>
    <ul className="layer-list">
      {[...layers].reverse().map((layer) => <li key={layer.id} className={`layer ${selectedId === layer.id ? 'selected' : ''} ${layer.visible ? '' : 'hidden'}`} onClick={() => selectLayer(layer.id)}>
        <IconButton label={layer.visible ? `Hide ${layer.name}` : `Show ${layer.name}`} size="sm" onClick={(event) => { event.stopPropagation(); updateLayer(layer.id, { visible: !layer.visible }); }}>{layer.visible ? <Eye size={13} /> : <EyeOff size={13} />}</IconButton>
        <span className="layer-icon"><LayerIcon layer={layer} /></span>
        <span className="layer-name">{layer.name}</span>
        <Menu.Root>
          <Menu.Trigger asChild><button type="button" className="icon-btn sm layer-more" aria-label={`Actions for ${layer.name}`} onClick={(event) => event.stopPropagation()}><MoreHorizontal size={14} /></button></Menu.Trigger>
          <Menu.Portal><Menu.Content className="popover menu" align="end" sideOffset={4}>
            <Menu.Item className="menu-item" onSelect={() => moveLayer(layer.id, 1)}><ArrowUp size={13} />Bring forward</Menu.Item>
            <Menu.Item className="menu-item" onSelect={() => moveLayer(layer.id, -1)}><ArrowDown size={13} />Send backward</Menu.Item>
            <Menu.Item className="menu-item" onSelect={() => duplicateLayer(layer.id)}><Copy size={13} />Duplicate</Menu.Item>
            <Menu.Separator className="menu-sep" />
            <Menu.Item className="menu-item danger" disabled={layers.length === 1} onSelect={() => deleteLayer(layer.id)}><Trash2 size={13} />Delete</Menu.Item>
          </Menu.Content></Menu.Portal>
        </Menu.Root>
      </li>)}
    </ul>
  </div>;
}
