import { BookmarkPlus } from 'lucide-react';
import { useState } from 'react';
import * as Popover from '@radix-ui/react-popover';
import { GENERATOR_BY_ID } from '../../core/generators';
import {
  applyPrintMethod, createPrintFinish, FINISH_PRESETS, finishFromPreset, normalizePrintFinish, PRINT_METHODS,
  type PrintFinish, type PrintMethod,
} from '../../core/print/printFinish';
import { useEditorStore } from '../../store/editorStore';
import { ColorField, Section, Segmented, SelectField, SliderField, SwitchField } from '../../ui/fields';
import { Button, IconButton } from '../../ui/primitives';
import type { ParameterValues } from '../../types/design';
import { GroupedParameters, type ParamAccess } from './GroupedParameters';

type NumericKey = Exclude<{ [K in keyof PrintFinish]-?: PrintFinish[K] extends number ? K : never }[keyof PrintFinish], 'stockSeed'>;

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
  try { localStorage.setItem(CUSTOM_KEY, JSON.stringify(list)); } catch { /* storage can be unavailable; finishes then last for the session only */ }
}

const paper = GENERATOR_BY_ID.paper;
const STOCKS = paper.presets.map((preset) => ({ value: preset.id, label: preset.name }));
const METHODS = PRINT_METHODS.map((method) => ({ value: method, label: method }));
const SCOPES = [{ value: 'composition', label: 'Everything' }, { value: 'artwork', label: 'Artwork only' }] as const;

