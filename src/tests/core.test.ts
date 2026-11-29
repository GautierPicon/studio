import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { interpolateOklab } from '../core/colors/interpolate';
import { createTilePlan } from '../core/export/exportArtwork';
import { allPresets, createDefaultParams, GENERATORS, GENERATOR_BY_ID } from '../core/generators';
import { applyPrintMethod, createPrintFinish, FINISH_PRESETS, finishFromPreset, normalizePrintFinish, printShaderParams } from '../core/print/printFinish';
import { createRng } from '../core/random/prng';
import { createVariations } from '../core/random/variations';
import { createDocument, deleteDesign, listDesigns, loadAutosave, saveAutosave, saveDesign, validateDesign } from '../features/persistence/designs';
import { useEditorStore } from '../store/editorStore';
import type { DesignLayer, GeneratorId, ParameterValues } from '../types/design';

const artworkLayer: DesignLayer = {
  id: 'art', name: 'Artwork', kind: 'artwork', visible: true, locked: false, opacity: 1, blendMode: 'normal', x: 0.5, y: 0.5, scale: 1, rotation: 0,
};

function makeSnapshot(generator: GeneratorId = 'midnight') {
  return { generator, seed: 12345, params: createDefaultParams(generator), width: 1000, height: 1000, layers: [{ ...artworkLayer }] };
}

function makeDocument() {
  const state = makeSnapshot();
  return createDocument({ name: 'Test study', ...state });
}

beforeEach(async () => {
  const current = useEditorStore.getState();
  for (const key of current.locks) current.toggleLock(key);
  current.loadSnapshot(makeSnapshot(), 'Test study');
  await new Promise<void>((resolve) => {
    const request = indexedDB.deleteDatabase('elaris-studio');
    request.onsuccess = () => resolve();
    request.onerror = () => resolve();
    request.onblocked = () => resolve();
  });
});

describe('deterministic rendering inputs', () => {
  it('returns repeatable pseudorandom values from the same seed', () => {
    const first = createRng(9001);
    const second = createRng(9001);
    expect(Array.from({ length: 8 }, first)).toEqual(Array.from({ length: 8 }, second));
  });

  it('keeps locked parameters during art-directed randomisation', () => {
    const store = useEditorStore.getState();
    store.setParam('horizon', 0.58);
    store.toggleLock('horizon');
    store.randomize('all');
    expect(useEditorStore.getState().params.horizon).toBe(0.58);
    expect(useEditorStore.getState().seed).not.toBe(12345);
  });

  it('creates reproducible variations while preserving locked settings', () => {
    const params = createDefaultParams('lunar');
    params.bodySize = 0.58;
    const first = createVariations('lunar', 12345, params, ['bodySize', 'palette']);
    const again = createVariations('lunar', 12345, params, ['bodySize', 'palette']);
    expect(first).toEqual(again);
    expect(first).toHaveLength(6);
    expect(first.every((variation) => variation.params.bodySize === 0.58)).toBe(true);
    expect(first.every((variation) => variation.params.background === params.background)).toBe(true);
    expect(new Set(first.map((variation) => variation.seed)).size).toBe(6);
    expect(new Set(first.map((variation) => variation.params.compositionMode)).size).toBeGreaterThan(1);
  });

  it('respects a locked composition mode during randomisation', () => {
    const store = useEditorStore.getState();
    const originalMode = store.params.compositionMode;
    store.toggleLock('compositionMode');
    store.randomize('all');
    expect(useEditorStore.getState().params.compositionMode).toBe(originalMode);
  });
});

