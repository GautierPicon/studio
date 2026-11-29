import { X } from 'lucide-react';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { drawDesignLayers, isPaperLayer, previewPaperLookup, renderPrintPreview, splitPrintLayers } from '../../core/export/exportArtwork';
import { isEffectivelyLocked, isEffectivelyVisible, leafLayers, maskSourceIds } from '../../core/layers/tree';
import { animateLayers } from '../../core/animation/layerMotion';
import { layersAtTime, paramsAtTime } from '../../core/animation/keyframes';
import { animatedParams, DEFAULT_ANIMATION, frameCount, grainShiftForFrame, motionUniforms, phaseAtTime } from '../../core/animation/motion';
import { GENERATOR_BY_ID } from '../../core/generators';
import { ArtworkRenderer } from '../../core/renderer/renderer';
import { useEditorStore } from '../../store/editorStore';
import type { DesignLayer } from '../../types/design';
import { CanvasToolbar } from './CanvasToolbar';
import { alignBoxes, distributeBoxes, NO_GUIDES, rotatedExtent, snapAxis, snapTargets, unionBox, type AlignMode, type Box, type DistributeAxis, type Guides } from './snapping';
import { GRID_DIVISIONS, ZOOM_MAX, ZOOM_MIN, useView } from './viewStore';

/** Space around the artboard inside the viewport, in px. */
const VIEW_MARGIN = { x: 96, y: 150 };
const PREVIEW_LIMIT = 1800;
const PRINT_PREVIEW_LIMIT = 1100;
const RES_STEP = 128;
/** Share of the window the lightbox preview fills. */
const PREVIEW_FILL = 0.88;
/** Smallest tap target for a layer, in artboard px. */
const HIT_MIN = 28;
/** Same, for finger taps (screen px). */
const HIT_MIN_TOUCH = 44;
/** Screen px within which a dragged layer locks to guides. */
const SNAP_PX = 6;
/** Preview frame-rate ceiling; the exported file still uses the chosen rate. */
const PREVIEW_FPS_CAP = 30;
/** Snap step for rotating with Shift held, in degrees. */
const ROTATE_STEP = 15;
const MIN_LAYER_SCALE = 0.01;
const MAX_LAYER_SCALE = 10;
/** Share of the viewport a layer fills after zoom-to-selection. */
const FOCUS_FILL = 0.7;
const HANDLES = ['nw', 'ne', 'sw', 'se'] as const;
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
const pickable = (layer: DesignLayer, all: DesignLayer[]) => layer.kind !== 'artwork' && layer.kind !== 'texture' && layer.kind !== 'solid' && layer.kind !== 'group' && !isPaperLayer(layer) && isEffectivelyVisible(all, layer) && !maskSourceIds(all).has(layer.id);

/** Topmost pickable layer under a point given in artboard display px. */
function layerAt(layers: DesignLayer[], display: { width: number; height: number; scale: number }, px: number, py: number, minSize = HIT_MIN) {
  for (let index = layers.length - 1; index >= 0; index--) {
    const layer = layers[index];
    if (!pickable(layer, layers)) continue;
    const box = outlineBox(layer, display);
    const angle = (-layer.rotation * Math.PI) / 180;
    const dx = px - layer.x * display.width;
    const dy = py - layer.y * display.height;
    const lx = dx * Math.cos(angle) - dy * Math.sin(angle);
    const ly = dx * Math.sin(angle) + dy * Math.cos(angle);
    if (Math.abs(lx) <= Math.max(box.width, minSize) / 2 && Math.abs(ly) <= Math.max(box.height, minSize) / 2) return layer;
  }
  return undefined;
}

