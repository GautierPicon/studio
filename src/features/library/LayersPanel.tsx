import * as Menu from '@radix-ui/react-dropdown-menu';
import { ArrowDown, ArrowUp, ChevronDown, ChevronRight, Circle, Copy, CornerDownRight, Diamond, Folder, FolderOpen, FolderOutput, Scissors, VenetianMask, Eye, EyeOff, Image as ImageIcon, Layers3, Lock, MoreHorizontal, Sparkles, Square, Trash2, Type, Unlock } from 'lucide-react';
import { useState } from 'react';
import { isPaperLayer } from '../../core/export/exportArtwork';
import { hasKeyframes } from '../../core/animation/keyframes';
import { maskSourceIds } from '../../core/layers/tree';
import { useEditorStore } from '../../store/editorStore';
import { IconButton } from '../../ui/primitives';
import type { DesignLayer } from '../../types/design';

function LayerIcon({ layer }: { layer: DesignLayer }) {
  if (isPaperLayer(layer)) return <Layers3 size={14} />;
  switch (layer.kind) {
    case 'text': return <Type size={14} />;
    case 'shape': return <Circle size={14} />;
    case 'solid': return <Square size={14} />;
    case 'group': return <Folder size={14} />;
    case 'artwork': return <Sparkles size={14} />;
    default: return <ImageIcon size={14} />;
  }
}

/** Indent per group level, in px. */
const INDENT = 14;

