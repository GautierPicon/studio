import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown, ArrowUp, Bookmark, Check, ChevronDown, Circle, Copy, Download, Eye, EyeOff, FilePlus2,
  FolderOpen, Image as ImageIcon, Layers3, Lock, Maximize2, Menu, MoreHorizontal, Move, Plus, Redo2, RotateCcw, Save,
  Search, Settings2, SlidersHorizontal, Sparkles, Shuffle, Trash2, Type, Unlock, Undo2, X, ZoomIn, ZoomOut,
} from 'lucide-react';
import { GENERATORS, GENERATOR_BY_ID, allPresets, createDefaultParams, mergePreset } from '../core/generators';
import { renderThumbnail, ArtworkRenderer } from '../core/renderer/renderer';
import { PrintFinishPanel } from './PrintFinishPanel';
import { createVariations } from '../core/random/variations';
import { downloadBlob, drawDesignLayers, isPaperLayer, previewPaperLookup, renderExport, renderPrintPreview, splitPrintLayers } from '../core/export/exportArtwork';
import { createDocument, deleteDesign, listDesigns, loadAutosave, saveAutosave, saveDesign, validateDesign, type StoredDesign } from '../features/persistence/designs';
import { useEditorStore, type RandomizeScope, type SidebarPanel } from '../store/editorStore';
import type { DesignLayer, EditorSection, GeneratorId, ParameterDefinition, ParameterValues, PresetDefinition } from '../types/design';

const SECTION_ORDER: EditorSection[] = ['Composition', 'Colours', 'Material', 'Lighting', 'Texture', 'Geometry', 'Folds', 'Ageing', 'Effects', 'Advanced'];
const LAYER_BLEND: DesignLayer['blendMode'][] = ['normal', 'multiply', 'screen', 'overlay', 'soft-light', 'hard-light', 'darken', 'lighten', 'difference'];

function useStore<T>(selector: (state: ReturnType<typeof useEditorStore.getState>) => T): T {
  return useEditorStore(selector);
}

function makeDocument() {
  const state = useEditorStore.getState();
  return createDocument({
    name: state.designName,
    generator: state.generator,
    seed: state.seed,
    params: state.params,
    width: state.width,
    height: state.height,
    layers: state.layers,
    ...(state.printFinish ? { printFinish: state.printFinish } : {}),
  });
}

export default function App() {
  const [toast, setToast] = useState('');
  const [savedDesigns, setSavedDesigns] = useState<StoredDesign[]>([]);
  const [savedError, setSavedError] = useState('');
  const [showExport, setShowExport] = useState(false);
  const [showSize, setShowSize] = useState(false);
  const [showRandomize, setShowRandomize] = useState(false);
  const [showVariations, setShowVariations] = useState(false);
  const [fullPreview, setFullPreview] = useState(false);
  const [rendering, setRendering] = useState(false);
  const [zoomPercent, setZoomPercent] = useState(48);
  const [autosaveRestored, setAutosaveRestored] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const imageFileRef = useRef<HTMLInputElement>(null);
  const importKind = useRef<'image' | 'logo'>('image');
  const savedIds = useStore((state) => state.savedDesignIds);
  const designName = useStore((state) => state.designName);
  const generator = useStore((value) => value.generator);
  const seed = useStore((value) => value.seed);
  const params = useStore((value) => value.params);
  const width = useStore((value) => value.width);
  const height = useStore((value) => value.height);
  const layers = useStore((value) => value.layers);
  const pastLength = useStore((value) => value.past.length);
  const futureLength = useStore((value) => value.future.length);
  const undo = useStore((value) => value.undo);
  const redo = useStore((value) => value.redo);
  const setSavedDesignIds = useStore((value) => value.setSavedDesignIds);
  const setSidebarPanel = useStore((value) => value.setSidebarPanel);
  const addLayer = useStore((value) => value.addLayer);
  const setDesignName = useStore((value) => value.setDesignName);
  const historyAvailable = pastLength > 0;
  const redoAvailable = futureLength > 0;

  useEffect(() => {
    void loadAutosave().then((autosave) => {
      if (autosave.document) useEditorStore.getState().loadSnapshot(autosave.document, autosave.document.name);
      else if (autosave.error) setToast(`Autosave not restored: ${autosave.error}`);
    }).catch((error: unknown) => setToast(error instanceof Error ? error.message : 'Autosave could not be restored.')).finally(() => setAutosaveRestored(true));
    void reloadSaved();
  }, []);

  useEffect(() => {
    if (!autosaveRestored) return;
    const timer = window.setTimeout(() => { void saveAutosave(makeDocument()).catch(() => setToast('Autosave could not be written. Your design is still open.')); }, 450);
    return () => window.clearTimeout(timer);
  }, [autosaveRestored, generator, seed, params, width, height, layers, designName]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(''), 2400);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const reloadSaved = useCallback(async () => {
    try {
      const designs = await listDesigns();
      setSavedDesigns(designs);
      setSavedDesignIds(designs.map((item) => item.id));
      setSavedError('');
    } catch (error) {
      setSavedError(error instanceof Error ? error.message : 'Could not read local designs.');
    }
  }, [setSavedDesignIds]);

  const saveCurrent = useCallback(async () => {
    try {
      const key = await saveDesign(makeDocument());
      setToast('Design saved to this device');
      await reloadSaved();
      setSidebarPanel('saved');
      return key;
    } catch (error) {
      setToast(error instanceof Error ? error.message : 'Could not save this design');
      return '';
    }
  }, [reloadSaved, setSidebarPanel]);

  const openDocument = useCallback((file: File) => {
    void file.text().then((raw) => {
      let input: unknown;
      try { input = JSON.parse(raw); }
      catch { setToast('That file is not valid JSON.'); return; }
      const validation = validateDesign(input);
      if (!validation.ok) {
        setToast(validation.errors[0] ?? 'This design file is invalid.');
        return;
      }
      const doc = validation.document;
      useEditorStore.getState().loadSnapshot({ generator: doc.generator, seed: doc.seed, params: doc.params, width: doc.width, height: doc.height, layers: doc.layers, printFinish: doc.printFinish ?? null }, doc.name);
      setToast('Design opened');
    }).catch(() => setToast('Could not read that design file.'));
  }, []);

  const newDesign = () => {
    const generator: GeneratorId = 'midnight';
    useEditorStore.getState().loadSnapshot({
      generator, seed: 72631, params: mergePreset(GENERATOR_BY_ID.midnight.presets[0]), width: 1600, height: 1600,
      layers: [{ id: 'layer-artwork', name: 'Blue Hour', kind: 'artwork', visible: true, locked: false, opacity: 1, blendMode: 'normal', x: 0.5, y: 0.5, scale: 1, rotation: 0 }],
    }, 'Untitled study');
    setSidebarPanel('generators');
    setToast('New design created');
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();
      const command = event.metaKey || event.ctrlKey;
      if (command && key === 'z') { event.preventDefault(); event.shiftKey ? redo() : undo(); }
      else if (command && key === 'y') { event.preventDefault(); redo(); }
      else if (command && key === 's') { event.preventDefault(); void saveCurrent(); }
      else if (command && key === 'o') { event.preventDefault(); fileRef.current?.click(); }
      else if (key === 'escape') setFullPreview(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [redo, saveCurrent, undo]);

  const runRandomize = (scope: RandomizeScope) => {
    useEditorStore.getState().randomize(scope);
    setShowRandomize(false);
    setToast(scope === 'all' ? 'Composition randomized' : `${scope} randomized`);
  };

  return (
    <main className={`studio ${fullPreview ? 'studio-full-preview' : ''}`}>
      {!fullPreview && <TopBar onNew={newDesign} onOpen={() => fileRef.current?.click()} onSave={() => void saveCurrent()} onExport={() => setShowExport(true)} onUndo={undo} onRedo={redo} canUndo={historyAvailable} canRedo={redoAvailable} width={width} height={height} setShowSize={setShowSize} designName={designName} setDesignName={setDesignName} />}
      {!fullPreview && <>
        <input ref={fileRef} type="file" accept="application/json,.json" className="visually-hidden" onChange={(event) => { const file = event.currentTarget.files?.[0]; if (file) openDocument(file); event.currentTarget.value = ''; }} />
        <input ref={imageFileRef} type="file" accept="image/svg+xml,image/png,image/jpeg,image/webp" className="visually-hidden" onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          if (!file) return;
          if (!file.type.startsWith('image/')) { setToast('Choose an SVG, PNG, JPEG or WebP image.'); return; }
          const reader = new FileReader();
          reader.onload = () => { if (typeof reader.result === 'string') addLayer(importKind.current, reader.result); };
          reader.onerror = () => setToast('Could not read that image file.');
          reader.readAsDataURL(file);
          event.currentTarget.value = '';
        }} />
      </>}
      <div className="editor-body">
        {!fullPreview && <Sidebar savedDesigns={savedDesigns} savedError={savedError} onVariations={() => setShowVariations(true)} onImportImage={(kind) => { importKind.current = kind; imageFileRef.current?.click(); }} onOpenDesign={(design) => { useEditorStore.getState().loadSnapshot({ generator: design.generator, seed: design.seed, params: design.params, width: design.width, height: design.height, layers: design.layers }, design.name); setToast('Saved design opened'); }} onDeleteDesign={(id) => { void deleteDesign(id).then(reloadSaved); }} />}
        <section className="workspace-column" aria-label="Artwork workspace">
          <CanvasWorkspace onRenderingChange={setRendering} onZoomPercent={setZoomPercent} fullPreview={fullPreview} onEnterFullPreview={() => setFullPreview(true)} onExitFullPreview={() => setFullPreview(false)} />
          {!fullPreview && <BottomBar rendering={rendering} zoomPercent={zoomPercent} onRandomize={() => runRandomize('all')} showRandomize={showRandomize} onRandomizeScope={runRandomize} onToggleRandomize={() => setShowRandomize((value) => !value)} />}
        </section>
        {!fullPreview && <Inspector />}
      </div>
      {showSize && <SizeDialog width={width} height={height} onClose={() => setShowSize(false)} />}
      {showExport && <ExportDialog onClose={() => setShowExport(false)} onDone={(message) => setToast(message)} />}
      {showVariations && <VariationDialog onClose={() => setShowVariations(false)} />}
      {toast && <div className="toast" role="status"><Check size={14} />{toast}</div>}
      {savedIds.length > 0 && <span className="sr-only">{savedIds.length} saved designs</span>}
    </main>
  );
}