/** Prints the composition onto a paper stock. Every stock and ink setting is a plain control; the presets only fill them in. */
export function PrintFinishPanel() {
  const print = useEditorStore((state) => state.printFinish);
  const setPrintFinish = useEditorStore((state) => state.setPrintFinish);
  const [custom, setCustom] = useState<CustomFinish[]>(readCustom);
  const [name, setName] = useState('');
  const beginEdit = () => useEditorStore.getState().beginEdit();

  if (!print) return <Section title="Print finish" defaultOpen={false}>
    <SwitchField label="Print finish" checked={false} onChange={() => setPrintFinish(finishFromPreset(FINISH_PRESETS[0]))} />
  </Section>;

  const update = (values: Partial<PrintFinish>, history = true) => setPrintFinish({ ...print, ...values }, history);
  const slide = (label: string, key: NumericKey, min: number, max: number, step = 0.01) =>
    <SliderField label={label} value={print[key]} min={min} max={max} step={step} onBegin={beginEdit} onChange={(value) => update({ [key]: value }, false)} />;

  const finishOptions = [{ value: 'custom', label: 'Custom' }, ...FINISH_PRESETS.map((preset) => ({ value: preset.id, label: preset.name })), ...custom.map((preset) => ({ value: `custom:${preset.id}`, label: `${preset.name} ★` }))];
  const applyPreset = (id: string) => {
    const saved = id.startsWith('custom:') ? custom.find((preset) => `custom:${preset.id}` === id) : undefined;
    if (saved) { setPrintFinish({ ...saved.values, enabled: print.enabled, scope: print.scope, intensity: print.intensity }); return; }
    const preset = FINISH_PRESETS.find((item) => item.id === id);
    if (preset) setPrintFinish(finishFromPreset(preset, print));
  };
  const savePreset = () => {
    const label = name.trim();
    if (!label) return;
    const next = [...custom.filter((preset) => preset.name !== label), { id: Date.now().toString(36), name: label, values: print }];
    setCustom(next);
    writeCustom(next);
    setName('');
  };

  const stock = paper.presets.find((preset) => preset.id === print.stock) ?? paper.presets[0];
  const stockAccess: ParamAccess = {
    values: { ...paper.defaults, ...stock.params, ...print.stockParams } as ParameterValues, defaults: { ...paper.defaults, ...stock.params } as ParameterValues,
    begin: beginEdit,
    live: (patch) => update({ stockParams: { ...print.stockParams, ...patch } as ParameterValues, paperColour: null }, false),
    commit: (patch) => update({ stockParams: { ...print.stockParams, ...patch } as ParameterValues, paperColour: null }),
  };
  const resetBtn = <Button variant="ghost" onClick={() => setPrintFinish(createPrintFinish({ ...print, ...applyPrintMethod(print, print.method), stockParams: {}, paperColour: null }))}>Reset to method defaults</Button>;

  return <Section title="Print finish" actions={<Button variant="ghost" className="mini" onClick={() => setPrintFinish(null)}>Remove</Button>}>
    <SwitchField label="Print finish" checked={print.enabled} onChange={(enabled) => update({ enabled })} />
    {print.enabled && <>
      <div className="field row-field"><span className="row-label">Finish</span><span className="row-control"><SelectField bare label="Finish preset" value="custom" options={finishOptions} onChange={applyPreset} /></span>
        <Popover.Root><Popover.Trigger asChild><IconButton label="Save as finish preset" size="sm"><BookmarkPlus size={13} /></IconButton></Popover.Trigger>
          <Popover.Portal><Popover.Content className="popover save-popover" sideOffset={6} align="end">
            <input autoFocus aria-label="Finish name" placeholder="Name this finish" value={name} onChange={(event) => setName(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') savePreset(); }} />
            <Popover.Close asChild><Button variant="primary" disabled={!name.trim()} onClick={savePreset}>Save</Button></Popover.Close>
          </Popover.Content></Popover.Portal></Popover.Root></div>
      <Segmented label="Applies to" value={print.scope} options={SCOPES} onChange={(scope) => update({ scope })} />
      {slide('Intensity', 'intensity', 0, 1)}

      <Section title="Paper" defaultOpen={false}>
        <SelectField label="Paper stock" value={print.stock} options={STOCKS} onChange={(next) => update({ stock: next, paperColour: null, stockParams: {}, stockSeed: undefined })} />
        {slide('Texture visibility', 'textureVisibility', 0, 1.6)}
        {slide('Surface relief', 'relief', 0, 1.6)}
        {slide('Fold visibility', 'foldVisibility', 0, 1.6)}
        {slide('Wrinkle strength', 'wrinkle', 0, 1.6)}
        <Section title="Customise stock" defaultOpen={false} onReset={() => update({ stockParams: {}, paperColour: null })}>
          <GroupedParameters definitions={paper.parameters} access={stockAccess} />
        </Section>
      </Section>

      <Section title="Ink" defaultOpen={false}>
        <SelectField label="Method" value={print.method} options={METHODS} onChange={(method: PrintMethod) => setPrintFinish(applyPrintMethod(print, method))} />
        {slide('Ink density', 'inkDensity', 0.3, 1.4)}
        {slide('Absorption', 'absorption', 0, 1)}
        {slide('Ink spread', 'spread', 0, 2)}
        {slide('Coverage variation', 'variation', 0, 1)}
        {slide('Black density', 'blackDensity', 0, 1)}
        {slide('White underbase', 'underbase', 0, 1)}
        {slide('Ink wear', 'wear', 0, 1)}
        {slide('Imperfections', 'imperfections', 0, 1)}
      </Section>

      <Section title="Colour" defaultOpen={false}>
        {slide('Saturation', 'saturation', 0.4, 1.4)}
        {slide('Contrast', 'contrast', 0.7, 1.4)}
        {slide('Colour fidelity', 'fidelity', 0, 1)}
        {slide('Limited palette', 'limitedPalette', 0, 8, 1)}
      </Section>

      <Section title="Scan" defaultOpen={false}>
        <SwitchField label="Scan treatment" checked={print.scanEnabled} onChange={(scanEnabled) => update({ scanEnabled })} />
        {print.scanEnabled && <>
          {slide('Exposure', 'scanExposure', -0.5, 0.5)}
          {slide('Softness', 'scanSoftness', 0, 1)}
          {slide('Grain', 'scanGrain', 0, 1)}
          {slide('Colour cast', 'scanCast', -1, 1)}
          {slide('Illumination', 'scanIllum', 0, 1)}
          {slide('Texture', 'scanStreak', 0, 1)}
          {slide('Edge shading', 'scanEdge', 0, 1)}
        </>}
      </Section>

      <Section title="Fine control" defaultOpen={false}>
        {slide('Maximum coverage', 'maxCoverage', 0.6, 1)}
        {slide('Ink pooling', 'pooling', 0, 1)}
        {slide('Pigment dropout', 'dropout', 0, 0.5)}
        {slide('Registration offset', 'registration', 0, 4)}
        {slide('Ink cracking', 'crack', 0, 1)}
        {slide('Fold distortion', 'distort', 0, 2)}
        {slide('Stochastic stipple', 'stipple', 0, 1)}
        {slide('Halftone screen', 'halftone', 0, 1)}
        <SwitchField label="Force folds" checked={print.forceFolds} onChange={(forceFolds) => update({ forceFolds })} />
        {print.method === 'Risograph' && <>
          <ColorField label="Riso ink A" value={print.inkA} onBegin={beginEdit} onChange={(inkA) => update({ inkA }, false)} />
          <ColorField label="Riso ink B" value={print.inkB} onBegin={beginEdit} onChange={(inkB) => update({ inkB }, false)} />
        </>}
        {resetBtn}
      </Section>
    </>}
  </Section>;
}