describe('design validation and persistence', () => {
  it('serializes and validates a complete design', () => {
    const document = makeDocument();
    expect(validateDesign(JSON.parse(JSON.stringify(document)))).toEqual({ ok: true, document });
  });

  it('rejects unknown and out-of-range parameter data', () => {
    const document = makeDocument();
    expect(validateDesign({ ...document, params: { ...document.params, mystery: 1 } }).ok).toBe(false);
    expect(validateDesign({ ...document, params: { ...document.params, horizon: 2 } }).ok).toBe(false);
  });

  it('migrates schema zero with current parameter defaults', () => {
    const document = makeDocument();
    const { stop0: _stop0, stop1: _stop1, stop2: _stop2, stop3: _stop3, stopCount: _stopCount, stopOpacity0: _opacity0, stopOpacity1: _opacity1, stopOpacity2: _opacity2, stopOpacity3: _opacity3, gradientType: _type, gradientRotation: _rotation, ...legacyParams } = document.params;
    const migrated = validateDesign({ ...document, schemaVersion: 0, params: legacyParams });
    expect(migrated.ok).toBe(true);
    if (migrated.ok) expect(migrated.document.params.gradientType).toBe('linear');
  });

  it('writes saved designs and restores the autosave from IndexedDB', async () => {
    const document = makeDocument();
    const id = await saveDesign(document);
    await saveAutosave(document);
    expect((await listDesigns()).some((item) => item.id === id)).toBe(true);
    expect((await loadAutosave()).document?.name).toBe('Test study');
    await deleteDesign(id);
    expect((await listDesigns()).some((item) => item.id === id)).toBe(false);
  });
});

describe('editor operations', () => {
  it('undoes and redoes parameter edits', () => {
    const store = useEditorStore.getState();
    store.setParam('horizon', 0.66);
    store.undo();
    expect(useEditorStore.getState().params.horizon).toBe(GENERATOR_BY_ID.midnight.defaults.horizon);
    useEditorStore.getState().redo();
    expect(useEditorStore.getState().params.horizon).toBe(0.66);
  });

  it('keeps layer order changes undoable', () => {
    const layers = [artworkLayer, { ...artworkLayer, id: 'type', name: 'Type', kind: 'text' as const }, { ...artworkLayer, id: 'shape', kind: 'shape' as const }];
    useEditorStore.getState().loadSnapshot({ ...makeSnapshot(), layers });
    useEditorStore.getState().moveLayer('art', 1);
    expect(useEditorStore.getState().layers.map((layer) => layer.id)).toEqual(['type', 'art', 'shape']);
    useEditorStore.getState().undo();
    expect(useEditorStore.getState().layers.map((layer) => layer.id)).toEqual(['art', 'type', 'shape']);
  });

  it('resizes the canvas and scales its layers proportionally', () => {
    useEditorStore.getState().setCanvasSize(1000, 500, true);
    const state = useEditorStore.getState();
    expect([state.width, state.height]).toEqual([1000, 500]);
    expect(state.layers[0].scale).toBe(0.5);
  });
});

