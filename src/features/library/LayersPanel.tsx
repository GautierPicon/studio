import * as Menu from '@radix-ui/react-dropdown-menu';
import { ArrowDown, ArrowUp, Circle, Copy, Eye, EyeOff, Image as ImageIcon, Layers3, Lock, MoreHorizontal, Sparkles, Square, Trash2, Type, Unlock } from 'lucide-react';
import { useState } from 'react';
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
  const selectedIds = useEditorStore((state) => state.selectedLayerIds);
  const { addLayer, selectLayer, toggleSelect, updateLayer, moveLayer, duplicateLayer, deleteLayer, reorderLayer } = useEditorStore.getState();
  const [dragId, setDragId] = useState<string>();
  const [dropAt, setDropAt] = useState<{ id: string; above: boolean }>();
  const endDrag = () => { setDragId(undefined); setDropAt(undefined); };
  return <div className="panel-scroll">
    <div className="add-row">
      <button type="button" onClick={() => addLayer('text')}><Type size={14} />Text</button>
      <button type="button" onClick={() => addLayer('shape')}><Circle size={14} />Shape</button>
      <button type="button" onClick={() => addLayer('solid')}><Square size={14} />Fill</button>
      <button type="button" onClick={onImportImage}><ImageIcon size={14} />Image</button>
    </div>
    <ul className="layer-list">
      {[...layers].reverse().map((layer) => <li key={layer.id} draggable className={`layer ${selectedIds.includes(layer.id) ? 'selected' : ''} ${layer.visible ? '' : 'hidden'} ${dragId === layer.id ? 'dragging' : ''} ${dropAt?.id === layer.id ? (dropAt.above ? 'drop-above' : 'drop-below') : ''}`}
        onClick={(event) => (event.shiftKey || event.metaKey || event.ctrlKey ? toggleSelect(layer.id) : selectLayer(layer.id))}
        onDragStart={(event) => { setDragId(layer.id); event.dataTransfer.effectAllowed = 'move'; }}
        onDragOver={(event) => { if (!dragId || dragId === layer.id) return; event.preventDefault(); const box = event.currentTarget.getBoundingClientRect(); setDropAt({ id: layer.id, above: event.clientY < box.top + box.height / 2 }); }}
        onDrop={(event) => { event.preventDefault(); if (dragId && dropAt) reorderLayer(dragId, dropAt.id, dropAt.above); endDrag(); }}
        onDragEnd={endDrag}>
        <IconButton label={layer.visible ? `Hide ${layer.name}` : `Show ${layer.name}`} size="sm" onClick={(event) => { event.stopPropagation(); updateLayer(layer.id, { visible: !layer.visible }); }}>{layer.visible ? <Eye size={13} /> : <EyeOff size={13} />}</IconButton>
        <span className="layer-icon"><LayerIcon layer={layer} /></span>
        <span className="layer-name">{layer.name}</span>
        <IconButton label={layer.locked ? `Unlock ${layer.name}` : `Lock ${layer.name}`} size="sm" className={layer.locked ? '' : 'layer-lock'} onClick={(event) => { event.stopPropagation(); updateLayer(layer.id, { locked: !layer.locked }); }}>{layer.locked ? <Lock size={13} /> : <Unlock size={13} />}</IconButton>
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
