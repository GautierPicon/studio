import { create } from 'zustand';

export type DialogId = 'export' | 'variations' | 'shortcuts' | null;
interface DialogState { current: DialogId; open: (id: Exclude<DialogId, null>) => void; close: () => void; }

export const useDialogs = create<DialogState>((set) => ({ current: null, open: (current) => set({ current }), close: () => set({ current: null }) }));