interface TopBarProps {
  onNew: () => void; onOpen: () => void; onSave: () => void; onExport: () => void; onUndo: () => void; onRedo: () => void;
  canUndo: boolean; canRedo: boolean; width: number; height: number; setShowSize: (open: boolean) => void;
  designName: string; setDesignName: (name: string) => void;
}

function TopBar(props: TopBarProps) {
  const { onNew, onOpen, onSave, onExport, onUndo, onRedo, canUndo, canRedo, width, height, setShowSize, designName, setDesignName } = props;
  const dimensionsLabel = `${width} × ${height}`;
  return (
    <header className="topbar">
      <button className="menu-button" aria-label="Open navigation" title="Menu"><Menu size={18} /></button>
      <div className="brand-block">
        <span className="brand-mark" aria-hidden="true"><span /></span>
        <span className="brand-name">Elaris Studio</span>
        <span className="brand-divider" />
        <input className="design-title" aria-label="Design name" value={designName} onChange={(event) => setDesignName(event.target.value)} />
      </div>
      <div className="top-actions">
        <button className="toolbar-button" aria-label="New design" onClick={onNew}><FilePlus2 size={15} /><span>New</span></button>
        <button className="toolbar-button" aria-label="Open design" onClick={onOpen}><FolderOpen size={15} /><span>Open</span></button>
        <button className="toolbar-button" aria-label="Save design" onClick={onSave}><Save size={15} /><span>Save</span></button>
        <div className="toolbar-divider" />
        <button className="icon-button" aria-label="Undo" title="Undo (⌘Z)" disabled={!canUndo} onClick={onUndo}><Undo2 size={16} /></button>
        <button className="icon-button" aria-label="Redo" title="Redo (⇧⌘Z)" disabled={!canRedo} onClick={onRedo}><Redo2 size={16} /></button>
        <div className="toolbar-divider" />
        <button className="canvas-size-button" onClick={() => setShowSize(true)}><span>Canvas</span><b>{dimensionsLabel}</b><ChevronDown size={14} /></button>
      </div>
      <button className="export-button" onClick={onExport}><Download size={15} /><span>Export</span></button>
    </header>
  );
}

interface SidebarProps {
  savedDesigns: StoredDesign[]; savedError: string; onVariations: () => void; onImportImage: (kind: 'image' | 'logo') => void; onOpenDesign: (document: StoredDesign['document']) => void; onDeleteDesign: (id: string) => void;
}