export function LayersPanel({ onImportImage }: { onImportImage: () => void }) {
  const layers = useEditorStore((state) => state.layers);
  const selectedIds = useEditorStore((state) => state.selectedLayerIds);
  const { addLayer, selectLayer, toggleSelect, updateLayer, moveLayer, duplicateLayer, deleteLayer, reorderLayer, groupLayers, ungroup } = useEditorStore.getState();
  const [collapsed, setCollapsed] = useState<string[]>([]);
  const masks = maskSourceIds(layers);
  const [dragId, setDragId] = useState<string>();
  const [dropAt, setDropAt] = useState<{ id: string; above: boolean }>();
  // Visible stacking order: top first, each group's children directly beneath it.
  const known = new Set(layers.map((layer) => layer.id));
  const rows: { layer: DesignLayer; depth: number }[] = [];
  const walk = (parentId: string | undefined, depth: number) => {
    for (const layer of layers.filter((item) => (parentId ? item.parentId === parentId : !item.parentId || !known.has(item.parentId))).reverse()) {
      rows.push({ layer, depth });
      if (layer.kind === 'group' && !collapsed.includes(layer.id)) walk(layer.id, depth + 1);
    }
  };
  walk(undefined, 0);
  const endDrag = () => { setDragId(undefined); setDropAt(undefined); };
  return <div className="panel-scroll">
    <div className="add-row">
      <button type="button" onClick={() => addLayer('text')}><Type size={14} />Text</button>
      <button type="button" onClick={() => addLayer('shape')}><Circle size={14} />Shape</button>
      <button type="button" onClick={() => addLayer('solid')}><Square size={14} />Fill</button>
      <button type="button" onClick={onImportImage}><ImageIcon size={14} />Image</button>
      <button type="button" onClick={() => groupLayers(selectedIds)} title="Group selection (⌘G)"><Folder size={14} />Group</button>
    </div>
    <ul className="layer-list">
      {rows.map(({ layer, depth }) => <li key={layer.id} style={{ paddingLeft: 4 + depth * INDENT }} draggable className={`layer ${selectedIds.includes(layer.id) ? 'selected' : ''} ${layer.visible ? '' : 'hidden'} ${dragId === layer.id ? 'dragging' : ''} ${dropAt?.id === layer.id ? (dropAt.above ? 'drop-above' : 'drop-below') : ''}`}
        onClick={(event) => (event.shiftKey || event.metaKey || event.ctrlKey ? toggleSelect(layer.id) : selectLayer(layer.id))}
        onDragStart={(event) => { setDragId(layer.id); event.dataTransfer.effectAllowed = 'move'; }}
        onDragOver={(event) => { if (!dragId || dragId === layer.id) return; event.preventDefault(); const box = event.currentTarget.getBoundingClientRect(); setDropAt({ id: layer.id, above: event.clientY < box.top + box.height / 2 }); }}
        onDrop={(event) => { event.preventDefault(); if (dragId && dropAt) reorderLayer(dragId, dropAt.id, dropAt.above); endDrag(); }}
        onDragEnd={endDrag}>
        <IconButton label={layer.visible ? `Hide ${layer.name}` : `Show ${layer.name}`} size="sm" onClick={(event) => { event.stopPropagation(); updateLayer(layer.id, { visible: !layer.visible }); }}>{layer.visible ? <Eye size={13} /> : <EyeOff size={13} />}</IconButton>
        {layer.kind === 'group' ? <IconButton label={collapsed.includes(layer.id) ? `Expand ${layer.name}` : `Collapse ${layer.name}`} size="sm" onClick={(event) => { event.stopPropagation(); setCollapsed((current) => current.includes(layer.id) ? current.filter((item) => item !== layer.id) : [...current, layer.id]); }}>{collapsed.includes(layer.id) ? <ChevronRight size={12} /> : <ChevronDown size={12} />}</IconButton> : null}
        <span className="layer-icon"><LayerIcon layer={layer} /></span>
        <span className="layer-name">{layer.name}</span>
        {hasKeyframes(layer) && <span className="layer-badge" title="Has keyframes"><Diamond size={11} /></span>}
        {layer.clip && <span className="layer-badge" title="Clipped to the layer below"><CornerDownRight size={12} /></span>}
        {layer.maskId && <span className="layer-badge" title="Masked"><VenetianMask size={12} /></span>}
        {masks.has(layer.id) && <span className="layer-badge" title="Used as a mask, not drawn on its own"><VenetianMask size={12} /></span>}
        <IconButton label={layer.locked ? `Unlock ${layer.name}` : `Lock ${layer.name}`} size="sm" className={layer.locked ? '' : 'layer-lock'} onClick={(event) => { event.stopPropagation(); updateLayer(layer.id, { locked: !layer.locked }); }}>{layer.locked ? <Lock size={13} /> : <Unlock size={13} />}</IconButton>
        <Menu.Root>
          <Menu.Trigger asChild><button type="button" className="icon-btn sm layer-more" aria-label={`Actions for ${layer.name}`} onClick={(event) => event.stopPropagation()}><MoreHorizontal size={14} /></button></Menu.Trigger>
          <Menu.Portal><Menu.Content className="popover menu" align="end" sideOffset={4}>
            <Menu.Item className="menu-item" onSelect={() => moveLayer(layer.id, 1)}><ArrowUp size={13} />Bring forward</Menu.Item>
            <Menu.Item className="menu-item" onSelect={() => moveLayer(layer.id, -1)}><ArrowDown size={13} />Send backward</Menu.Item>
            <Menu.Item className="menu-item" onSelect={() => duplicateLayer(layer.id)}><Copy size={13} />Duplicate</Menu.Item>
            <Menu.Separator className="menu-sep" />
            {layer.kind === 'group' && <Menu.Item className="menu-item" onSelect={() => ungroup(layer.id)}><FolderOpen size={13} />Ungroup</Menu.Item>}
            {layer.parentId && <Menu.Item className="menu-item" onSelect={() => updateLayer(layer.id, { parentId: layers.find((item) => item.id === layer.parentId)?.parentId })}><FolderOutput size={13} />Move out of group</Menu.Item>}
            {layer.kind !== 'artwork' && !isPaperLayer(layer) && <Menu.Item className="menu-item" onSelect={() => updateLayer(layer.id, { clip: !layer.clip })}><Scissors size={13} />{layer.clip ? 'Release clipping' : 'Clip to layer below'}</Menu.Item>}
            <Menu.Separator className="menu-sep" />
            <Menu.Item className="menu-item danger" disabled={layers.length === 1} onSelect={() => deleteLayer(layer.id)}><Trash2 size={13} />Delete</Menu.Item>
          </Menu.Content></Menu.Portal>
        </Menu.Root>
      </li>)}
    </ul>
  </div>;
}
