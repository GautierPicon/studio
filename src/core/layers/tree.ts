import type { DesignLayer } from '../../types/design';

/** Direct children of a group, in stacking order (bottom first). */
export const childrenOf = (layers: DesignLayer[], parentId: string | undefined): DesignLayer[] => layers.filter((layer) => layer.parentId === parentId);

/** Ids of a layer's descendants (not including itself). */
export function descendantIds(layers: DesignLayer[], id: string): string[] {
  const found: string[] = [];
  const visit = (parent: string) => { for (const child of layers) if (child.parentId === parent) { found.push(child.id); visit(child.id); } };
  visit(id);
  return found;
}

/** The ids plus every descendant of any group among them. */
export const withDescendants = (layers: DesignLayer[], ids: string[]): string[] => [...new Set(ids.flatMap((id) => [id, ...descendantIds(layers, id)]))];

/** Expands groups to the non-group layers inside them; other ids pass through. */
export function leafLayers(layers: DesignLayer[], ids: string[]): DesignLayer[] {
  const wanted = new Set(withDescendants(layers, ids));
  return layers.filter((layer) => wanted.has(layer.id) && layer.kind !== 'group');
}

/** Ancestors of a layer, nearest first. */
export function ancestorsOf(layers: DesignLayer[], layer: DesignLayer): DesignLayer[] {
  const chain: DesignLayer[] = [];
  let current = layer.parentId ? layers.find((item) => item.id === layer.parentId) : undefined;
  while (current && !chain.includes(current)) { chain.push(current); current = current.parentId ? layers.find((item) => item.id === current!.parentId) : undefined; }
  return chain;
}

/** A layer is hidden when it or any group above it is hidden. */
export const isEffectivelyVisible = (layers: DesignLayer[], layer: DesignLayer): boolean => layer.visible && ancestorsOf(layers, layer).every((group) => group.visible);
/** A layer is locked when it or any group above it is locked. */
export const isEffectivelyLocked = (layers: DesignLayer[], layer: DesignLayer): boolean => layer.locked || ancestorsOf(layers, layer).some((group) => group.locked);

/** Layers that others use as masks; they are not drawn on their own. */
export const maskSourceIds = (layers: DesignLayer[]): Set<string> => new Set(layers.flatMap((layer) => (layer.maskId ? [layer.maskId] : [])));