function Sidebar({ savedDesigns, savedError, onVariations, onImportImage, onOpenDesign, onDeleteDesign }: SidebarProps) {
  const panel = useStore((state) => state.sidebarPanel);
  const setPanel = useStore((state) => state.setSidebarPanel);
  const generatorId = useStore((state) => state.generator);
  const activeGenerator = GENERATOR_BY_ID[generatorId];
  const [query, setQuery] = useState('');
  const setGenerator = useStore((state) => state.setGenerator);
  const applyPreset = useStore((state) => state.applyPreset);
  const addLayer = useStore((state) => state.addLayer);
  const addTemplate = useStore((state) => state.addTemplate);
  const selectedLayerId = useStore((state) => state.selectedLayerId);
  const layers = useStore((state) => state.layers);
  const selectLayer = useStore((state) => state.selectLayer);
  const updateLayer = useStore((state) => state.updateLayer);
  const moveLayer = useStore((state) => state.moveLayer);
  const duplicateLayer = useStore((state) => state.duplicateLayer);
  const deleteLayer = useStore((state) => state.deleteLayer);
  const [layerMenu, setLayerMenu] = useState('');

  const tabs: { id: SidebarPanel; icon: typeof SlidersHorizontal; label: string }[] = [
    { id: 'generators', icon: SlidersHorizontal, label: 'Generators' },
    { id: 'presets', icon: Bookmark, label: 'Presets' },
    { id: 'layers', icon: Layers3, label: 'Layers' },
    { id: 'saved', icon: Save, label: 'Saved' },
  ];

  const allItems = panel === 'presets' ? allPresets() : activeGenerator.presets;
  const filteredPresets = allItems.filter((preset) => preset.name.toLowerCase().includes(query.toLowerCase()));
  return (
    <aside className="sidebar">
      <nav className="sidebar-tabs" aria-label="Editor sections">
        {tabs.map(({ id, icon: Icon, label }) => <button key={id} title={label} aria-label={label} className={panel === id ? 'active' : ''} onClick={() => setPanel(id)}><Icon size={16} /><span>{label}</span></button>)}
      </nav>
      {panel === 'generators' && <div className="sidebar-scroll">
        <div className="sidebar-heading"><h2>Generators</h2><span>04</span></div>
        <div className="generator-list">
          {GENERATORS.map((generator) => <GeneratorItem key={generator.id} id={generator.id} selected={generator.id === generatorId} onClick={() => setGenerator(generator.id)} />)}
        </div>
        <div className="sidebar-section-head">
          <div><h2>{activeGenerator.name} presets</h2><span>{activeGenerator.presets.length}</span></div>
          <button className="quiet-icon" aria-label="Add preset" title="Save current as preset"><Plus size={15} /></button>
        </div>
        <div className="preset-list">
          {activeGenerator.presets.slice(0, 6).map((preset) => <PresetItem key={preset.id} preset={preset} active={false} onSelect={() => applyPreset(preset)} />)}
        </div>
      </div>}
      {panel === 'presets' && <div className="sidebar-scroll">
        <div className="sidebar-heading"><h2>Preset library</h2><span>{allPresets().length.toString().padStart(2, '0')}</span></div>
        <button className="variation-launch" onClick={onVariations}><Shuffle size={13} /> Explore variations</button>
        <label className="search-field"><Search size={14} /><input placeholder="Find a preset" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
        <div className="preset-list all-presets">
          {filteredPresets.map((preset) => <PresetItem key={preset.id} preset={preset} onSelect={() => applyPreset(preset)} />)}
          {!filteredPresets.length && <div className="empty-inline">No presets match “{query}”.</div>}
        </div>
      </div>}
      {panel === 'layers' && <div className="sidebar-scroll">
        <div className="sidebar-heading"><h2>Layers</h2><button className="quiet-icon" aria-label="Add layer" onClick={() => addLayer('text')}><Plus size={15} /></button></div>
        <div className="layer-add-row">
          <button onClick={() => addLayer('text')}><Type size={14} /> Text</button>
          <button onClick={() => addLayer('shape')}><Circle size={13} /> Shape</button>
          <button onClick={() => addLayer('solid')}><Plus size={14} /> Fill</button>
        </div>
        <div className="layer-add-row asset-actions">
          <button onClick={() => onImportImage('image')}><ImageIcon size={14} /> Image</button>
          <button onClick={() => onImportImage('logo')}><ImageIcon size={14} /> Logo</button>
        </div>
        <PaperBackgroundControl />
        <div className="template-heading">Templates</div>
        <div className="template-actions"><button onClick={() => addTemplate('release')}>Release</button><button onClick={() => addTemplate('sneak-peek')}>Sneak peek</button><button onClick={() => addTemplate('milestone')}>Milestone</button></div>
        <div className="layer-list">
          {[...layers].reverse().map((layer) => <div key={layer.id} className={`layer-row ${selectedLayerId === layer.id ? 'selected' : ''}`} onClick={() => selectLayer(layer.id)}>
            <button className="layer-visibility" aria-label={layer.visible ? `Hide ${layer.name}` : `Show ${layer.name}`} onClick={(event) => { event.stopPropagation(); updateLayer(layer.id, { visible: !layer.visible }); }}>
              {layer.visible ? <Eye size={14} /> : <EyeOff size={14} />}
            </button>
            <span className={`layer-type-icon ${layer.kind}`}>{layer.kind === 'text' ? <Type size={15} /> : layer.kind === 'shape' ? <Circle size={14} /> : layer.kind === 'artwork' ? <Sparkles size={14} /> : <span />}</span>
            <span className="layer-name">{layer.name}</span>
            <button className="layer-more" aria-label={`More actions for ${layer.name}`} onClick={(event) => { event.stopPropagation(); setLayerMenu(layerMenu === layer.id ? '' : layer.id); }}><MoreHorizontal size={15} /></button>
            {layerMenu === layer.id && <div className="layer-actions" onClick={(event) => event.stopPropagation()}>
              <button onClick={() => { moveLayer(layer.id, 1); setLayerMenu(''); }}><ArrowUp size={13} /> Bring forward</button>
              <button onClick={() => { moveLayer(layer.id, -1); setLayerMenu(''); }}><ArrowDown size={13} /> Send backward</button>
              <button onClick={() => { duplicateLayer(layer.id); setLayerMenu(''); }}><Copy size={13} /> Duplicate</button>
              <button className="danger-text" onClick={() => { deleteLayer(layer.id); setLayerMenu(''); }} disabled={layers.length === 1}><Trash2 size={13} /> Delete</button>
            </div>}
          </div>)}
        </div>
        <div className="layer-panel-note"><Move size={13} /> Drag selected text or shape on the canvas</div>
      </div>}
      {panel === 'saved' && <div className="sidebar-scroll">
        <div className="sidebar-heading"><h2>Saved designs</h2><span>{savedDesigns.length.toString().padStart(2, '0')}</span></div>
        {savedError ? <div className="empty-state"><p>{savedError}</p><button className="subtle-button" onClick={() => window.location.reload()}>Reload editor</button></div> : savedDesigns.length ? <div className="saved-list">
          {savedDesigns.map(({ id, document }) => <div key={id} className="saved-item">
            <button className="saved-thumb" onClick={() => onOpenDesign(document)}><PreviewThumb generator={document.generator} seed={document.seed} params={document.params} width={64} height={52} /></button>
            <button className="saved-meta" onClick={() => onOpenDesign(document)}><b>{document.name}</b><span>{document.width} × {document.height}</span><small>{new Date(document.savedAt).toLocaleDateString()}</small></button>
            <button className="quiet-icon" aria-label={`Delete ${document.name}`} onClick={() => onDeleteDesign(id)}><Trash2 size={14} /></button>
          </div>)}
        </div> : <div className="empty-state"><Bookmark size={21} /><p>Your saved designs will appear here.</p><span>Save a study to keep it on this device.</span></div>}
      </div>}
      <div className="sidebar-footer"><span className="local-dot" />Local workspace<span className="sidebar-version">v0.1</span></div>
    </aside>
  );
}

/** Puts any Paper stock beneath the artwork. The artwork multiplies onto it, so ink and shadow print into the sheet. */
function PaperBackgroundControl() {
  const layers = useStore((state) => state.layers);
  const setPaperBackground = useStore((state) => state.setPaperBackground);
  const current = layers.find((layer) => isPaperLayer(layer))?.source ?? '';
  return <div className="control-row paper-background-row">
    <label htmlFor="paper-background">Paper background</label>
    <select id="paper-background" value={current} onChange={(event) => setPaperBackground(event.target.value || null)}>
      <option value="">None</option>
      {GENERATOR_BY_ID.paper.presets.map((preset) => <option key={preset.id} value={preset.id}>{preset.name}</option>)}
    </select>
  </div>;
}

function GeneratorItem({ id, selected, onClick }: { id: GeneratorId; selected: boolean; onClick: () => void }) {
  const generator = GENERATOR_BY_ID[id];
  const preset = generator.presets[0];
  return <button className={`generator-item ${selected ? 'selected' : ''}`} onClick={onClick}>
    <PreviewThumb generator={id} params={mergePreset(preset)} seed={preset.seed} width={124} height={96} />
    <span className="generator-item-copy"><b>{generator.name}</b><small>{generator.description}</small></span>
    <ChevronDown size={14} className="generator-chevron" />
  </button>;
}

function PreviewThumb({ generator, seed, params, width, height }: { generator: GeneratorId; seed: number; params: ParameterValues; width: number; height: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!ref.current) return;
    try { renderThumbnail({ generator, seed, params, width, height }, ref.current); }
    catch { /* The primary canvas reports WebGL support errors. */ }
  }, [generator, seed, params, width, height]);
  return <canvas className="thumb-canvas" ref={ref} width={width} height={height} aria-hidden="true" />;
}

function PresetItem({ preset, active, onSelect }: { preset: PresetDefinition; active?: boolean; onSelect: () => void }) {
  return <button className={`preset-item ${active ? 'active' : ''}`} onClick={onSelect}>
    <PreviewThumb generator={preset.generator} params={mergePreset(preset)} seed={preset.seed} width={58} height={48} />
    <span><b>{preset.name}</b><small>{GENERATOR_BY_ID[preset.generator].name}</small></span>
    <span className="preset-apply">Apply</span>
  </button>;
}

