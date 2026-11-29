import { useEffect } from 'react';
import { useView, ZOOM_STEP } from '../../features/canvas/viewStore';
import { useDialogs } from '../../features/dialogs/dialogStore';
import { useSavedDesigns } from '../../features/library/savedDesigns';
import { useEditorStore } from '../../store/editorStore';

const NUDGE = 0.005;
const typing = (target: EventTarget | null) => target instanceof HTMLElement && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));

/** Global keyboard shortcuts. Nothing fires while typing in a field. */
export function useShortcuts(openFile: () => void) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const store = useEditorStore.getState();
      const key = event.key.toLowerCase();
      const command = event.metaKey || event.ctrlKey;
      if (command && key === 'z') { if (typing(event.target)) return; event.preventDefault(); if (event.shiftKey) store.redo(); else store.undo(); }
      else if (command && key === 'y') { event.preventDefault(); store.redo(); }
      else if (command && key === 's') { event.preventDefault(); void useSavedDesigns.getState().save(); }
      else if (command && key === 'o') { event.preventDefault(); openFile(); }
      else if (command && key === 'e') { event.preventDefault(); useDialogs.getState().open('export'); }
      else if (command && event.shiftKey && key === 'r') { event.preventDefault(); store.randomize('all'); }
      else if (command && (key === '=' || key === '+')) { event.preventDefault(); useView.getState().zoomBy(ZOOM_STEP); }
      else if (command && (key === '-' || key === '_')) { event.preventDefault(); useView.getState().zoomBy(1 / ZOOM_STEP); }
      else if (command && key === "'") { event.preventDefault(); useView.getState().set({ showGrid: !useView.getState().showGrid }); }
      else if (command && key === ';') { event.preventDefault(); useView.getState().set({ snap: !useView.getState().snap }); }
      else if (command && key === 'a' && !typing(event.target)) { event.preventDefault(); store.setSelection(store.layers.filter((item) => item.kind !== 'artwork' && item.kind !== 'texture' && item.visible).map((item) => item.id)); }
      else if (command && key === '0') { event.preventDefault(); useView.getState().resetView(); }
      else if (key === 'escape') useView.getState().set({ fullPreview: false });
      else if (!command && !typing(event.target) && !document.querySelector('[role="dialog"]')) {
        const editable = store.layers.filter((item) => store.selectedLayerIds.includes(item.id) && item.kind !== 'artwork' && item.kind !== 'texture' && !item.locked);
        if (!editable.length) return;
        if ((key === 'delete' || key === 'backspace') && store.layers.length > editable.length) { event.preventDefault(); store.deleteLayers(editable.map((item) => item.id)); return; }
        const step = NUDGE * (event.shiftKey ? 10 : 1);
        const delta: Record<string, [number, number]> = { arrowleft: [-step, 0], arrowright: [step, 0], arrowup: [0, -step], arrowdown: [0, step] };
        if (delta[key]) {
          event.preventDefault();
          const clamp = (value: number) => Math.max(0, Math.min(1, value));
          store.updateLayers(Object.fromEntries(editable.map((item) => [item.id, { x: clamp(item.x + delta[key][0]), y: clamp(item.y + delta[key][1]) }])));
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [openFile]);
}
