import { beforeEach, describe, expect, it } from 'vitest';
import { createLayer } from '../core/layers/layers';
import { ancestorsOf, descendantIds, isEffectivelyLocked, isEffectivelyVisible, maskSourceIds } from '../core/layers/tree';
import { createDefaultParams } from '../core/generators';
import { useEditorStore } from '../store/editorStore';

const ids = () => useEditorStore.getState().layers.map((layer) => layer.id);

beforeEach(() => {
  useEditorStore.getState().loadSnapshot({
    generator: 'midnight', seed: 1, params: createDefaultParams('midnight'), width: 1000, height: 1000,
    layers: [createLayer('art', 'artwork'), createLayer('a', 'shape'), createLayer('b', 'shape'), createLayer('c', 'text')],
  }, 'test');
});

describe('layer groups', () => {
  it('groups layers under a new group and ungroups them again', () => {
    const store = useEditorStore.getState();
    store.groupLayers(['a', 'b']);
    const group = useEditorStore.getState().layers.find((layer) => layer.kind === 'group')!;
    expect(useEditorStore.getState().layers.filter((layer) => layer.parentId === group.id).map((layer) => layer.id)).toEqual(['a', 'b']);
    expect(descendantIds(useEditorStore.getState().layers, group.id)).toEqual(['a', 'b']);
    store.ungroup(group.id);
    const after = useEditorStore.getState().layers;
    expect(after.some((layer) => layer.kind === 'group')).toBe(false);
    expect(after.every((layer) => !layer.parentId)).toBe(true);
  });

  it('never groups the artwork layer', () => {
    useEditorStore.getState().groupLayers(['art']);
    expect(useEditorStore.getState().layers.some((layer) => layer.kind === 'group')).toBe(false);
  });

  it('deleting a group removes its children and clears masks that used them', () => {
    const store = useEditorStore.getState();
    store.groupLayers(['a', 'b']);
    const group = useEditorStore.getState().layers.find((layer) => layer.kind === 'group')!;
    store.updateLayer('c', { maskId: 'a' });
    store.deleteLayers([group.id]);
    expect(ids()).toEqual(['art', 'c']);
    expect(useEditorStore.getState().layers.find((layer) => layer.id === 'c')?.maskId).toBeUndefined();
  });

  it('inherits visibility and locks from ancestors', () => {
    const store = useEditorStore.getState();
    store.groupLayers(['a']);
    const group = useEditorStore.getState().layers.find((layer) => layer.kind === 'group')!;
    store.updateLayer(group.id, { visible: false, locked: true });
    const layers = useEditorStore.getState().layers;
    const child = layers.find((layer) => layer.id === 'a')!;
    expect(ancestorsOf(layers, child).map((layer) => layer.id)).toEqual([group.id]);
    expect(isEffectivelyVisible(layers, child)).toBe(false);
    expect(isEffectivelyLocked(layers, child)).toBe(true);
  });

  it('dropping a layer beside a group member adopts that group, and a group cannot move into itself', () => {
    const store = useEditorStore.getState();
    store.groupLayers(['a']);
    const group = useEditorStore.getState().layers.find((layer) => layer.kind === 'group')!;
    store.reorderLayer('c', 'a', true);
    expect(useEditorStore.getState().layers.find((layer) => layer.id === 'c')?.parentId).toBe(group.id);
    store.reorderLayer(group.id, 'a', true);
    expect(useEditorStore.getState().layers.find((layer) => layer.id === group.id)?.parentId).toBeUndefined();
  });

  it('remaps links when copies are inserted', () => {
    const store = useEditorStore.getState();
    store.groupLayers(['a', 'b']);
    const layers = useEditorStore.getState().layers;
    const group = layers.find((layer) => layer.kind === 'group')!;
    store.updateLayer('b', { maskId: 'a' });
    const source = useEditorStore.getState().layers.filter((layer) => [group.id, 'a', 'b'].includes(layer.id));
    store.insertLayers(source, 0.05);
    const all = useEditorStore.getState().layers;
    const copiedGroup = all.find((layer) => layer.kind === 'group' && layer.id !== group.id)!;
    const copiedChildren = all.filter((layer) => layer.parentId === copiedGroup.id);
    expect(copiedChildren).toHaveLength(2);
    const masked = copiedChildren.find((layer) => layer.maskId)!;
    expect(copiedChildren.map((layer) => layer.id)).toContain(masked.maskId);
    expect(maskSourceIds(all).has('a')).toBe(true);
  });
});
