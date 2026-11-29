import type { DesignLayer } from '../../types/design';

/** Offset (fraction of the artboard) applied to each successive paste so copies don't stack exactly. */
export const PASTE_OFFSET = 0.025;

let held: DesignLayer[] = [];
let pastes = 0;

/** In-memory layer clipboard; survives switching designs. */
export const layerClipboard = {
  set(layers: DesignLayer[]) { held = layers.map((layer) => ({ ...layer })); pastes = 0; },
  has: () => held.length > 0,
  /** Layers to insert next, with the offset to apply. */
  next() { pastes += 1; return { layers: held, offset: PASTE_OFFSET * pastes }; },
};