function CanvasWorkspace({ onRenderingChange, onZoomPercent, fullPreview, onEnterFullPreview, onExitFullPreview }: { onRenderingChange: (value: boolean) => void; onZoomPercent: (value: number) => void; fullPreview: boolean; onEnterFullPreview: () => void; onExitFullPreview: () => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null);
  const viewRef = useRef<HTMLDivElement>(null);
  const rendererRef = useRef<ArtworkRenderer | null>(null);
  const [rendererError, setRendererError] = useState('');
  const [viewSize, setViewSize] = useState({ width: 0, height: 0 });
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [guides, setGuides] = useState(false);
  const [checker, setChecker] = useState(false);
  const [assetVersion, setAssetVersion] = useState(0);
  const [previewVersion, setPreviewVersion] = useState(0);
  const dragging = useRef<{ id: string; x: number; y: number; startX: number; startY: number; width: number; height: number } | null>(null);
  const panStart = useRef<{ x: number; y: number; startX: number; startY: number } | null>(null);
  const [spaceDown, setSpaceDown] = useState(false);
  const generator = useStore((state) => state.generator);
  const params = useStore((state) => state.params);
  const seed = useStore((state) => state.seed);
  const width = useStore((state) => state.width);
  const height = useStore((state) => state.height);
  const layers = useStore((state) => state.layers);
  const printFinish = useStore((state) => state.printFinish);
  const flatCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const selectedLayerId = useStore((state) => state.selectedLayerId);
  const zoom = useStore((state) => state.zoom);
  const setZoom = useStore((state) => state.setZoom);
  const selectedLayer = layers.find((layer) => layer.id === selectedLayerId);
  const display = useMemo(() => {
    const availableWidth = Math.max(80, viewSize.width - 96);
    const availableHeight = Math.max(80, viewSize.height - 116);
    const fit = Math.min(availableWidth / width, availableHeight / height);
    const scale = Math.max(0.1, fit * zoom);
    return { width: Math.max(32, width * scale), height: Math.max(32, height * scale), scale };
  }, [height, viewSize.height, viewSize.width, width, zoom]);

  useEffect(() => { onZoomPercent(Math.round(display.scale * 100)); }, [display.scale, onZoomPercent]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      rendererRef.current = new ArtworkRenderer(canvas);
      setRendererError('');
      const lose = () => setRendererError('The graphics context was interrupted. Reload the editor to restore the preview.');
      canvas.addEventListener('webglcontextlost', lose);
      return () => { canvas.removeEventListener('webglcontextlost', lose); rendererRef.current?.dispose(); rendererRef.current = null; };
    } catch (error) {
      setRendererError(error instanceof Error ? error.message : 'Unable to start WebGL 2.');
    }
  }, []);

  useEffect(() => {
    const element = viewRef.current;
    if (!element) return;
    const resize = () => setViewSize({ width: element.clientWidth, height: element.clientHeight });
    const observer = new ResizeObserver(resize);
    observer.observe(element);
    resize();
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.code === 'Space' && !(event.target instanceof HTMLInputElement)) { event.preventDefault(); setSpaceDown(true); }
    };
    const onUp = (event: KeyboardEvent) => { if (event.code === 'Space') setSpaceDown(false); };
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onUp);
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('keyup', onUp); };
  }, []);

  useEffect(() => {
    if (rendererError) return;
    const renderer = rendererRef.current;
    if (!renderer || !canvasRef.current || viewSize.width === 0) return;
    // the print pass is heavier than plain artwork, so its interactive preview is capped lower; exports are full resolution
    const previewLimit = printFinish?.enabled ? 1100 : 1800;
    const factor = Math.min(1, previewLimit / width, previewLimit / height);
    const previewWidth = Math.max(32, Math.round(width * factor));
    const previewHeight = Math.max(32, Math.round(height * factor));
    const frame = window.requestAnimationFrame(() => {
      onRenderingChange(true);
      try {
        renderer.render({ generator, params, seed, width: previewWidth, height: previewHeight, fullWidth: width, fullHeight: height });
        setPreviewVersion((value) => value + 1);
        onRenderingChange(false);
      } catch (error) {
        setRendererError(error instanceof Error ? error.message : 'The preview failed to render.');
        onRenderingChange(false);
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, [generator, height, onRenderingChange, params, rendererError, seed, viewSize.width, width]);

  useEffect(() => {
    const canvas = overlayRef.current;
    if (!canvas) return;
    const factor = Math.min(1, 1800 / width, 1800 / height);
    const previewWidth = Math.max(32, Math.round(width * factor));
    const previewHeight = Math.max(32, Math.round(height * factor));
    if (canvas.width !== previewWidth) canvas.width = previewWidth;
    if (canvas.height !== previewHeight) canvas.height = previewHeight;
    const context = canvas.getContext('2d');
    if (!context) return;
    context.clearRect(0, 0, previewWidth, previewHeight);
    if (printFinish?.enabled) {
      // Print Finish preview: flatten what is printed, run the GL print pass, draw the rest on top.
      const { printed, rest } = splitPrintLayers(layers, printFinish);
      const flat = flatCanvasRef.current ?? (flatCanvasRef.current = document.createElement('canvas'));
      flat.width = previewWidth;
      flat.height = previewHeight;
      const flatContext = flat.getContext('2d');
      if (flatContext) {
        drawDesignLayers(flatContext, previewWidth, previewHeight, width, height, printed, true, canvasRef.current ?? undefined);
        try {
          context.drawImage(renderPrintPreview(flat, printFinish, previewWidth, previewHeight), 0, 0);
          drawDesignLayers(context, previewWidth, previewHeight, width, height, rest, true, canvasRef.current ?? undefined);
          return;
        } catch (error) {
          setRendererError(error instanceof Error ? error.message : 'Print Finish could not render.');
        }
      }
    }
    drawDesignLayers(context, previewWidth, previewHeight, width, height, layers, true, canvasRef.current ?? undefined, previewPaperLookup);
  }, [assetVersion, height, layers, previewVersion, printFinish, width]);

  useEffect(() => {
    const refresh = () => setAssetVersion((value) => value + 1);
    window.addEventListener('elaris-asset-loaded', refresh);
    return () => window.removeEventListener('elaris-asset-loaded', refresh);
  }, []);

  useEffect(() => {
    const onFullscreenChange = () => { if (!document.fullscreenElement && fullPreview) onExitFullPreview(); };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange);
  }, [fullPreview, onExitFullPreview]);

  const fitScale = Math.min((viewSize.width - 96) / width, (viewSize.height - 116) / height);
  const overlayLayer = selectedLayer && selectedLayer.kind !== 'artwork' ? selectedLayer : undefined;

  const startDrag = (event: React.PointerEvent<HTMLDivElement>, layer: DesignLayer) => {
    if (layer.locked) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    useEditorStore.getState().beginEdit();
    dragging.current = { id: layer.id, x: layer.x, y: layer.y, startX: event.clientX, startY: event.clientY, width: display.width, height: display.height };
  };
  const moveDrag = (event: React.PointerEvent<HTMLDivElement>) => {
    const active = dragging.current;
    if (!active) return;
    let dx = (event.clientX - active.startX) / active.width;
    let dy = (event.clientY - active.startY) / active.height;
    if (event.shiftKey) {
      if (Math.abs(dx) > Math.abs(dy)) dy = 0;
      else dx = 0;
    }
    useEditorStore.getState().updateLayer(active.id, { x: Math.max(0, Math.min(1, active.x + dx)), y: Math.max(0, Math.min(1, active.y + dy)) }, false);
  };
  const stopDrag = () => { dragging.current = null; };
  const beginPan = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!(event.button === 1 || spaceDown)) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    panStart.current = { x: event.clientX, y: event.clientY, startX: pan.x, startY: pan.y };
  };
  const movePan = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!panStart.current) return;
    setPan({ x: panStart.current.startX + event.clientX - panStart.current.x, y: panStart.current.startY + event.clientY - panStart.current.y });
  };

  return <div ref={viewRef} className={`canvas-viewport ${checker ? 'checkerboard' : ''} ${fullPreview ? 'immersive' : ''}`} onPointerDown={beginPan} onPointerMove={movePan} onPointerUp={() => { panStart.current = null; }}>
    {!fullPreview && <div className="canvas-controls">
      <div className="canvas-control-group"><button title="Fit to viewport" aria-label="Fit to viewport" onClick={() => { setZoom(1); setPan({ x: 0, y: 0 }); }}>Fit</button><span className="control-rule" /><button title="Actual size" aria-label="Actual size" onClick={() => setZoom(1 / Math.max(fitScale, 0.001))}>100%</button></div>
      <div className="canvas-control-group"><button className={guides ? 'active' : ''} title="Toggle alignment guides" aria-label="Toggle alignment guides" onClick={() => setGuides((value) => !value)}><Settings2 size={14} /></button><button className={checker ? 'active' : ''} title="Checkerboard background" aria-label="Checkerboard background" onClick={() => setChecker((value) => !value)}><span className="checker-icon" /></button><button title="Fullscreen preview" aria-label="Fullscreen preview" onClick={() => { onEnterFullPreview(); void viewRef.current?.requestFullscreen?.(); }}><Maximize2 size={14} /></button></div>
    </div>}
    {fullPreview && <button className="exit-fullscreen" onClick={() => { onExitFullPreview(); if (document.fullscreenElement) void document.exitFullscreen(); }}><X size={15} /> Exit preview</button>}
    {!rendererError && <div className="artboard-wrap" style={{ width: display.width, height: display.height, transform: `translate(${pan.x}px, ${pan.y}px)`, cursor: spaceDown ? 'grab' : undefined }}>
      <div className={`artboard ${checker ? 'checkerboard' : ''}`} style={{ width: display.width, height: display.height }}>
        <canvas ref={canvasRef} className="artwork-canvas" aria-label={`${GENERATOR_BY_ID[generator].name} artwork preview`} />
        <canvas ref={overlayRef} className="artwork-overlay" />
        {guides && <div className="alignment-guides"><span /><span /><i /><i /></div>}
        {overlayLayer && <div
          className={`selection-outline ${overlayLayer.kind === 'shape' ? 'shape-selection' : overlayLayer.kind === 'solid' ? 'fill-selection' : ''} ${overlayLayer.locked ? 'locked' : ''}`}
          style={{ left: `${overlayLayer.x * 100}%`, top: `${overlayLayer.y * 100}%`, transform: `translate(-50%, -50%) rotate(${overlayLayer.rotation}deg)`, width: overlayLayer.kind === 'shape' ? '32%' : overlayLayer.kind === 'solid' ? '100%' : '80%', height: overlayLayer.kind === 'shape' ? '32%' : overlayLayer.kind === 'solid' ? '100%' : `${Math.max(32, (overlayLayer.fontSize ?? 120) * 1.35 * display.scale)}px` }}
          onPointerDown={(event) => startDrag(event, overlayLayer)} onPointerMove={moveDrag} onPointerUp={stopDrag} onPointerCancel={stopDrag} onClick={() => useEditorStore.getState().selectLayer(overlayLayer.id)} role="button" aria-label={`Move ${overlayLayer.name}`} tabIndex={0}
        ><span className="selection-handle" /></div>}
      </div>
    </div>}
    {rendererError && <div className="renderer-error"><div className="renderer-error-mark">!</div><h2>Preview unavailable</h2><p>{rendererError}</p><button onClick={() => window.location.reload()}>Reload editor</button><small>Your work is autosaved on this device.</small></div>}
    {!fullPreview && <div className="canvas-caption"><span className="caption-dot" />{GENERATOR_BY_ID[generator].name}<span className="caption-divider">/</span>{width} × {height} px</div>}
  </div>;
}

