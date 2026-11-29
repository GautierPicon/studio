import { create } from 'zustand';

export const ZOOM_MIN = 0.25;
export const ZOOM_MAX = 8;
/** Multiplier applied per zoom-button / keyboard step. */
export const ZOOM_STEP = 1.25;

/** Grid cells across each artboard axis; layer snapping uses the same lines. */
export const GRID_DIVISIONS = 12;

interface Pan { x: number; y: number }

interface ViewState {
  rendering: boolean;
  fullPreview: boolean;
  showGrid: boolean;
  snap: boolean;
  /** Whether the preview is playing its motion loop. */
  playing: boolean;
  /** The playhead, in seconds from the start of the timeline. */
  time: number;
  timelineOpen: boolean;
  /** The keyframe being edited: `owner` names its track (`layer:<id>:<property>` or `param:<id>`). */
  selectedKeyframe: { owner: string; id: string } | null;
  /** 1 = artboard fitted to the viewport. */
  zoom: number;
  /** Offset of the artboard from the viewport centre, in screen px. */
  pan: Pan;
  set: (patch: Partial<Pick<ViewState, 'rendering' | 'fullPreview' | 'showGrid' | 'snap' | 'playing' | 'time' | 'timelineOpen' | 'selectedKeyframe'>>) => void;
  setPan: (pan: Pan) => void;
  /** Zoom to `next`, keeping the point `anchor` (px from the viewport centre) fixed on screen. */
  zoomTo: (next: number, anchor?: Pan) => void;
  zoomBy: (factor: number, anchor?: Pan) => void;
  resetView: () => void;
}

const clampZoom = (zoom: number) => Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, zoom));

export const useView = create<ViewState>((set, get) => ({
  rendering: false,
  fullPreview: false,
  showGrid: false,
  snap: false,
  playing: false,
  time: 0,
  timelineOpen: false,
  selectedKeyframe: null,
  zoom: 1,
  pan: { x: 0, y: 0 },
  set: (patch) => set(patch),
  setPan: (pan) => set({ pan }),
  zoomTo: (next, anchor = { x: 0, y: 0 }) => {
    const { zoom, pan } = get();
    const target = clampZoom(next);
    if (target === zoom) return;
    const ratio = target / zoom;
    // snap back to a centred fit rather than leaving a stray offset
    if (Math.abs(target - 1) < 1e-3) { set({ zoom: 1, pan: { x: 0, y: 0 } }); return; }
    set({ zoom: target, pan: { x: anchor.x - (anchor.x - pan.x) * ratio, y: anchor.y - (anchor.y - pan.y) * ratio } });
  },
  zoomBy: (factor, anchor) => get().zoomTo(get().zoom * factor, anchor),
  resetView: () => set({ zoom: 1, pan: { x: 0, y: 0 } }),
}));