export function CanvasWorkspace() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null);
  const viewRef = useRef<HTMLDivElement>(null);
  const flatRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<ArtworkRenderer | null>(null);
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
  const storedLayers = useEditorStore((state) => state.layers);
  const printFinish = useEditorStore((state) => state.printFinish);
  const { fullPreview, zoom, pan, showGrid, playing, time, timelineOpen, set: setView } = useView();
  const animation = useEditorStore((state) => state.animation);
  const motionSettings = animation ?? DEFAULT_ANIMATION;
  // Everything on the canvas, including hit-testing and the selection box, sees layers as they are at the playhead.
  const layers = useMemo(() => layersAtTime(storedLayers, time), [storedLayers, time]);
  // The whole-picture motion (Drift, Flow, layer motion) runs while playing or while the timeline is being scrubbed.
  const phase = playing || timelineOpen ? phaseAtTime(time, motionSettings) : 0;
  const [guides, setGuides] = useState<Guides>(NO_GUIDES);
  const transforming = useRef<{ mode: 'scale' | 'rotate'; id: string; cx: number; cy: number; distance: number; angle: number; scale: number; rotation: number } | null>(null);
  type Gesture =
    | { kind: 'pan'; x: number; y: number; panX: number; panY: number; moved: boolean; tapDeselects?: boolean }
    | { kind: 'pinch'; distance: number; midX: number; midY: number }
    | { kind: 'drag'; startX: number; startY: number; items: { id: string; x: number; y: number }[]; box: ReturnType<typeof unionBox>; moved: boolean; collapseTo?: string }
    | { kind: 'marquee'; x: number; y: number; additive: boolean; moved: boolean };
  const gesture = useRef<Gesture | null>(null);
  const spaceDown = useRef(false);
  /** Touch pointers currently down, for two-finger pan and pinch. */
  const touches = useRef(new Map<number, { x: number; y: number }>());
  const marqueeRef = useRef<{ left: number; top: number; width: number; height: number } | null>(null);
  const [marquee, setMarquee] = useState<{ left: number; top: number; width: number; height: number } | null>(null);
  const selectedIds = useEditorStore((state) => state.selectedLayerIds);

  const { display } = useMemo(() => {
    const margin = VIEW_MARGIN;
    const fit = Math.max(0.01, Math.min(Math.max(80, viewSize.width - margin.x) / width, Math.max(80, viewSize.height - margin.y) / height));
    const scale = fit;
    return { display: { width: Math.max(32, width * scale), height: Math.max(32, height * scale), scale } };
  }, [height, viewSize.height, viewSize.width, width]);

  // Motion preview: advance the loop phase in step with the clock, a few dozen times a second.
  useEffect(() => {
    if (!playing) return;
    const settings = animation ?? DEFAULT_ANIMATION;
    const interval = 1000 / Math.min(settings.fps, PREVIEW_FPS_CAP);
    const start = performance.now();
    // carry on from the playhead; a finished one-shot starts over
    const from = !settings.loop && useView.getState().time >= settings.duration ? 0 : useView.getState().time;
    let last = 0;
    let frame = 0;
    const tick = (now: number) => {
      frame = window.requestAnimationFrame(tick);
      if (now - last < interval) return;
      last = now;
      const elapsed = from + (now - start) / 1000;
      if (settings.loop) useView.getState().set({ time: elapsed % settings.duration });
      else if (elapsed >= settings.duration) { useView.getState().set({ time: settings.duration, playing: false }); window.cancelAnimationFrame(frame); }
      else useView.getState().set({ time: elapsed });
    };
    frame = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frame);
  }, [animation, playing]);

  // With the timeline closed and nothing playing there is no playhead: the design shows at its first frame.
  useEffect(() => { if (!playing && !timelineOpen && useView.getState().time !== 0) useView.getState().set({ time: 0 }); }, [playing, timelineOpen]);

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
        const settings = motionSettings;
        const moving = (playing || timelineOpen) && phase > 0;
        const keyed = paramsAtTime(params, settings.tracks, time);
        renderer.render({
          generator, seed, ...size, fullWidth: width, fullHeight: height,
          params: moving ? animatedParams(generator, keyed, phase, settings) : keyed,
          ...(moving ? { phase, motion: motionUniforms(generator, settings), grainShift: grainShiftForFrame(Math.floor(phase * frameCount(settings)), settings) } : {}),
        });
        setPreviewVersion((value) => value + 1);
      } catch (error) {
        setRendererError(error instanceof Error ? error.message : 'The preview failed to render.');
      }
      setView({ rendering: false });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [motionSettings, generator, height, params, phase, playing, rendererError, seed, setView, shownPx, time, timelineOpen, viewSize.width, width]);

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
    // layers with their own motion follow the same loop phase as the artwork
    const shown = (playing || timelineOpen) && phase > 0 ? animateLayers(layers, phase) : layers;
    if (printFinish?.enabled) {
      // Print Finish preview: flatten what is printed, run the GL print pass, draw the rest on top.
      const { printed, rest } = splitPrintLayers(shown, printFinish);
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
    drawDesignLayers(context, size.width, size.height, width, height, shown, true, artwork, previewPaperLookup);
  }, [assetVersion, height, layers, phase, playing, previewVersion, printFinish, shownPx, timelineOpen, width]);

  useEffect(() => {
    const refresh = () => setAssetVersion((value) => value + 1);
    window.addEventListener('elaris-asset-loaded', refresh);
    return () => window.removeEventListener('elaris-asset-loaded', refresh);
  }, []);

  // a selected group stands for everything inside it
  const selectedLayers = leafLayers(layers, selectedIds).filter((layer) => layer.kind !== 'artwork' && layer.kind !== 'texture' && !isPaperLayer(layer));
  const locked = (layer: DesignLayer) => isEffectivelyLocked(layers, layer);
  const overlayLayer = selectedLayers.length === 1 ? selectedLayers[0] : undefined;
  const outline = overlayLayer ? outlineBox(overlayLayer, display) : undefined;

  /** Layer bounds as fractions of the artboard, accounting for rotation. */
  const boxOf = (layer: DesignLayer): Box => {
    const extent = rotatedExtent(outlineBox(layer, display), layer.rotation);
    return { id: layer.id, x: layer.x, y: layer.y, halfWidth: extent.width / display.width / 2, halfHeight: extent.height / display.height / 2 };
  };
  const groupBox = selectedLayers.length > 1 ? unionBox(selectedLayers.map(boxOf)) : undefined;

  const artboardPoint = (event: { clientX: number; clientY: number }) => {
    const rect = wrapRef.current?.getBoundingClientRect();
    return rect ? { x: (event.clientX - rect.left) / zoom, y: (event.clientY - rect.top) / zoom } : undefined;
  };

  const beginDrag = (event: React.PointerEvent<HTMLDivElement>, targets: DesignLayer[], collapseTo?: string) => {
    const movable = targets.filter((layer) => !locked(layer));
    if (!movable.length) return;
    useEditorStore.getState().beginEdit();
    gesture.current = { kind: 'drag', startX: event.clientX, startY: event.clientY, items: movable.map(({ id, x, y }) => ({ id, x, y })), box: unionBox(movable.map(boxOf)), moved: false, collapseTo };
  };

  const stageDown = (event: React.PointerEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement;
    if (fullPreview || target.closest('.toolbar, .renderer-error, .exit-preview, .handle')) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    if (event.pointerType === 'touch') {
      touches.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (touches.current.size === 2) {
        // a second finger turns whatever the first started into a pinch / two-finger pan
        const [a, b] = [...touches.current.values()];
        gesture.current = { kind: 'pinch', distance: Math.hypot(a.x - b.x, a.y - b.y) || 1, midX: (a.x + b.x) / 2, midY: (a.y + b.y) / 2 };
        setMarquee(null);
        return;
      }
    }
    if (event.button === 1 || spaceDown.current) {
      gesture.current = { kind: 'pan', x: event.clientX, y: event.clientY, panX: pan.x, panY: pan.y, moved: false };
      return;
    }
    if (event.button !== 0) return;
    const store = useEditorStore.getState();
    // pressing the selection box moves everything selected
    if (target.closest('.selection')) { beginDrag(event, selectedLayers); return; }
    const point = artboardPoint(event);
    const hit = point ? layerAt(layers, display, point.x, point.y, (event.pointerType === 'touch' ? HIT_MIN_TOUCH : HIT_MIN) / zoom) : undefined;
    if (!hit && event.pointerType === 'touch') {
      // no mouse to marquee with: dragging empty space pans, tapping it deselects
      gesture.current = { kind: 'pan', x: event.clientX, y: event.clientY, panX: pan.x, panY: pan.y, moved: false, tapDeselects: true };
      return;
    }
    if (!hit) {
      const rect = event.currentTarget.getBoundingClientRect();
      gesture.current = { kind: 'marquee', x: event.clientX - rect.left, y: event.clientY - rect.top, additive: event.shiftKey, moved: false };
      return;
    }
    if (event.shiftKey) { store.toggleSelect(hit.id); return; }
    if (selectedIds.includes(hit.id) && selectedLayers.length > 1) { beginDrag(event, selectedLayers, hit.id); return; }
    store.selectLayer(hit.id);
    beginDrag(event, [hit]);
  };

  const stageMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'touch' && touches.current.has(event.pointerId)) touches.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const active = gesture.current;
    if (!active) return;
    if (active.kind === 'pinch') {
      if (touches.current.size < 2) return;
      const [a, b] = [...touches.current.values()];
      const distance = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      const midX = (a.x + b.x) / 2;
      const midY = (a.y + b.y) / 2;
      const rect = event.currentTarget.getBoundingClientRect();
      const view = useView.getState();
      view.zoomBy(distance / active.distance, { x: midX - rect.left - rect.width / 2, y: midY - rect.top - rect.height / 2 });
      const { pan: current } = useView.getState();
      view.setPan({ x: current.x + midX - active.midX, y: current.y + midY - active.midY });
      gesture.current = { kind: 'pinch', distance, midX, midY };
      return;
    }
    if (active.kind === 'pan') {
      if (!active.moved && Math.hypot(event.clientX - active.x, event.clientY - active.y) <= TAP_SLOP) return;
      active.moved = true;
      useView.getState().setPan({ x: active.panX + event.clientX - active.x, y: active.panY + event.clientY - active.y });
      return;
    }
    if (active.kind === 'marquee') {
      const rect = event.currentTarget.getBoundingClientRect();
      const x = event.clientX - rect.left;
      const y = event.clientY - rect.top;
      if (!active.moved && Math.hypot(x - active.x, y - active.y) <= TAP_SLOP) return;
      active.moved = true;
      setMarquee({ left: Math.min(active.x, x), top: Math.min(active.y, y), width: Math.abs(x - active.x), height: Math.abs(y - active.y) });
      return;
    }
    if (!active.moved && Math.hypot(event.clientX - active.startX, event.clientY - active.startY) <= TAP_SLOP) return;
    active.moved = true;
    const { box } = active;
    let dx = (event.clientX - active.startX) / (display.width * zoom);
    let dy = (event.clientY - active.startY) / (display.height * zoom);
    if (event.shiftKey) { if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0; }
    const snapTo = (value: number) => (useView.getState().snap && !event.altKey ? Math.round(value * GRID_DIVISIONS) / GRID_DIVISIONS : value);
    let cx = snapTo(box.x + dx);
    let cy = snapTo(box.y + dy);
    const next: Guides = { x: [], y: [] };
    if (!event.altKey) {
      const ids = active.items.map((item) => item.id);
      const others = layers.filter((item) => !ids.includes(item.id) && pickable(item, layers)).map((layer) => ({ layer, extent: rotatedExtent(outlineBox(layer, display), layer.rotation) }));
      const snappedX = snapAxis(cx, box.halfWidth, snapTargets(others, 'x', display.width), SNAP_PX / (display.width * zoom));
      const snappedY = snapAxis(cy, box.halfHeight, snapTargets(others, 'y', display.height), SNAP_PX / (display.height * zoom));
      cx = snappedX.value; cy = snappedY.value;
      if (snappedX.line !== undefined) next.x.push(snappedX.line);
      if (snappedY.line !== undefined) next.y.push(snappedY.line);
    }
    setGuides(next);
    const clamp = (value: number) => Math.max(0, Math.min(1, value));
    useEditorStore.getState().updateLayers(Object.fromEntries(active.items.map((item) => [item.id, { x: clamp(item.x + cx - box.x), y: clamp(item.y + cy - box.y) }])), false);
  };

  const stageUp = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'touch') touches.current.delete(event.pointerId);
    const active = gesture.current;
    // lifting one finger of a pinch ends it; the remaining finger must not start a drag
    if (active?.kind === 'pinch') { if (touches.current.size === 0) gesture.current = null; return; }
    gesture.current = null;
    transforming.current = null;
    setGuides(NO_GUIDES);
    setMarquee(null);
    if (!active) return;
    const store = useEditorStore.getState();
    if (active.kind === 'pan' && active.tapDeselects && !active.moved) store.selectLayer('');
    if (active.kind === 'drag' && !active.moved && active.collapseTo) store.selectLayer(active.collapseTo);
    if (active.kind === 'marquee') {
      if (!active.moved) { if (!active.additive) store.selectLayer(''); return; }
      const rect = marqueeRef.current;
      const origin = wrapRef.current?.getBoundingClientRect();
      const view = viewRef.current?.getBoundingClientRect();
      if (!rect || !origin || !view) return;
      const left = (view.left + rect.left - origin.left) / zoom;
      const top = (view.top + rect.top - origin.top) / zoom;
      const right = left + rect.width / zoom;
      const bottom = top + rect.height / zoom;
      const inside = layers.filter((layer) => pickable(layer, layers)).filter((layer) => {
        const box = boxOf(layer);
        return box.x * display.width + box.halfWidth * display.width > left && box.x * display.width - box.halfWidth * display.width < right
          && box.y * display.height + box.halfHeight * display.height > top && box.y * display.height - box.halfHeight * display.height < bottom;
      }).map((layer) => layer.id);
      store.setSelection(active.additive ? [...new Set([...selectedIds, ...inside])] : inside);
    }
  };
  marqueeRef.current = marquee;

  const alignSelection = (mode: AlignMode) => {
    useEditorStore.getState().updateLayers(alignBoxes(selectedLayers.filter((layer) => !locked(layer)).map(boxOf), mode));
  };
  const distributeSelection = (axis: DistributeAxis) => {
    useEditorStore.getState().updateLayers(distributeBoxes(selectedLayers.filter((layer) => !locked(layer)).map(boxOf), axis));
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

  const endDrag = () => { transforming.current = null; setGuides(NO_GUIDES); };

  // Corner handles scale about the layer centre; the top handle rotates.
  const startTransform = (event: React.PointerEvent<HTMLDivElement>, layer: DesignLayer, mode: 'scale' | 'rotate') => {
    if (locked(layer)) return;
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    const box = event.currentTarget.parentElement!.getBoundingClientRect();
    const cx = box.left + box.width / 2;
    const cy = box.top + box.height / 2;
    useEditorStore.getState().beginEdit();
    transforming.current = { mode, id: layer.id, cx, cy, distance: Math.hypot(event.clientX - cx, event.clientY - cy) || 1, angle: Math.atan2(event.clientY - cy, event.clientX - cx), scale: layer.scale, rotation: layer.rotation };
  };
  const moveTransform = (event: React.PointerEvent<HTMLDivElement>) => {
    const active = transforming.current;
    if (!active) return;
    event.stopPropagation();
    const update = useEditorStore.getState().updateLayer;
    if (active.mode === 'scale') {
      const ratio = Math.hypot(event.clientX - active.cx, event.clientY - active.cy) / active.distance;
      update(active.id, { scale: Math.max(MIN_LAYER_SCALE, Math.min(MAX_LAYER_SCALE, active.scale * ratio)) }, false);
    } else {
      let rotation = active.rotation + ((Math.atan2(event.clientY - active.cy, event.clientX - active.cx) - active.angle) * 180) / Math.PI;
      if (event.shiftKey) rotation = Math.round(rotation / ROTATE_STEP) * ROTATE_STEP;
      update(active.id, { rotation: ((rotation + 180) % 360 + 360) % 360 - 180 }, false);
    }
  };

  // Holding Space turns any drag into a pan.
  useEffect(() => {
    const set = (down: boolean) => (event: KeyboardEvent) => {
      if (event.code !== 'Space' || (event.target instanceof HTMLElement && ['INPUT', 'TEXTAREA', 'SELECT'].includes(event.target.tagName))) return;
      spaceDown.current = down;
      if (down) event.preventDefault();
      viewRef.current?.classList.toggle('panning', down);
    };
    const onDown = set(true);
    const onUp = set(false);
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    return () => { window.removeEventListener('keydown', onDown); window.removeEventListener('keyup', onUp); };
  }, []);

  // ⌘1: actual pixels. ⌘2: zoom to the selected layer.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || (event.key !== '1' && event.key !== '2')) return;
      event.preventDefault();
      const clamp = (value: number) => Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, value));
      if (event.key === '1') { useView.setState({ zoom: clamp(1 / display.scale), pan: { x: 0, y: 0 } }); return; }
      if (!overlayLayer) return;
      const extent = rotatedExtent(outlineBox(overlayLayer, display), overlayLayer.rotation);
      const target = clamp(Math.min((viewSize.width * FOCUS_FILL) / extent.width, (viewSize.height * FOCUS_FILL) / extent.height));
      useView.setState({ zoom: target, pan: { x: -(overlayLayer.x - 0.5) * display.width * target, y: -(overlayLayer.y - 0.5) * display.height * target } });
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });
  const exitFullPreview = () => setView({ fullPreview: false });

  // Stays true through the very first render of a close (wasPreviewing is cleared later), so the shrink is animated rather than snapped.
  const lifted = fullPreview || lingering || wasPreviewing.current;
  return <div ref={viewRef} className={`viewport ${lifted ? 'previewing' : ''}`} onPointerDown={stageDown} onPointerMove={stageMove} onPointerUp={stageUp} onPointerCancel={stageUp}>
    <div className={`scrim ${fullPreview ? 'on' : ''}`} onClick={() => setView({ fullPreview: false })} />
    {!rendererError && <div ref={wrapRef} className={`artboard-wrap ${lifted ? 'lifted' : ''}`} style={{ width: display.width, height: display.height, transform: fullPreview ? `translate(${lift.x}px, ${lift.y}px) scale(${lift.scale})` : `translate(${pan.x}px, ${pan.y}px) scale(${zoom})` }}>
      <div className="artboard" style={{ '--zoom': zoom } as React.CSSProperties}>
        <canvas ref={canvasRef} className="artwork-canvas" aria-label={`${GENERATOR_BY_ID[generator].name} artwork preview`} />
        <canvas ref={overlayRef} className="artwork-overlay" />
        {showGrid && !fullPreview && <div className="grid-overlay" style={{ '--grid-cells': GRID_DIVISIONS } as React.CSSProperties} />}
        {overlayLayer && outline && <div className={`selection ${locked(overlayLayer) ? 'locked' : ''} ${overlayLayer.kind === 'solid' ? 'dashed' : ''}`} role="button" tabIndex={0} aria-label={`Move ${overlayLayer.name}`}
          style={{ left: `${overlayLayer.x * 100}%`, top: `${overlayLayer.y * 100}%`, width: outline.width, height: outline.height, transform: `translate(-50%, -50%) rotate(${overlayLayer.rotation}deg)` }}
          >
          {!locked(overlayLayer) && <>
            {HANDLES.map((corner) => <div key={corner} className={`handle ${corner}`} onPointerDown={(event) => startTransform(event, overlayLayer, 'scale')} onPointerMove={moveTransform} onPointerUp={endDrag} onPointerCancel={endDrag} />)}
            <div className="handle rotate" onPointerDown={(event) => startTransform(event, overlayLayer, 'rotate')} onPointerMove={moveTransform} onPointerUp={endDrag} onPointerCancel={endDrag} />
          </>}
        </div>}
        {selectedLayers.length > 1 && selectedLayers.map((layer) => { const box = outlineBox(layer, display); return <div key={layer.id} className="selection ghost" style={{ left: `${layer.x * 100}%`, top: `${layer.y * 100}%`, width: box.width, height: box.height, transform: `translate(-50%, -50%) rotate(${layer.rotation}deg)` }} />; })}
        {groupBox && <div className="selection group" aria-label="Move selection" style={{ left: `${(groupBox.x - groupBox.halfWidth) * 100}%`, top: `${(groupBox.y - groupBox.halfHeight) * 100}%`, width: `${groupBox.halfWidth * 200}%`, height: `${groupBox.halfHeight * 200}%` }} />}
        {guides.x.map((line) => <div key={`x${line}`} className="guide vertical" style={{ left: `${line * 100}%` }} />)}
        {guides.y.map((line) => <div key={`y${line}`} className="guide horizontal" style={{ top: `${line * 100}%` }} />)}
      </div>
    </div>}
    {marquee && <div className="marquee" style={marquee} />}
    {rendererError && <div className="renderer-error"><h2>Preview unavailable</h2><p>{rendererError}</p><button type="button" className="btn primary" onClick={() => window.location.reload()}>Reload editor</button><small>Your work is autosaved on this device.</small></div>}
    {fullPreview ? <button type="button" className="btn exit-preview" onClick={exitFullPreview}><X size={14} />Close</button> : <CanvasToolbar selectionCount={selectedLayers.length} onAlign={alignSelection} onDistribute={distributeSelection} />}
  </div>;
}