describe('colour and export helpers', () => {
  it('interpolates OKLab palette endpoints and midpoint', () => {
    expect(interpolateOklab('#000000', '#ffffff', 0)).toBe('#000000');
    expect(interpolateOklab('#000000', '#ffffff', 1)).toBe('#ffffff');
    expect(interpolateOklab('#000000', '#ffffff', 0.5)).toBe('#636363');
  });

  it('plans complete edge-safe tiles for high-resolution export', () => {
    const tiles = createTilePlan(5000, 3000, 2048);
    expect(tiles).toHaveLength(6);
    expect(tiles.reduce((sum, tile) => sum + tile.width * tile.height, 0)).toBe(5000 * 3000);
    expect(Math.max(...tiles.flatMap((tile) => [tile.width, tile.height]))).toBeLessThanOrEqual(2048);
    expect(() => createTilePlan(0, 20, 2048)).toThrow();
  });

  describe('versioned generator configurations', () => {
    const oldDocument = (generator: string, params: Record<string, unknown>) => ({
      schemaVersion: 1, name: 'Saved before the redesign', generator, seed: 72631, params, width: 1000, height: 1000,
      layers: [{ ...artworkLayer }], savedAt: '2026-11-01T00:00:00.000Z',
    });

    it('pins designs saved without a generator version to the frozen v1 generators', () => {
      for (const generator of ['midnight', 'lunar', 'solar'] as const) {
        const legacy = GENERATOR_BY_ID[`${generator}-v1` as const];
        const result = validateDesign(oldDocument(generator, { ...legacy.defaults, grain: 0.1 }));
        expect(result.ok).toBe(true);
        if (result.ok) {
          expect(result.document.generator).toBe(`${generator}-v1`);
          expect(result.document.generatorVersion).toBe(1);
          expect(result.document.params.grain).toBe(0.1);
        }
      }
    });

    it('fills missing parameters from the legacy defaults, not the redesigned ones', () => {
      const result = validateDesign(oldDocument('midnight', { background: '#03070d', color1: '#081827', color2: '#245c8d', color3: '#c4e6e8', gradientType: 'linear', gradientRotation: 90, stop0: 0, stop1: 0.33, stop2: 0.67, stop3: 1, stopCount: 4 }));
      expect(result.ok).toBe(true);
      if (result.ok) expect(result.document.params.horizon).toBe(GENERATOR_BY_ID['midnight-v1'].defaults.horizon);
    });

    it('stamps new documents with the current generator version and leaves them on the redesigned generator', () => {
      const document = createDocument({ name: 'New', ...makeSnapshot('lunar') });
      expect(document.generatorVersion).toBe(2);
      const result = validateDesign(JSON.parse(JSON.stringify(document)));
      expect(result.ok && result.document.generator).toBe('lunar');
    });

    it('does not remap generators that never had a v1', () => {
      const document = { ...createDocument({ name: 'H', ...makeSnapshot('horizon') }), generatorVersion: undefined };
      const result = validateDesign(JSON.parse(JSON.stringify(document)));
      expect(result.ok && result.document.generator).toBe('horizon');
    });

    it('hides legacy generators from the generator list and preset library', () => {
      expect(GENERATORS.some((generator) => generator.id.endsWith('-v1'))).toBe(false);
      expect(allPresets().some((preset) => preset.generator.endsWith('-v1'))).toBe(false);
      expect(GENERATORS.map((generator) => generator.id)).toEqual(['midnight', 'lunar', 'eclipse', 'solar', 'horizon', 'leak', 'aurora', 'contour', 'mesh', 'ripple', 'strata', 'halftone', 'paper']);
    });
  });

  describe('paper generator', () => {
    it('ships six blank stocks with folds and ageing off unless the stock needs them', () => {
      const presets = GENERATOR_BY_ID.paper.presets;
      expect(presets.map((preset) => preset.name)).toEqual(['Ivory', 'Cotton', 'Pulp', 'Folded', 'Carbon', 'Archive', 'Editorial', 'Crumpled', 'Newsprint']);
      const merged = (name: string) => ({ ...GENERATOR_BY_ID.paper.defaults, ...presets.find((preset) => preset.name === name)!.params });
      for (const name of ['Ivory', 'Cotton', 'Pulp', 'Carbon', 'Archive', 'Editorial', 'Newsprint']) expect(merged(name).foldEnabled).toBe(false);
      expect(merged('Folded').foldEnabled).toBe(true);
      for (const name of ['Ivory', 'Cotton', 'Pulp', 'Folded', 'Carbon', 'Editorial', 'Crumpled', 'Newsprint']) expect(merged(name).age).toBe(0);
      expect(merged('Archive').age).toBeGreaterThan(0);
    });

    it('validates its own defaults and presets', () => {
      for (const preset of GENERATOR_BY_ID.paper.presets) {
        const result = validateDesign(createDocument({ name: preset.name, ...makeSnapshot('paper'), params: { ...GENERATOR_BY_ID.paper.defaults, ...preset.params } as ParameterValues }));
        expect(result.ok).toBe(true);
      }
    });
  });

  describe('paper background', () => {
    it('places a paper substrate beneath the artwork and removes it cleanly', () => {
      useEditorStore.getState().setGenerator('lunar');
      useEditorStore.getState().setPaperBackground('paper-ivory');
      const withPaper = useEditorStore.getState().layers;
      expect(withPaper[0].kind).toBe('texture');
      expect(withPaper[0].source).toBe('paper-ivory');
      expect(withPaper.find((layer) => layer.kind === 'artwork')?.blendMode).toBe('multiply');
      useEditorStore.getState().setPaperBackground('paper-cotton');
      expect(useEditorStore.getState().layers.filter((layer) => layer.kind === 'texture')).toHaveLength(1);
      useEditorStore.getState().setPaperBackground(null);
      const without = useEditorStore.getState().layers;
      expect(without.some((layer) => layer.kind === 'texture')).toBe(false);
      expect(without.find((layer) => layer.kind === 'artwork')?.blendMode).toBe('normal');
    });
  });

  describe('print finish', () => {
    it('ships finish presets with unique ids that all validate and use known stocks', () => {
      expect(FINISH_PRESETS.slice(0, 8).map((preset) => preset.name)).toEqual(['Editorial Matte', 'Folded Poster', 'Fine Art Print', 'Dark Edition', 'Screen Printed', 'Archive Print', 'Independent Magazine', 'Riso Edition']);
      expect(new Set(FINISH_PRESETS.map((preset) => preset.id)).size).toBe(FINISH_PRESETS.length);
      for (const preset of FINISH_PRESETS) {
        expect(normalizePrintFinish(finishFromPreset(preset)).ok).toBe(true);
        expect(GENERATOR_BY_ID.paper.presets.some((stock) => stock.id === finishFromPreset(preset).stock)).toBe(true);
      }
    });

    it('rejects unknown versions, stocks, methods and non-finite values', () => {
      const good = createPrintFinish();
      expect(normalizePrintFinish({ ...good, version: 2 }).ok).toBe(false);
      expect(normalizePrintFinish({ ...good, stock: 'paper-missing' }).ok).toBe(false);
      expect(normalizePrintFinish({ ...good, method: 'Lithograph' }).ok).toBe(false);
      expect(normalizePrintFinish({ ...good, inkDensity: 'dense' }).ok).toBe(false);
    });

    it('fills settings added later from the defaults and drops unknown ones', () => {
      const { inkDensity: _removed, ...partial } = createPrintFinish();
      const result = normalizePrintFinish({ ...partial, notASetting: 3 });
      expect(result.ok && result.print.inkDensity).toBe(1);
      expect(result.ok && 'notASetting' in result.print).toBe(false);
    });

    it('saves and reopens a finished design, and leaves older designs without a finish untouched', () => {
      const print = finishFromPreset(FINISH_PRESETS[1]);
      const withPrint = createDocument({ name: 'Finished', ...makeSnapshot('horizon'), printFinish: print });
      const reopened = validateDesign(JSON.parse(JSON.stringify(withPrint)));
      expect(reopened.ok && reopened.document.printFinish).toEqual(print);
      const plain = createDocument({ name: 'Plain', ...makeSnapshot('horizon') });
      expect('printFinish' in plain).toBe(false);
      const plainReopened = validateDesign(JSON.parse(JSON.stringify(plain)));
      expect(plainReopened.ok && plainReopened.document.printFinish).toBeUndefined();
      expect(validateDesign({ ...JSON.parse(JSON.stringify(withPrint)), printFinish: { ...print, version: 9 } }).ok).toBe(false);
    });

    it('selecting a method applies that method\'s ink model, and print edits undo and redo', () => {
      const riso = applyPrintMethod(createPrintFinish(), 'Risograph');
      expect(riso.registration).toBeGreaterThan(1);
      expect(applyPrintMethod(riso, 'Fine Art').registration).toBe(0);
      const store = useEditorStore.getState();
      expect(store.printFinish ?? null).toBeNull();
      store.setPrintFinish(createPrintFinish());
      expect(useEditorStore.getState().printFinish?.enabled).toBe(true);
      useEditorStore.getState().setPrintFinish({ ...createPrintFinish(), inkDensity: 0.6 });
      useEditorStore.getState().undo();
      expect(useEditorStore.getState().printFinish?.inkDensity).toBe(1);
      useEditorStore.getState().undo();
      expect(useEditorStore.getState().printFinish).toBeNull();
      useEditorStore.getState().redo();
      expect(useEditorStore.getState().printFinish?.enabled).toBe(true);
    });

    it('maps a finish to paper shader inputs without changing the stock definition', () => {
      const params = printShaderParams(createPrintFinish({ stock: 'paper-crumpled', wrinkle: 0.5, textureVisibility: 0.5 }));
      const stock = GENERATOR_BY_ID.paper.presets.find((preset) => preset.id === 'paper-crumpled')!;
      expect(params.crumple).toBeCloseTo(Number(stock.params.crumple) * 0.5);
      expect(params.printMethod).toBe(0);
      expect(stock.params.crumple).toBe(0.8);
    });
  });
});