function BottomBar({ rendering, zoomPercent, onRandomize, showRandomize, onRandomizeScope, onToggleRandomize }: {
  rendering: boolean; zoomPercent: number; onRandomize: () => void; showRandomize: boolean;
  onRandomizeScope: (scope: RandomizeScope) => void; onToggleRandomize: () => void;
}) {
  const seed = useStore((state) => state.seed);
  const setSeed = useStore((state) => state.setSeed);
  const zoom = useStore((state) => state.zoom);
  const setZoom = useStore((state) => state.setZoom);
  const width = useStore((state) => state.width);
  const height = useStore((state) => state.height);
  const generator = useStore((state) => state.generator);
  const [copyDone, setCopyDone] = useState(false);
  const [seedEdit, setSeedEdit] = useState(String(seed));
  useEffect(() => setSeedEdit(String(seed)), [seed]);
  return <footer className="bottom-bar">
    <div className="bottom-seed"><label htmlFor="seed-input">Seed</label><input id="seed-input" type="number" value={seedEdit} onChange={(event) => setSeedEdit(event.target.value)} onBlur={() => { const value = Number(seedEdit); if (Number.isFinite(value)) setSeed(value); else setSeedEdit(String(seed)); }} onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); }} />
      <button className="quiet-icon copy-seed" title="Copy seed" aria-label="Copy seed" onClick={() => { void navigator.clipboard?.writeText(String(seed)); setCopyDone(true); window.setTimeout(() => setCopyDone(false), 1200); }}>{copyDone ? <Check size={13} /> : <Copy size={13} />}</button>
      <button className="randomize-button" onClick={onRandomize}><Shuffle size={14} /><span>Randomise</span></button>
      <div className="randomize-menu-wrap"><button className={`randomize-more ${showRandomize ? 'active' : ''}`} aria-label="Randomisation options" onClick={onToggleRandomize}><ChevronDown size={14} /></button>
        {showRandomize && <div className="menu-popover random-menu"><b>Randomise</b><button onClick={() => onRandomizeScope('all')}><Shuffle size={14} />Everything</button>{SECTION_ORDER.map((section) => <button key={section} onClick={() => onRandomizeScope(section)}>{section}</button>)}</div>}
      </div>
    </div>
    <div className="bottom-center"><span className="render-status"><i className={rendering ? 'busy' : ''} />{rendering ? 'Rendering' : 'Ready'}</span><span className="bottom-divider" /><span className="bottom-dimension">{width} × {height} px</span></div>
    <div className="bottom-zoom"><button className="quiet-icon" aria-label="Zoom out" onClick={() => setZoom(zoom / 1.2)}><ZoomOut size={14} /></button><button className="zoom-value" aria-label="Current zoom">{zoomPercent}%</button><button className="quiet-icon" aria-label="Zoom in" onClick={() => setZoom(zoom * 1.2)}><ZoomIn size={14} /></button><span className="bottom-divider" /><span className="bottom-generator">{generator}</span></div>
  </footer>;
}

