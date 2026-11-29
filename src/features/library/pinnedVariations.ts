import { create } from 'zustand';
import { GENERATOR_BY_ID } from '../../core/generators';
import type { GeneratorId, ParameterValues } from '../../types/design';

const STORAGE_KEY = 'elaris.pinnedVariations';
const MAX_PINS = 24;

export interface PinnedVariation {
  generator: GeneratorId;
  seed: number;
  params: ParameterValues;
}

const same = (a: PinnedVariation, b: PinnedVariation) => a.generator === b.generator && a.seed === b.seed && JSON.stringify(a.params) === JSON.stringify(b.params);

function read(): PinnedVariation[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]') as PinnedVariation[];
    return parsed.filter((item) => item && item.generator in GENERATOR_BY_ID && typeof item.seed === 'number' && item.params);
  } catch { return []; }
}

const write = (list: PinnedVariation[]) => { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(list)); } catch { /* storage may be unavailable */ } };

interface PinState {
  pins: PinnedVariation[];
  isPinned: (item: PinnedVariation) => boolean;
  toggle: (item: PinnedVariation) => void;
}

/** Variations the user has starred to come back to. Stored on this device. */
export const usePinnedVariations = create<PinState>((set, get) => ({
  pins: read(),
  isPinned: (item) => get().pins.some((pin) => same(pin, item)),
  toggle: (item) => {
    const current = get().pins;
    const next = current.some((pin) => same(pin, item)) ? current.filter((pin) => !same(pin, item)) : [{ ...item, params: { ...item.params } }, ...current].slice(0, MAX_PINS);
    write(next);
    set({ pins: next });
  },
}));
