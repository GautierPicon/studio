import { X } from 'lucide-react';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { drawDesignLayers, isPaperLayer, previewPaperLookup, renderPrintPreview, splitPrintLayers } from '../../core/export/exportArtwork';
import { GENERATOR_BY_ID } from '../../core/generators';
import { ArtworkRenderer } from '../../core/renderer/renderer';
import { useEditorStore } from '../../store/editorStore';
import type { DesignLayer } from '../../types/design';
import { CanvasToolbar } from './CanvasToolbar';
import { GRID_DIVISIONS, useView } from './viewStore';

/** Space around the artboard inside the viewport, in px. */
const VIEW_MARGIN = { x: 96, y: 150 };
const PREVIEW_LIMIT = 1800;
const PRINT_PREVIEW_LIMIT = 1100;
const RES_STEP = 128;
/** Share of the window the lightbox preview fills. */
const PREVIEW_FILL = 0.88;
/** Smallest tap target for a layer, in artboard px. */
const HIT_MIN = 28;
/** Screen px within which a dragged layer locks to the artboard's centre lines. */
const CENTRE_SNAP_PX = 6;
/** Pointer travel (px) beyond which a press counts as a drag, not a tap. */
const TAP_SLOP = 4;
/** Zoom per wheel delta unit for ctrl/pinch zoom. */
const WHEEL_ZOOM_SPEED = 0.01;

const previewSize = (width: number, height: number, limit: number) => {
  const factor = Math.min(1, limit / width, limit / height);
  return { width: Math.max(32, Math.round(width * factor)), height: Math.max(32, Math.round(height * factor)) };
};

/** On-screen outline for a selected layer, as a fraction of the artboard. */
function outlineBox(layer: DesignLayer, display: { width: number; height: number; scale: number }) {
  const short = Math.min(display.width, display.height);
  let w = display.width * 0.8;
  let h = Math.max(32, (layer.fontSize ?? 120) * 1.35 * display.scale);
  if (layer.kind === 'shape') {
    const size = (layer.size ?? 0.32) * short;
    w = size; h = layer.shape === 'line' ? Math.max(14, (layer.thickness ?? 0.08) * size) : size;
  } else if (layer.kind === 'solid') { w = display.width; h = display.height; }
  else if (layer.kind === 'image' || layer.kind === 'logo') { w = h = short * 0.54; }
  const factor = layer.kind === 'solid' ? 1 : layer.scale;
  return { width: w * factor, height: h * factor };
}

/** Layers that can be picked by tapping them on the canvas. */
const pickable = (layer: DesignLayer) => layer.visible && layer.kind !== 'artwork' && layer.kind !== 'texture' && layer.kind !== 'solid' && !isPaperLayer(layer);

/** Topmost pickable layer under a point given in artboard display px. */
function layerAt(layers: DesignLayer[], display: { width: number; height: number; scale: number }, px: number, py: number) {
  for (let index = layers.length - 1; index >= 0; index--) {
    const layer = layers[index];
    if (!pickable(layer)) continue;
    const box = outlineBox(layer, display);
    const angle = (-layer.rotation * Math.PI) / 180;
    const dx = px - layer.x * display.width;
    const dy = py - layer.y * display.height;
    const lx = dx * Math.cos(angle) - dy * Math.sin(angle);
    const ly = dx * Math.sin(angle) + dy * Math.cos(angle);
    if (Math.abs(lx) <= Math.max(box.width, HIT_MIN) / 2 && Math.abs(ly) <= Math.max(box.height, HIT_MIN) / 2) return layer;
  }
  return undefined;
}