function Inspector() {
  const generatorId = useStore((state) => state.generator);
  const params = useStore((state) => state.params);
  const seed = useStore((state) => state.seed);
  const activeLayerId = useStore((state) => state.selectedLayerId);
  const layers = useStore((state) => state.layers);
  const setParams = useStore((state) => state.setParams);
  const setParam = useStore((state) => state.setParam);
  const toggleLock = useStore((state) => state.toggleLock);
  const locks = useStore((state) => state.locks);
  const updateLayer = useStore((state) => state.updateLayer);
  const selected = layers.find((layer) => layer.id === activeLayerId);
  const definition = GENERATOR_BY_ID[generatorId];
  const [collapsed, setCollapsed] = useState<EditorSection[]>(['Texture', 'Geometry', 'Effects', 'Folds', 'Ageing', 'Advanced']);
  const [showReset, setShowReset] = useState(false);
  const onSetParam = (key: string, value: number | string | boolean, history = true) => history ? setParam(key, value) : setParams({ [key]: value }, false);

  if (selected && selected.kind !== 'artwork') return <aside className="inspector"><div className="inspector-topline"><span>Selected layer</span><button className="quiet-icon" title="Layer options"><MoreHorizontal size={15} /></button></div>
    <div className="inspector-title"><span className={`inspector-type ${selected.kind}`}>{selected.kind === 'text' ? <Type size={17} /> : <Circle size={17} />}</span><div><h1>{selected.name}</h1><small>{selected.kind[0].toUpperCase() + selected.kind.slice(1)} layer</small></div></div>
    <div className="inspector-scroll">
      <SectionHeader title="Transform" />
      <div className="transform-grid">
        <NumberInput label="X" value={selected.x * 100} min={0} max={100} suffix="%" onChange={(value) => updateLayer(selected.id, { x: value / 100 })} />
        <NumberInput label="Y" value={selected.y * 100} min={0} max={100} suffix="%" onChange={(value) => updateLayer(selected.id, { y: value / 100 })} />
        <NumberInput label="Scale" value={selected.scale * 100} min={1} max={500} suffix="%" onChange={(value) => updateLayer(selected.id, { scale: value / 100 })} />
        <NumberInput label="Rotate" value={selected.rotation} min={-180} max={180} suffix="°" onChange={(value) => updateLayer(selected.id, { rotation: value })} />
      </div>
      {selected.kind === 'text' && <>
        <SectionHeader title="Content" />
      <textarea className="text-content" value={selected.content ?? ''} onFocus={() => useEditorStore.getState().beginEdit()} onChange={(event) => updateLayer(selected.id, { content: event.target.value }, false)} aria-label="Text content" rows={3} />
        <div className="control-row control-color-row"><label>Colour</label><input type="color" value={selected.color ?? '#ffffff'} onChange={(event) => updateLayer(selected.id, { color: event.target.value })} /></div>
        <div className="control-row control-select-row"><label>Typeface</label><select value={selected.fontFamily ?? 'Manrope, sans-serif'} onChange={(event) => updateLayer(selected.id, { fontFamily: event.target.value })}><option value="Manrope, sans-serif">Manrope</option><option value="Georgia, serif">Georgia</option><option value="DM Mono, monospace">DM Mono</option><option value="system-ui, sans-serif">System sans</option></select></div>
        <NumberInput label="Size" value={selected.fontSize ?? 120} min={12} max={800} suffix="px" onChange={(value) => updateLayer(selected.id, { fontSize: value })} />
        <div className="control-row control-select-row"><label>Weight</label><select value={selected.fontWeight ?? 500} onChange={(event) => updateLayer(selected.id, { fontWeight: Number(event.target.value) })}><option value={300}>Light</option><option value={400}>Regular</option><option value={500}>Medium</option><option value={600}>Semibold</option><option value={700}>Bold</option></select></div>
        <div className="control-row control-select-row"><label>Alignment</label><select value={selected.align ?? 'center'} onChange={(event) => updateLayer(selected.id, { align: event.target.value as CanvasTextAlign })}><option value="left">Left</option><option value="center">Centre</option><option value="right">Right</option></select></div>
        <NumberInput label="Letter spacing" value={selected.letterSpacing ?? 0} min={-8} max={32} step={0.5} suffix="px" onChange={(value) => updateLayer(selected.id, { letterSpacing: value })} />
      </>}
      {(selected.kind === 'solid' || selected.kind === 'shape') && <div className="control-row control-color-row"><label>Fill</label><input type="color" value={selected.color ?? '#ffffff'} onChange={(event) => updateLayer(selected.id, { color: event.target.value })} /></div>}
      <SectionHeader title="Appearance" />
      <SliderControl label="Opacity" value={selected.opacity} min={0} max={1} step={0.01} onChange={(value) => updateLayer(selected.id, { opacity: value }, false)} beginEdit={() => useEditorStore.getState().beginEdit()} suffix="%" displayFactor={100} />
      <div className="control-row control-select-row"><label>Blend mode</label><select value={selected.blendMode} onChange={(event) => updateLayer(selected.id, { blendMode: event.target.value as DesignLayer['blendMode'] })}>{LAYER_BLEND.map((mode) => <option key={mode} value={mode}>{mode.replace('-', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase())}</option>)}</select></div>
      <div className="control-row control-text-row"><label>Layer name</label><input value={selected.name} onChange={(event) => updateLayer(selected.id, { name: event.target.value })} /></div>
      <div className="inspector-actions"><button onClick={() => useEditorStore.getState().duplicateLayer(selected.id)}><Copy size={14} /> Duplicate</button><button onClick={() => updateLayer(selected.id, { locked: !selected.locked })}>{selected.locked ? <Unlock size={14} /> : <Lock size={14} />}{selected.locked ? 'Unlock' : 'Lock'}</button></div>
      <PrintFinishPanel />
    </div>
  </aside>;

  return <aside className="inspector"><div className="inspector-topline"><span>Generator</span><button className="quiet-icon" title="Reset all settings" onClick={() => setShowReset((value) => !value)}><RotateCcw size={14} /></button>
    {showReset && <div className="menu-popover reset-menu"><b>Reset settings?</b><span>Return {definition.name} to its defaults.</span><button onClick={() => { setParams(createDefaultParams(generatorId)); setShowReset(false); }}>Reset generator</button></div>}
  </div>
    <div className="inspector-title generator-inspector-title"><div className={`generator-symbol ${generatorId}`}><span /></div><div><h1>{definition.name}</h1><small>{definition.description}</small></div></div>
    <div className="inspector-scroll">
      {SECTION_ORDER.map((section) => {
        const items = definition.parameters.filter((parameter) => parameter.section === section);
        if (!items.length) return null;
        const isCollapsed = collapsed.includes(section);
        return <section className={`inspector-section ${isCollapsed ? 'collapsed' : ''}`} key={section}>
          <div className="inspector-section-head"><button onClick={() => setCollapsed((value) => value.includes(section) ? value.filter((item) => item !== section) : [...value, section])}><ChevronDown size={13} /><span>{section}</span></button><button className="quiet-icon" title={`Reset ${section.toLowerCase()}`} onClick={() => { const reset = Object.fromEntries(items.map((parameter) => [parameter.id, definition.defaults[parameter.id]])); setParams(reset); }}><RotateCcw size={12} /></button></div>
          {!isCollapsed && <div className="section-content">
            {section === 'Colours' && <GradientEditor params={params} colorKeys={generatorId === 'eclipse' ? ['color1', 'color2', 'color3', 'highlight'] : undefined} allowElliptical={generatorId === 'eclipse'} onChange={(key, value, history = true) => onSetParam(key, value, history)} />}
            {items.map((parameter) => <ParameterControl key={parameter.id} definition={parameter} value={params[parameter.id]} locked={locks.includes(parameter.id)} paletteLocked={locks.includes('palette')} onChange={(value, history = true) => onSetParam(parameter.id, value, history)} onToggleLock={() => toggleLock(parameter.id)} onTogglePaletteLock={() => toggleLock('palette')} />)}
          </div>}
        </section>;
      })}
      {selected?.kind === 'artwork' && <section className="artwork-layer-controls">
        <SectionHeader title="Artwork layer" />
        <div className="transform-grid">
          <NumberInput label="X" value={selected.x * 100} min={0} max={100} suffix="%" onChange={(value) => updateLayer(selected.id, { x: value / 100 })} />
          <NumberInput label="Y" value={selected.y * 100} min={0} max={100} suffix="%" onChange={(value) => updateLayer(selected.id, { y: value / 100 })} />
          <NumberInput label="Scale" value={selected.scale * 100} min={1} max={500} suffix="%" onChange={(value) => updateLayer(selected.id, { scale: value / 100 })} />
          <NumberInput label="Rotate" value={selected.rotation} min={-180} max={180} suffix="°" onChange={(value) => updateLayer(selected.id, { rotation: value })} />
        </div>
        <SliderControl label="Opacity" value={selected.opacity} min={0} max={1} step={0.01} onChange={(value) => updateLayer(selected.id, { opacity: value }, false)} beginEdit={() => useEditorStore.getState().beginEdit()} suffix="%" displayFactor={100} />
        <div className="inspector-actions"><button onClick={() => updateLayer(selected.id, { visible: !selected.visible })}>{selected.visible ? <EyeOff size={14} /> : <Eye size={14} />}{selected.visible ? 'Hide artwork' : 'Show artwork'}</button><button onClick={() => updateLayer(selected.id, { locked: !selected.locked })}>{selected.locked ? <Unlock size={14} /> : <Lock size={14} />}{selected.locked ? 'Unlock' : 'Lock'}</button></div>
      </section>}
      <PrintFinishPanel />
      <div className="inspector-footer"><span className="inspector-seed-dot" />Seed <b>{seed}</b><button className="quiet-icon" aria-label="Randomise this generator" title="Randomise everything" onClick={() => useEditorStore.getState().randomize('all')}><Shuffle size={14} /></button></div>
    </div>
  </aside>;
}

function SectionHeader({ title }: { title: string }) { return <div className="inspector-section-head fixed"><span>{title}</span><span className="head-rule" /></div>; }

