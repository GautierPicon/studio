import { useState } from 'react';
import { GENERATOR_BY_ID } from '../core/generators';
import {
  applyPrintMethod, createPrintFinish, FINISH_PRESETS, finishFromPreset, normalizePrintFinish, PRINT_METHODS,
  type PrintFinish, type PrintMethod,
} from '../core/print/printFinish';
import { useEditorStore } from '../store/editorStore';
import { SliderControl } from './App';

type NumericKey = { [K in keyof PrintFinish]: PrintFinish[K] extends number ? K : never }[keyof PrintFinish];

const CUSTOM_KEY = 'elaris.finishPresets';
interface CustomFinish { id: string; name: string; values: PrintFinish; }

function readCustom(): CustomFinish[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(CUSTOM_KEY) ?? '[]') as { id: string; name: string; values: unknown }[];
    return parsed.flatMap((item) => {
      const result = normalizePrintFinish(item.values);
      return result.ok ? [{ id: item.id, name: item.name, values: result.print }] : [];
    });
  } catch { return []; }
}
function writeCustom(list: CustomFinish[]) {
  try { localStorage.setItem(CUSTOM_KEY, JSON.stringify(list)); } catch { /* storage can be unavailable; presets then last for the session only */ }
}

/** Print Finish inspector: one compact block under the artwork-layer controls. Everything is non-destructive. */
export function PrintFinishPanel() {
  const print = useEditorStore((state) => state.printFinish);
  const setPrintFinish = useEditorStore((state) => state.setPrintFinish);
  const [custom, setCustom] = useState<CustomFinish[]>(readCustom);
  const [name, setName] = useState('');
  const beginEdit = () => useEditorStore.getState().beginEdit();

  if (!print) {
    return <section className="print-finish">
      <div className="inspector-section-head fixed"><span>Print Finish</span><span className="head-rule" /></div>
      <p className="print-finish-note">Print the artwork onto a physical paper stock: ink absorption, folds and scan.</p>
      <div className="inspector-actions"><button onClick={() => setPrintFinish(finishFromPreset(FINISH_PRESETS[0]))}>Enable Print Finish</button></div>
    </section>;
  }

  const update = (values: Partial<PrintFinish>, history = true) => setPrintFinish({ ...print, ...values }, history);
  const slide = (label: string, key: NumericKey, min: number, max: number, step = 0.01) =>
    <SliderControl label={label} value={print[key]} min={min} max={max} step={step} beginEdit={beginEdit} onChange={(value) => update({ [key]: value }, false)} />;
  const allPresets = [...FINISH_PRESETS.map((preset) => ({ id: preset.id, name: preset.name })), ...custom.map((preset) => ({ id: `custom:${preset.id}`, name: `${preset.name} (saved)` }))];

  const applyPreset = (id: string) => {
    const saved = id.startsWith('custom:') ? custom.find((preset) => `custom:${preset.id}` === id) : undefined;
    if (saved) { setPrintFinish({ ...saved.values, enabled: print.enabled, scope: print.scope, intensity: print.intensity }); return; }
    const preset = FINISH_PRESETS.find((item) => item.id === id);
    if (preset) setPrintFinish(finishFromPreset(preset, print));
  };
  const savePreset = () => {
    const label = name.trim();
    if (!label) return;
    const next = [...custom.filter((preset) => preset.name !== label), { id: `${Date.now().toString(36)}`, name: label, values: print }];
    setCustom(next);
    writeCustom(next);
    setName('');
  };

  return <section className="print-finish">
    <div className="inspector-section-head fixed"><span>Print Finish</span><span className="head-rule" /></div>
    <label className="check-row"><input type="checkbox" checked={print.enabled} onChange={(event) => update({ enabled: event.target.checked })} /><span>Apply print finish</span></label>
    {print.enabled && <>
      <div className="control-row"><label htmlFor="print-preset">Finish</label>
        <select id="print-preset" value="" onChange={(event) => event.target.value && applyPreset(event.target.value)}>
          <option value="">Choose a finish…</option>
          {allPresets.map((preset) => <option key={preset.id} value={preset.id}>{preset.name}</option>)}
        </select></div>
      <div className="control-row"><label htmlFor="print-scope">Applies to</label>
        <select id="print-scope" value={print.scope} onChange={(event) => update({ scope: event.target.value as PrintFinish['scope'] })}>
          <option value="composition">Entire composition</option><option value="artwork">Artwork layer only</option>
        </select></div>
      {slide('Intensity', 'intensity', 0, 1)}

      <div className="print-group-title">Paper</div>
      <div className="control-row"><label htmlFor="print-stock">Paper stock</label>
        <select id="print-stock" value={print.stock} onChange={(event) => update({ stock: event.target.value, paperColour: null })}>
          {GENERATOR_BY_ID.paper.presets.map((preset) => <option key={preset.id} value={preset.id}>{preset.name}</option>)}
        </select></div>
      <div className="control-row control-color-row"><label>Paper colour</label>
        <input type="color" aria-label="Paper colour" value={print.paperColour ?? String(GENERATOR_BY_ID.paper.presets.find((preset) => preset.id === print.stock)?.params.background ?? GENERATOR_BY_ID.paper.defaults.background)}
          onFocus={beginEdit} onChange={(event) => update({ paperColour: event.target.value }, false)} />
        {print.paperColour && <button className="subtle-button" onClick={() => update({ paperColour: null })}>Reset</button>}</div>
      {slide('Texture visibility', 'textureVisibility', 0, 1.6)}
      {slide('Surface relief', 'relief', 0, 1.6)}

      <div className="print-group-title">Ink</div>
      <div className="control-row"><label htmlFor="print-method">Print method</label>
        <select id="print-method" value={print.method} onChange={(event) => setPrintFinish(applyPrintMethod(print, event.target.value as PrintMethod))}>
          {PRINT_METHODS.map((method) => <option key={method} value={method}>{method}</option>)}
        </select></div>
      {slide('Ink density', 'inkDensity', 0.3, 1.4)}
      {slide('Absorption', 'absorption', 0, 1)}
      {slide('Ink spread', 'spread', 0, 2)}
      {slide('Coverage variation', 'variation', 0, 1)}
      {slide('Black density', 'blackDensity', 0, 1)}
      {slide('White underbase', 'underbase', 0, 1)}

      <div className="print-group-title">Colour</div>
      {slide('Saturation', 'saturation', 0.4, 1.4)}
      {slide('Contrast', 'contrast', 0.7, 1.4)}
      {slide('Colour fidelity', 'fidelity', 0, 1)}
      {slide('Limited palette (levels)', 'limitedPalette', 0, 8, 1)}

      <div className="print-group-title">Physical</div>
      {slide('Fold visibility', 'foldVisibility', 0, 1.6)}
      {slide('Wrinkle strength', 'wrinkle', 0, 1.6)}
      {slide('Ink wear', 'wear', 0, 1)}
      {slide('Surface imperfections', 'imperfections', 0, 1)}

      <div className="print-group-title">Scan</div>
      <label className="check-row"><input type="checkbox" checked={print.scanEnabled} onChange={(event) => update({ scanEnabled: event.target.checked })} /><span>Scan treatment</span></label>
      {print.scanEnabled && <>
        {slide('Exposure', 'scanExposure', -0.5, 0.5)}
        {slide('Softness', 'scanSoftness', 0, 1)}
        {slide('Grain', 'scanGrain', 0, 1)}
        {slide('Colour cast', 'scanCast', -1, 1)}
      </>}

      <details className="print-advanced"><summary>Advanced</summary>
        {slide('Maximum coverage', 'maxCoverage', 0.6, 1)}
        {slide('Ink pooling', 'pooling', 0, 1)}
        {slide('Pigment dropout', 'dropout', 0, 0.5)}
        {slide('Registration offset', 'registration', 0, 4)}
        {slide('Ink cracking', 'crack', 0, 1)}
        {slide('Fold distortion', 'distort', 0, 2)}
        {slide('Stochastic stipple', 'stipple', 0, 1)}
        {slide('Halftone screen', 'halftone', 0, 1)}
        {slide('Scan illumination', 'scanIllum', 0, 1)}
        {slide('Scan texture', 'scanStreak', 0, 1)}
        {slide('Scan edge shading', 'scanEdge', 0, 1)}
        <label className="check-row"><input type="checkbox" checked={print.forceFolds} onChange={(event) => update({ forceFolds: event.target.checked })} /><span>Force folds on this stock</span></label>
        {print.method === 'Risograph' && <div className="control-row control-color-row"><label>Riso inks</label>
          <input type="color" aria-label="Riso ink A" value={print.inkA} onFocus={beginEdit} onChange={(event) => update({ inkA: event.target.value }, false)} />
          <input type="color" aria-label="Riso ink B" value={print.inkB} onFocus={beginEdit} onChange={(event) => update({ inkB: event.target.value }, false)} /></div>}
      </details>

      <div className="print-save-row"><input aria-label="Finish name" placeholder="Save these settings as…" value={name} onChange={(event) => setName(event.target.value)} /><button onClick={savePreset} disabled={!name.trim()}>Save</button></div>
      <div className="inspector-actions"><button onClick={() => setPrintFinish(createPrintFinish({ ...print, ...applyPrintMethod(print, print.method) }))}>Reset method defaults</button><button onClick={() => setPrintFinish(null)}>Remove</button></div>
    </>}
  </section>;
}
