import { create } from 'zustand';
import { deleteDesign, listDesigns, saveDesign, type StoredDesign } from '../persistence/designs';
import { currentDocument } from '../persistence/document';
import { toast } from '../../ui/toast';
import { useEditorStore } from '../../store/editorStore';

interface SavedState {
  designs: StoredDesign[];
  error: string;
  reload: () => Promise<void>;
  save: () => Promise<void>;
  remove: (id: string) => Promise<void>;
}

/** Designs kept in this browser's IndexedDB. */
export const useSavedDesigns = create<SavedState>((set, get) => ({
  designs: [], error: '',
  reload: async () => {
    try { set({ designs: await listDesigns(), error: '' }); }
    catch (cause) { set({ error: cause instanceof Error ? cause.message : 'Could not read local designs.' }); }
  },
  save: async () => {
    try {
      await saveDesign(currentDocument());
      toast('Design saved to this device');
      await get().reload();
      useEditorStore.getState().setSidebarPanel('library');
    } catch (cause) { toast(cause instanceof Error ? cause.message : 'Could not save this design'); }
  },
  remove: async (id) => { await deleteDesign(id); await get().reload(); },
}));
