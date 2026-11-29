import { useCallback, useRef } from 'react';
import { CanvasWorkspace } from '../features/canvas/CanvasWorkspace';
import { ExportDialog } from '../features/dialogs/ExportDialog';
import { ShortcutsDialog } from '../features/dialogs/ShortcutsDialog';
import { VariationsDialog } from '../features/dialogs/VariationsDialog';
import { Inspector } from '../features/inspector/Inspector';
import { TimelinePanel } from '../features/timeline/TimelinePanel';
import { useView } from '../features/canvas/viewStore';
import { LeftPanel } from '../features/library/LeftPanel';
import { useSavedDesigns } from '../features/library/savedDesigns';
import { openDesignFile } from '../features/persistence/fileActions';
import { TopBar } from '../features/topbar/TopBar';
import { useEditorStore } from '../store/editorStore';
import { TooltipProvider } from '../ui/primitives';
import { Toaster, toast } from '../ui/toast';
import { useAutosave } from './hooks/useAutosave';
import { useShortcuts } from './hooks/useShortcuts';
import { useEffect } from 'react';

const IMAGE_TYPES = 'image/svg+xml,image/png,image/jpeg,image/webp';

export default function App() {
    const designFile = useRef<HTMLInputElement>(null);
  const imageFile = useRef<HTMLInputElement>(null);
  const openFile = useCallback(() => designFile.current?.click(), []);
  const timelineOpen = useView((state) => state.timelineOpen);
  const fullPreview = useView((state) => state.fullPreview);
  useAutosave();
  useShortcuts(openFile);
  useEffect(() => { void useSavedDesigns.getState().reload(); }, []);

  const importImage = (file: File) => {
    if (!file.type.startsWith('image/')) { toast('Choose an SVG, PNG, JPEG or WebP image.'); return; }
    const reader = new FileReader();
    reader.onload = () => { if (typeof reader.result === 'string') useEditorStore.getState().addLayer('image', reader.result); };
    reader.onerror = () => toast('Could not read that image file.');
    reader.readAsDataURL(file);
  };

  return <TooltipProvider>
    <main className="studio">
      <input ref={designFile} type="file" accept="application/json,.json" hidden onChange={(event) => { const file = event.currentTarget.files?.[0]; if (file) void openDesignFile(file); event.currentTarget.value = ''; }} />
      <input ref={imageFile} type="file" accept={IMAGE_TYPES} hidden onChange={(event) => { const file = event.currentTarget.files?.[0]; if (file) importImage(file); event.currentTarget.value = ''; }} />
      <TopBar onOpenFile={openFile} />
      <div className="workspace">
        <LeftPanel onImportImage={() => imageFile.current?.click()} />
        <div className="stage">
          <CanvasWorkspace />
          {timelineOpen && !fullPreview && <TimelinePanel />}
        </div>
        <Inspector />
      </div>
      <ExportDialog />
      <VariationsDialog />
      <ShortcutsDialog />
      <Toaster />
    </main>
  </TooltipProvider>;
}