function GradientEditor({ params, onChange, colorKeys, allowElliptical = false }: { params: ParameterValues; onChange: (id: string, value: number | string, history?: boolean) => void; colorKeys?: string[]; allowElliptical?: boolean }) {
  const stops = colorKeys ?? ['background', 'color1', 'color2', 'color3'];
  const colors = stops.map((key) => typeof params[key] === 'string' ? params[key] as string : '#000000');
  const [selected, setSelected] = useState(1);
  const count = clamp(Math.round(typeof params.stopCount === 'number' ? params.stopCount : 4), 2, 4);
  const indexes = count === 2 ? [0, 3] : count === 3 ? [0, 1, 3] : [0, 1, 2, 3];
  const visibleSelected = indexes.includes(selected) ? selected : indexes[0];
  const positionOf = (index: number) => Number(params[`stop${index}`] ?? index / 3);
  const positions = indexes.map((index) => positionOf(index));
  const cssGradient = `linear-gradient(${Number(params.gradientRotation ?? 90)}deg, ${indexes.map((index) => `${colors[index]} ${Math.round(positionOf(index) * 100)}%`).join(', ')})`;
  const selectedPosition = positionOf(visibleSelected);
  const startStopDrag = (event: React.PointerEvent<HTMLButtonElement>, index: number) => {
    setSelected(index);
    if (index === 0 || index === 3) return;
    useEditorStore.getState().beginEdit();
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const dragStop = (event: React.PointerEvent<HTMLButtonElement>, index: number) => {
    if (!event.buttons || index === 0 || index === 3) return;
    const rect = event.currentTarget.parentElement?.getBoundingClientRect();
    if (!rect) return;
    const position = clamp((event.clientX - rect.left) / rect.width, 0.02, 0.98);
    const order = indexes.indexOf(index);
    const lower = order > 0 ? positionOf(indexes[order - 1]) + 0.025 : 0;
    const upper = order < indexes.length - 1 ? positionOf(indexes[order + 1]) - 0.025 : 1;
    onChange(`stop${index}`, clamp(position, lower, upper), false);
  };
  return <div className="gradient-editor">
    <div className="gradient-track-wrap"><div className="gradient-track" style={{ background: cssGradient }} />{indexes.map((index) => <button key={stops[index]} className={`gradient-stop ${visibleSelected === index ? 'active' : ''}`} style={{ left: `${positionOf(index) * 100}%`, backgroundColor: colors[index] }} aria-label={`Select gradient stop ${index + 1}`} onPointerDown={(event) => startStopDrag(event, index)} onPointerMove={(event) => dragStop(event, index)} onClick={() => setSelected(index)} />)}</div>
    <div className="gradient-edit-row"><input className="gradient-color-input" type="color" value={colors[visibleSelected]} aria-label="Selected stop colour" onFocus={() => useEditorStore.getState().beginEdit()} onChange={(event) => onChange(stops[visibleSelected], event.target.value, false)} /><span>Stop {indexes.indexOf(visibleSelected) + 1}</span><label className="gradient-position">Position <input aria-label="Gradient stop position" type="number" min={0} max={100} value={Math.round(selectedPosition * 100)} disabled={visibleSelected === 0 || visibleSelected === 3} onChange={(event) => {
      const position = clamp(Number(event.target.value) / 100, 0, 1);
      const order = indexes.indexOf(visibleSelected);
      const lower = order > 0 ? positions[order - 1] + 0.025 : 0;
      const upper = order < positions.length - 1 ? positions[order + 1] - 0.025 : 1;
      onChange(`stop${visibleSelected}`, clamp(position, lower, upper));
    }} />%</label><label className="gradient-opacity">Opacity <input type="range" min={0} max={1} step={0.01} value={Number(params[`stopOpacity${visibleSelected}`] ?? 1)} onPointerDown={() => useEditorStore.getState().beginEdit()} onChange={(event) => onChange(`stopOpacity${visibleSelected}`, Number(event.target.value), false)} /></label></div>
    <div className="gradient-type-row"><select value={String(params.gradientType ?? 'linear')} aria-label="Gradient type" onChange={(event) => onChange('gradientType', event.target.value)}><option value="linear">Linear</option><option value="radial">Radial</option><option value="angular">Angular</option>{allowElliptical && <option value="elliptical">Elliptical</option>}</select><label>Angle <input type="number" value={Number(params.gradientRotation ?? 90)} min={0} max={360} onChange={(event) => onChange('gradientRotation', clamp(Number(event.target.value), 0, 360))} />°</label><span className="gradient-count"><button title="Remove stop" aria-label="Remove gradient stop" disabled={count <= 2} onClick={() => { onChange('stopCount', count - 1); setSelected(0); }}>−</button>{count}<button title="Add stop" aria-label="Add gradient stop" disabled={count >= 4} onClick={() => { onChange('stopCount', count + 1); setSelected(count === 2 ? 1 : 2); }}>+</button></span></div>
  </div>;
}

function ParameterControl({ definition, value, locked, paletteLocked, onChange, onToggleLock, onTogglePaletteLock }: {
  definition: ParameterDefinition; value: number | string | boolean | undefined; locked: boolean; paletteLocked: boolean;
  onChange: (value: number | string | boolean, history?: boolean) => void; onToggleLock: () => void; onTogglePaletteLock: () => void;
}) {
  if (definition.kind === 'color') return <div className="color-control">
    <label htmlFor={`color-${definition.id}`}>{definition.label}</label>
    <div className="color-edit"><span className="color-swatch"><input id={`color-${definition.id}`} type="color" value={typeof value === 'string' ? value : '#000000'} onChange={(event) => onChange(event.target.value)} /></span><input className="color-value" value={typeof value === 'string' ? value.toUpperCase() : '#000000'} aria-label={`${definition.label} hex value`} onChange={(event) => onChange(normalizeHex(event.target.value))} maxLength={7} /></div>
    {definition.id === 'background' && <button className={`parameter-lock ${paletteLocked ? 'locked' : ''}`} title="Lock entire colour palette" aria-label="Lock colour palette" onClick={onTogglePaletteLock}>{paletteLocked ? <Lock size={12} /> : <Unlock size={12} />}</button>}
  </div>;
  if (definition.kind === 'toggle') return <div className="toggle-control"><span>{definition.label}</span><button className={`toggle ${value ? 'on' : ''}`} role="switch" aria-checked={Boolean(value)} aria-label={definition.label} onClick={() => onChange(!value)}><i /></button></div>;
  if (definition.kind === 'select') return <div className="control-row control-select-row"><label>{definition.label}</label><select value={String(value ?? '')} onChange={(event) => onChange(event.target.value)}>{(definition.options ?? []).map((option) => <option key={option}>{option}</option>)}</select><button className={`parameter-lock ${locked ? 'locked' : ''}`} title={locked ? 'Unlock parameter' : 'Lock parameter'} aria-label={locked ? `Unlock ${definition.label}` : `Lock ${definition.label}`} onClick={onToggleLock}>{locked ? <Lock size={11} /> : <Unlock size={11} />}</button></div>;
  if (definition.kind === 'number') return <NumberInput label={definition.label} value={typeof value === 'number' ? value : 0} min={definition.min} max={definition.max} step={definition.step} suffix={definition.suffix} onChange={(next) => onChange(next)} />;
  const min = definition.min ?? 0;
  const max = definition.max ?? 1;
  const step = definition.step ?? 0.01;
  return <SliderControl label={definition.label} value={typeof value === 'number' ? value : min} min={min} max={max} step={step} suffix={definition.suffix} onChange={(next) => onChange(next, false)} beginEdit={() => useEditorStore.getState().beginEdit()} lock={locked} onToggleLock={onToggleLock} />;
}

function normalizeHex(value: string): string {
  if (/^#[0-9a-fA-F]{6}$/.test(value)) return value;
  if (/^#[0-9a-fA-F]{3}$/.test(value)) return `#${value.slice(1).split('').map((part) => part + part).join('')}`;
  return '#000000';
}

export function SliderControl({ label, value, min, max, step, onChange, beginEdit, suffix, lock, onToggleLock, displayFactor = 1 }: {
  label: string; value: number; min: number; max: number; step: number; onChange: (value: number) => void; beginEdit: () => void;
  suffix?: string; lock?: boolean; onToggleLock?: () => void; displayFactor?: number;
}) {
  const [editing, setEditing] = useState(false);
  const [numeric, setNumeric] = useState(String(roundValue(value * displayFactor, step * displayFactor)));
  const valueText = roundValue(value * displayFactor, step * displayFactor);
  useEffect(() => { if (!editing) setNumeric(String(valueText)); }, [editing, valueText]);
  return <div className="slider-control">
    <div className="slider-heading"><label>{label}</label><div className="slider-values"><input aria-label={`${label} value`} type="number" min={min * displayFactor} max={max * displayFactor} step={step * displayFactor} value={numeric} onFocus={() => { beginEdit(); setEditing(true); }} onChange={(event) => { setNumeric(event.target.value); const next = Number(event.target.value); if (Number.isFinite(next)) onChange(clamp(next / displayFactor, min, max)); }} onBlur={() => { const next = Number(numeric) / displayFactor; if (Number.isFinite(next)) { const safe = clamp(next, min, max); onChange(safe); setNumeric(String(roundValue(safe * displayFactor, step * displayFactor))); } else setNumeric(String(valueText)); setEditing(false); }} onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); }} />{suffix && <span>{suffix}</span>}</div>{onToggleLock && <button className={`parameter-lock ${lock ? 'locked' : ''}`} title={lock ? 'Unlock parameter' : 'Lock parameter'} aria-label={lock ? `Unlock ${label}` : `Lock ${label}`} onClick={onToggleLock}>{lock ? <Lock size={11} /> : <Unlock size={11} />}</button>}</div>
    <input className="range-input" type="range" aria-label={label} min={min} max={max} step={step} value={value} onPointerDown={beginEdit} onKeyDown={(event) => { if (event.key.startsWith('Arrow')) beginEdit(); }} onChange={(event) => onChange(Number(event.target.value))} style={{ '--range-progress': `${(value - min) / (max - min) * 100}%` } as React.CSSProperties} />
  </div>;
}

function roundValue(value: number, step: number) {
  const precision = step < 1 ? Math.min(3, (String(step).split('.')[1] ?? '').length) : 0;
  return Number(value.toFixed(precision));
}
function clamp(value: number, min: number, max: number) { return Math.max(min, Math.min(max, value)); }