export function CanvasWorkspace() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null);
  const viewRef = useRef<HTMLDivElement>(null);
  const flatRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<ArtworkRenderer | null>(null);
  const dragging = useRef<{ id: string; x: number; y: number; startX: number; startY: number; width: number; height: number } | null>(null);
  const [lingering, setLingering] = useState(false);
  const wasPreviewing = useRef(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const [lift, setLift] = useState({ x: 0, y: 0, scale: 1 });
  const [rendererError, setRendererError] = useState('');
  const [viewSize, setViewSize] = useState({ width: 0, height: 0 });
  const [assetVersion, setAssetVersion] = useState(0);
  const [previewVersion, setPreviewVersion] = useState(0);
  const generator = useEditorStore((state) => state.generator);
  const params = useEditorStore((state) => state.params);
  const seed = useEditorStore((state) => state.seed);
  const width = useEditorStore((state) => state.width);
  const height = useEditorStore((state) => state.height);
  const layers = useEditorStore((state) => state.layers);
  const printFinish = useEditorStore((state) => state.printFinish);
  const selectedLayerId = useEditorStore((state) => state.selectedLayerId);
  const { fullPreview, zoom, pan, showGrid, set: setView } = useView();
  const [guides, setGuides] = useState({ x: false, y: false });
  const press = useRef({ x: 0, y: 0, moved: false });
  const panning = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);
  const selectedLayer = layers.find((layer) => layer.id === selectedLayerId);

  const { display } = useMemo(() => {
    const margin = VIEW_MARGIN;
    const fit = Math.max(0.01, Math.min(Math.max(80, viewSize.width - margin.x) / width, Math.max(80, viewSize.height - margin.y) / height));
    const scale = fit;
    return { display: { width: Math.max(32, width * scale), height: Math.max(32, height * scale), scale } };
  }, [height, viewSize.height, viewSize.width, width]);

  // Keep the lightbox stacking order until the close animation has finished.
  useEffect(() => {
    if (fullPreview) { wasPreviewing.current = true; return; }
    if (!wasPreviewing.current) return;
    wasPreviewing.current = false;
    setLingering(true);
    const timer = window.setTimeout(() => setLingering(false), 560);
    return () => window.clearTimeout(timer);
  }, [fullPreview]);

  // Lightbox: glide the artboard from where it sits to the window centre, scaled to fit.
  useLayoutEffect(() => {
    if (!fullPreview) return;
    const place = () => {
      const wrap = wrapRef.current;
      if (!wrap) return;
      const rect = { left: wrap.offsetLeft, top: wrap.offsetTop };
      const own = wrap.offsetParent?.getBoundingClientRect();
      const centreX = (own?.left ?? 0) + rect.left + display.width / 2;
      const centreY = (own?.top ?? 0) + rect.top + display.height / 2;
      const scale = Math.min((window.innerWidth * PREVIEW_FILL) / display.width, (window.innerHeight * PREVIEW_FILL) / display.height);
      setLift({ x: window.innerWidth / 2 - centreX, y: window.innerHeight / 2 - centreY, scale });
    };
    place();
    window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
  }, [fullPreview, display.width, display.height]);

  // Render only as many pixels as are shown (device-pixel aware), in coarse steps so resizing doesn't re-render every frame.
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const shownPx = Math.max(RES_STEP, Math.ceil(Math.max(display.width, display.height) * (fullPreview ? lift.scale : zoom) * dpr / RES_STEP) * RES_STEP);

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
    const measure = () => setViewSize({ width: element.clientWidth, height: element.clientHeight });
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    measure();
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (rendererError) return;
    const renderer = rendererRef.current;
    if (!renderer || !canvasRef.current || viewSize.width === 0) return;
    // the print pass is heavier than plain artwork, so its interactive preview is capped lower; exports are full resolution
    const size = previewSize(width, height, Math.min(shownPx, printFinish?.enabled ? PRINT_PREVIEW_LIMIT : PREVIEW_LIMIT));
    const frame = window.requestAnimationFrame(() => {
      setView({ rendering: true });
      try {
        renderer.render({ generator, params, seed, ...size, fullWidth: width, fullHeight: height });
        setPreviewVersion((value) => value + 1);
      } catch (error) {
        setRendererError(error instanceof Error ? error.message : 'The preview failed to render.');
      }
      setView({ rendering: false });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [generator, height, params, rendererError, seed, setView, shownPx, viewSize.width, width]);

  useEffect(() => {
    const canvas = overlayRef.current;
    if (!canvas) return;
    const size = previewSize(width, height, Math.min(shownPx, PREVIEW_LIMIT));
    if (canvas.width !== size.width) canvas.width = size.width;
    if (canvas.height !== size.height) canvas.height = size.height;
    const context = canvas.getContext('2d');
    if (!context) return;
    context.clearRect(0, 0, size.width, size.height);
    const artwork = canvasRef.current ?? undefined;
    if (printFinish?.enabled) {
      // Print Finish preview: flatten what is printed, run the GL print pass, draw the rest on top.
      const { printed, rest } = splitPrintLayers(layers, printFinish);
      const flat = flatRef.current ?? (flatRef.current = document.createElement('canvas'));
      flat.width = size.width;
      flat.height = size.height;
      const flatContext = flat.getContext('2d');
      if (flatContext) {
        drawDesignLayers(flatContext, size.width, size.height, width, height, printed, true, artwork);
        try {
          context.drawImage(renderPrintPreview(flat, printFinish, size.width, size.height), 0, 0);
          drawDesignLayers(context, size.width, size.height, width, height, rest, true, artwork);
          return;
        } catch (error) {
          setRendererError(error instanceof Error ? error.message : 'Print Finish could not render.');
        }
      }
    }
    drawDesignLayers(context, size.width, size.height, width, height, layers, true, artwork, previewPaperLookup);
  }, [assetVersion, height, layers, previewVersion, printFinish, shownPx, width]);

  useEffect(() => {
    const refresh = () => setAssetVersion((value) => value + 1);
    window.addEventListener('elaris-asset-loaded', refresh);
    return () => window.removeEventListener('elaris-asset-loaded', refresh);
  }, []);

  const overlayLayer = selectedLayer && selectedLayer.kind !== 'artwork' && selectedLayer.kind !== 'texture' && !isPaperLayer(selectedLayer) ? selectedLayer : undefined;
  const outline = overlayLayer ? outlineBox(overlayLayer, display) : undefined;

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
    let dx = (event.clientX - active.startX) / (active.width * zoom);
    let dy = (event.clientY - active.startY) / (active.height * zoom);
    if (event.shiftKey) { if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0; }
    const snapTo = (value: number) => (useView.getState().snap && !event.altKey ? Math.round(value * GRID_DIVISIONS) / GRID_DIVISIONS : value);
    const centre = (value: number, extent: number) => (!event.altKey && Math.abs(value - 0.5) * extent * zoom < CENTRE_SNAP_PX ? 0.5 : value);
    const x = Math.max(0, Math.min(1, centre(snapTo(active.x + dx), active.width)));
    const y = Math.max(0, Math.min(1, centre(snapTo(active.y + dy), active.height)));
    setGuides({ x: x === 0.5, y: y === 0.5 });
    useEditorStore.getState().updateLayer(active.id, { x, y }, false);
  };
  // Wheel / pinch: ctrl or pinch zooms toward the cursor, plain scroll pans.
  useEffect(() => {
    const element = viewRef.current;
    if (!element) return;
    const onWheel = (event: WheelEvent) => {
      if (useView.getState().fullPreview) return;
      event.preventDefault();
      const view = useView.getState();
      if (event.ctrlKey || event.metaKey) {
        const rect = element.getBoundingClientRect();
        const anchor = { x: event.clientX - rect.left - rect.width / 2, y: event.clientY - rect.top - rect.height / 2 };
        view.zoomBy(Math.exp(-event.deltaY * WHEEL_ZOOM_SPEED), anchor);
      } else if (view.zoom !== 1) {
        view.setPan({ x: view.pan.x - event.deltaX, y: view.pan.y - event.deltaY });
      }
    };
    element.addEventListener('wheel', onWheel, { passive: false });
    return () => element.removeEventListener('wheel', onWheel);
  }, []);

  const startPan = (event: React.PointerEvent<HTMLDivElement>) => {
    press.current = { x: event.clientX, y: event.clientY, moved: false };
    if (fullPreview || event.target !== event.currentTarget && !(event.target as HTMLElement).classList.contains('artboard-wrap')) return;
    if (zoom === 1 && event.button !== 1) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    panning.current = { x: event.clientX, y: event.clientY, panX: pan.x, panY: pan.y };
  };
  const movePan = (event: React.PointerEvent<HTMLDivElement>) => {
    if (Math.hypot(event.clientX - press.current.x, event.clientY - press.current.y) > TAP_SLOP) press.current.moved = true;
    const start = panning.current;
    if (start) useView.getState().setPan({ x: start.panX + event.clientX - start.x, y: start.panY + event.clientY - start.y });
  };
  // Tap a layer to select it; tap anywhere else on the stage to deselect.
  const tap = (event: React.MouseEvent<HTMLDivElement>) => {
    if (fullPreview || press.current.moved || (event.target as HTMLElement).closest('.toolbar, .renderer-error, .exit-preview')) return;
    const rect = wrapRef.current?.getBoundingClientRect();
    if (!rect) return;
    const hit = layerAt(layers, display, (event.clientX - rect.left) / zoom, (event.clientY - rect.top) / zoom);
    useEditorStore.getState().selectLayer(hit?.id ?? '');
  };
  const endPan = () => { panning.current = null; };
  const endDrag = () => { dragging.current = null; setGuides({ x: false, y: false }); };
  const exitFullPreview = () => setView({ fullPreview: false });

  return <div ref={viewRef} className={`viewport ${fullPreview || lingering ? 'previewing' : ''} ${zoom !== 1 ? 'zoomed' : ''}`} onPointerDown={startPan} onPointerMove={movePan} onPointerUp={endPan} onPointerCancel={endPan} onClick={tap}>
    <div className={`scrim ${fullPreview ? 'on' : ''}`} onClick={() => setView({ fullPreview: false })} />
    {!rendererError && <div ref={wrapRef} className={`artboard-wrap ${fullPreview || lingering ? 'lifted' : ''}`} style={{ width: display.width, height: display.height, transform: fullPreview ? `translate(${lift.x}px, ${lift.y}px) scale(${lift.scale})` : `translate(${pan.x}px, ${pan.y}px) scale(${zoom})` }}>
      <div className="artboard" style={{ '--zoom': zoom } as React.CSSProperties}>
        <canvas ref={canvasRef} className="artwork-canvas" aria-label={`${GENERATOR_BY_ID[generator].name} artwork preview`} />
        <canvas ref={overlayRef} className="artwork-overlay" />
        {showGrid && !fullPreview && <div className="grid-overlay" style={{ '--grid-cells': GRID_DIVISIONS } as React.CSSProperties} />}
        {overlayLayer && outline && <div className={`selection ${overlayLayer.locked ? 'locked' : ''} ${overlayLayer.kind === 'solid' ? 'dashed' : ''}`} role="button" tabIndex={0} aria-label={`Move ${overlayLayer.name}`}
          style={{ left: `${overlayLayer.x * 100}%`, top: `${overlayLayer.y * 100}%`, width: outline.width, height: outline.height, transform: `translate(-50%, -50%) rotate(${overlayLayer.rotation}deg)` }}
          onPointerDown={(event) => startDrag(event, overlayLayer)} onPointerMove={moveDrag} onPointerUp={endDrag} onPointerCancel={endDrag} />}
        {guides.x && <div className="guide vertical" />}
        {guides.y && <div className="guide horizontal" />}
      </div>
    </div>}
    {rendererError && <div className="renderer-error"><h2>Preview unavailable</h2><p>{rendererError}</p><button type="button" className="btn primary" onClick={() => window.location.reload()}>Reload editor</button><small>Your work is autosaved on this device.</small></div>}
    {fullPreview ? <button type="button" className="btn exit-preview" onClick={exitFullPreview}><X size={14} />Close</button> : <CanvasToolbar />}
  </div>;
}
