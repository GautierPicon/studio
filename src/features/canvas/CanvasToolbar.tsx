import * as Menu from '@radix-ui/react-dropdown-menu';
import { ChevronDown, Copy, Dices, Grid3x3, Magnet, Maximize2, Minus, Plus, Shuffle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { SECTION_ORDER } from '../../core/generators/sections';
import { useEditorStore, type RandomizeScope } from '../../store/editorStore';
import { IconButton } from '../../ui/primitives';
import { toast } from '../../ui/toast';
import { useView, ZOOM_MAX, ZOOM_MIN, ZOOM_STEP } from './viewStore';
import { useDialogs } from '../dialogs/dialogStore';

/** Floating controls: randomise, seed, variations, zoom, and view aids. */
export function CanvasToolbar() {
  const seed = useEditorStore((state) => state.seed);
  const setSeed = useEditorStore((state) => state.setSeed);
  const { rendering, zoom, showGrid, snap, set: setView, zoomBy, resetView } = useView();
  const [draft, setDraft] = useState(String(seed));
  useEffect(() => setDraft(String(seed)), [seed]);
  const randomise = (scope: RandomizeScope) => { useEditorStore.getState().randomize(scope); toast(scope === 'all' ? 'Randomised' : `${scope} randomised`); };
  const commitSeed = () => { const value = Number(draft); if (Number.isFinite(value) && draft.trim() !== '') setSeed(value); else setDraft(String(seed)); };
  return <div className="toolbar" role="toolbar" aria-label="Canvas">
    <span className={`status ${rendering ? 'busy' : ''}`} title={rendering ? 'Rendering' : 'Ready'} />
    <div className="split">
      <IconButton label="Randomise" shortcut="⌘⇧R" className="split-main" onClick={() => randomise('all')} side="top"><Shuffle size={14} /></IconButton>
      <Menu.Root>
        <Menu.Trigger asChild><button type="button" className="icon-btn md split-more" aria-label="Randomise options"><ChevronDown size={12} /></button></Menu.Trigger>
        <Menu.Portal><Menu.Content className="popover menu" side="top" align="start" sideOffset={8}>
          <Menu.Label className="menu-label">Randomise only</Menu.Label>
          {SECTION_ORDER.map((section) => <Menu.Item key={section} className="menu-item" onSelect={() => randomise(section)}>{section}</Menu.Item>)}
        </Menu.Content></Menu.Portal>
      </Menu.Root>
    </div>
    <label className="seed"><span>Seed</span><input aria-label="Seed" inputMode="numeric" value={draft} onChange={(event) => setDraft(event.target.value)} onBlur={commitSeed} onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); }} /></label>
    <IconButton label="Copy seed" size="sm" side="top" onClick={() => { void navigator.clipboard?.writeText(String(seed)); toast('Seed copied'); }}><Copy size={13} /></IconButton>
    <IconButton label="Explore variations" side="top" onClick={() => useDialogs.getState().open('variations')}><Dices size={15} /></IconButton>
    <span className="toolbar-rule" />
    <IconButton label="Grid" shortcut="⌘'" side="top" active={showGrid} aria-pressed={showGrid} onClick={() => setView({ showGrid: !showGrid })}><Grid3x3 size={14} /></IconButton>
    <IconButton label="Snap to grid" shortcut="⌘;" side="top" active={snap} aria-pressed={snap} onClick={() => setView({ snap: !snap })}><Magnet size={14} /></IconButton>
    <span className="toolbar-rule" />
    <IconButton label="Zoom out" shortcut="⌘−" size="sm" side="top" disabled={zoom <= ZOOM_MIN} onClick={() => zoomBy(1 / ZOOM_STEP)}><Minus size={13} /></IconButton>
    <button type="button" className="icon-btn md zoom-readout" title="Fit to view (⌘0)" aria-label="Reset zoom" onClick={resetView}>{Math.round(zoom * 100)}%</button>
    <IconButton label="Zoom in" shortcut="⌘+" size="sm" side="top" disabled={zoom >= ZOOM_MAX} onClick={() => zoomBy(ZOOM_STEP)}><Plus size={13} /></IconButton>
    <IconButton label="Preview" side="top" onClick={() => setView({ fullPreview: true })}><Maximize2 size={14} /></IconButton>
  </div>;
}
