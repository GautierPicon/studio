import { useEffect, useState } from 'react';
import { useEditorStore } from '../../store/editorStore';
import { loadAutosave, saveAutosave } from '../../features/persistence/designs';
import { currentDocument } from '../../features/persistence/document';
import { loadDocument } from '../../features/persistence/fileActions';
import { toast } from '../../ui/toast';

const DEBOUNCE_MS = 450;

/** Restores the last session on start, then keeps writing the open design to IndexedDB. */
export function useAutosave() {
  const [restored, setRestored] = useState(false);
  useEffect(() => {
    loadAutosave()
      .then(({ document, error }) => { if (document) loadDocument(document); else if (error) toast(`Autosave not restored: ${error}`); })
      .catch((cause: unknown) => toast(cause instanceof Error ? cause.message : 'Autosave could not be restored.'))
      .finally(() => setRestored(true));
  }, []);
  useEffect(() => {
    if (!restored) return;
    let timer = 0;
    const unsubscribe = useEditorStore.subscribe((state, previous) => {
      const changed = state.generator !== previous.generator || state.seed !== previous.seed || state.params !== previous.params || state.width !== previous.width
        || state.height !== previous.height || state.layers !== previous.layers || state.designName !== previous.designName || state.printFinish !== previous.printFinish;
      if (!changed) return;
      window.clearTimeout(timer);
      timer = window.setTimeout(() => { void saveAutosave(currentDocument()).catch(() => toast('Autosave could not be written. Your design is still open.')); }, DEBOUNCE_MS);
    });
    return () => { unsubscribe(); window.clearTimeout(timer); };
  }, [restored]);
}
