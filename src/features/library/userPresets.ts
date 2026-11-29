import { create } from 'zustand';
import { GENERATOR_BY_ID } from '../../core/generators';
import type { ParameterValues, PresetDefinition } from '../../types/design';

const STORAGE_KEY = 'elaris.userPresets';

function read(): PresetDefinition[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]') as PresetDefinition[];
    return parsed.filter((item) => item && typeof item.id === 'string' && item.generator in GENERATOR_BY_ID && item.params && typeof item.seed === 'number');
  } catch { return []; }
}

function write(list: PresetDefinition[]) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(list)); } catch { /* storage may be unavailable; presets then last for the session */ }
}

interface UserPresetState {
  presets: PresetDefinition[];
  save: (name: string, generator: PresetDefinition['generator'], seed: number, params: ParameterValues) => void;
  remove: (id: string) => void;
}

/** Presets the user has saved. They are ordinary presets: applying one just sets parameters, nothing is hidden behind them. */
export const useUserPresets = create<UserPresetState>((set, get) => ({
  presets: read(),
  save: (name, generator, seed, params) => {
    const next = [{ id: `user-${Date.now().toString(36)}`, name: name.trim() || 'Untitled preset', generator, seed, params: { ...params } }, ...get().presets];
    write(next);
    set({ presets: next });
  },
  remove: (id) => {
    const next = get().presets.filter((item) => item.id !== id);
    write(next);
    set({ presets: next });
  },
}));