function NumberInput({ label, value, min, max, step = 1, suffix, onChange }: { label: string; value: number; min?: number; max?: number; step?: number; suffix?: string; onChange: (value: number) => void }) {
  const [raw, setRaw] = useState(String(roundValue(value, step)));
  useEffect(() => setRaw(String(roundValue(value, step))), [value, step]);
  return <div className="control-row numeric-control"><label>{label}</label><div className="number-entry"><input type="number" value={raw} min={min} max={max} step={step} onChange={(event) => setRaw(event.target.value)} onBlur={() => { const next = Number(raw); if (Number.isFinite(next)) { const safe = clamp(next, min ?? -Infinity, max ?? Infinity); onChange(safe); setRaw(String(safe)); } else setRaw(String(value)); }} />{suffix && <span>{suffix}</span>}</div></div>;
}

function SizeDialog({ width, height, onClose }: { width: number; height: number; onClose: () => void }) {
  const setCanvasSize = useStore((state) => state.setCanvasSize);
  const [w, setW] = useState(width);
  const [h, setH] = useState(height);
  const [scaleContent, setScaleContent] = useState(true);
  return <div className="modal-scrim" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><section className="modal-card size-modal" role="dialog" aria-modal="true" aria-labelledby="size-title">
    <div className="modal-heading"><div><span className="modal-kicker">Canvas setup</span><h2 id="size-title">Canvas dimensions</h2></div><button className="quiet-icon" aria-label="Close" onClick={onClose}><X size={16} /></button></div>
    <div className="size-presets">{['Landscape', 'Full HD', '4K', 'Square', 'Portrait', 'Story', 'Social card'].map((label) => {
      const preset = (awaitlessCanvasPreset(label));
      return <button key={label} className={w === preset.width && h === preset.height ? 'selected' : ''} onClick={() => { setW(preset.width); setH(preset.height); }}><span>{label}</span><small>{preset.width} × {preset.height}</small></button>;
    })}</div>
    <div className="size-custom"><NumberInput label="Width" value={w} min={16} max={32768} suffix="px" onChange={setW} /><NumberInput label="Height" value={h} min={16} max={32768} suffix="px" onChange={setH} /></div>
    <label className="check-row"><input type="checkbox" checked={scaleContent} onChange={(event) => setScaleContent(event.target.checked)} /><span>Scale and reposition artwork to fit</span></label>
    <div className="modal-footer"><button className="subtle-button" onClick={onClose}>Cancel</button><button className="primary-button" onClick={() => { setCanvasSize(w, h, scaleContent); onClose(); }}>Apply size</button></div>
  </section></div>;
}

function awaitlessCanvasPreset(name: string) {
  const presets: Record<string, { width: number; height: number }> = {
    Landscape: { width: 1600, height: 900 }, 'Full HD': { width: 1920, height: 1080 }, '4K': { width: 3840, height: 2160 },
    Square: { width: 1600, height: 1600 }, Portrait: { width: 1080, height: 1350 }, Story: { width: 1080, height: 1920 }, 'Social card': { width: 1200, height: 630 },
  };
  return presets[name] ?? presets.Square;
}

function VariationDialog({ onClose }: { onClose: () => void }) {
  const generator = useStore((state) => state.generator);
  const seed = useStore((state) => state.seed);
  const params = useStore((state) => state.params);
  const locks = useStore((state) => state.locks);
  const variations = useMemo(() => createVariations(generator, seed, params, locks), [generator, locks, params, seed]);
  const applyVariation = useStore((state) => state.applyVariation);
  return <div className="modal-scrim" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="modal-card variation-modal" role="dialog" aria-modal="true" aria-labelledby="variation-title">
      <div className="modal-heading"><div><span className="modal-kicker">Seeded explorations</span><h2 id="variation-title">Choose a variation</h2></div><button className="quiet-icon" aria-label="Close" onClick={onClose}><X size={16} /></button></div>
      <p className="variation-description">Six related compositions, generated from seed {seed}. Your locked settings stay in place.</p>
      <div className="variation-grid">{variations.map((variation, index) => <button className="variation-tile" key={variation.seed} onClick={() => { applyVariation(variation.seed, variation.params); onClose(); }}>
        <PreviewThumb generator={generator} seed={variation.seed} params={variation.params} width={480} height={340} />
        <span><b>Variation {index + 1}</b><small>Seed {variation.seed}</small></span>
      </button>)}</div>
      <div className="modal-footer"><button className="subtle-button" onClick={onClose}>Close</button></div>
    </section>
  </div>;
}

function ExportDialog({ onClose, onDone }: { onClose: () => void; onDone: (message: string) => void }) {
  const printFinish = useStore((value) => value.printFinish);
  const generator = useStore((value) => value.generator);
  const seed = useStore((value) => value.seed);
  const params = useStore((value) => value.params);
  const width = useStore((value) => value.width);
  const height = useStore((value) => value.height);
  const layers = useStore((value) => value.layers);
  const designName = useStore((value) => value.designName);
  const [format, setFormat] = useState<'png' | 'jpeg' | 'webp' | 'json'>('png');
  const [w, setW] = useState(width);
  const [h, setH] = useState(height);
  const [quality, setQuality] = useState(0.92);
  const [filename, setFilename] = useState(designName.toLowerCase().replace(/\s+/g, '-'));
  const [backgroundOnly, setBackgroundOnly] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');
  const [working, setWorking] = useState(false);
  const exportNow = async () => {
    setError('');
    setWorking(true);
    try {
      if (format === 'json') {
        const document = createDocument({ name: designName, generator, seed, params, width, height, layers, ...(printFinish ? { printFinish } : {}) });
        downloadBlob(new Blob([JSON.stringify(document, null, 2)], { type: 'application/json' }), `${filename || 'elaris-study'}.json`);
      } else {
        const blob = await renderExport({ generator, params, seed, width: w, height: h, layers, format, quality, filename, backgroundOnly, print: printFinish }, (value) => setProgress(value));
        const extension = format === 'jpeg' ? 'jpg' : format;
        downloadBlob(blob, `${filename || 'elaris-study'}.${extension}`);
      }
      onDone(format === 'json' ? 'Editable design exported' : 'Artwork exported');
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Export failed. Try a smaller canvas size.');
    } finally { setWorking(false); }
  };
  return <div className="modal-scrim" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !working) onClose(); }}><section className="modal-card export-modal" role="dialog" aria-modal="true" aria-labelledby="export-title">
    <div className="modal-heading"><div><span className="modal-kicker">Export artwork</span><h2 id="export-title">Prepare your file</h2></div><button className="quiet-icon" aria-label="Close" onClick={onClose} disabled={working}><X size={16} /></button></div>
    <div className="export-format-row">{(['png', 'jpeg', 'webp', 'json'] as const).map((item) => <button key={item} className={format === item ? 'selected' : ''} onClick={() => setFormat(item)}>{item === 'jpeg' ? 'JPEG' : item === 'json' ? 'Design JSON' : item.toUpperCase()}</button>)}</div>
    {format !== 'json' && <>
      <div className="export-size-row"><NumberInput label="Width" value={w} min={16} max={32768} suffix="px" onChange={setW} /><span className="dimension-x">×</span><NumberInput label="Height" value={h} min={16} max={32768} suffix="px" onChange={setH} /></div>
      {(format === 'jpeg' || format === 'webp') && <SliderControl label="Quality" value={quality} min={0.1} max={1} step={0.01} onChange={setQuality} beginEdit={() => undefined} />}
      <label className="check-row"><input type="checkbox" checked={backgroundOnly} onChange={(event) => setBackgroundOnly(event.target.checked)} /><span>Background only <small>Exclude text and graphic layers</small></span></label>
    </>}
    <div className="control-row control-text-row filename-row"><label>Filename</label><div className="filename-entry"><input value={filename} onChange={(event) => setFilename(event.target.value)} /><span>.{format === 'jpeg' ? 'jpg' : format}</span></div></div>
    {working && <div className="export-progress"><span style={{ width: `${Math.max(3, progress * 100)}%` }} /><small>{format === 'json' ? 'Preparing design file…' : `Rendering at ${w} × ${h} px · ${Math.round(progress * 100)}%`}</small></div>}
    {error && <div className="inline-error" role="alert"><b>Export failed</b><span>{error}</span></div>}
    <div className="modal-footer"><button className="subtle-button" onClick={onClose} disabled={working}>Cancel</button><button className="primary-button" onClick={() => void exportNow()} disabled={working}><Download size={14} />{working ? 'Rendering…' : 'Export file'}</button></div>
  </section></div>;
}
