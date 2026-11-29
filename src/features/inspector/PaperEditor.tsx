import { RotateCcw } from 'lucide-react';
import { GENERATOR_BY_ID, mergePreset } from '../../core/generators';
import { useEditorStore } from '../../store/editorStore';
import { NumberField, SelectField } from '../../ui/fields';
import { Button } from '../../ui/primitives';
import type { DesignLayer, ParameterValues } from '../../types/design';
import { GroupedParameters, type ParamAccess } from './GroupedParameters';

const paper = GENERATOR_BY_ID.paper;
const STOCKS = paper.presets.map((preset) => ({ value: preset.id, label: preset.name }));

/**
 * Edits a paper layer. The stock is only a starting point: every paper setting is exposed
 * and stored on the layer as an override, so nothing is reachable only through a preset.
 */
export function PaperEditor({ layer }: { layer: DesignLayer }) {
  const updateLayer = useEditorStore((state) => state.updateLayer);
  const preset = paper.presets.find((item) => item.id === layer.source) ?? paper.presets[0];
  const base = mergePreset(preset);
  const overrides = layer.params ?? {};
  const access: ParamAccess = {
    values: { ...base, ...overrides }, defaults: base,
    begin: () => useEditorStore.getState().beginEdit(),
    live: (patch) => updateLayer(layer.id, { params: { ...overrides, ...patch } as ParameterValues }, false),
    commit: (patch) => updateLayer(layer.id, { params: { ...overrides, ...patch } as ParameterValues }),
  };
  const customised = Object.keys(overrides).length > 0 || layer.seed !== undefined;
  return <>
    <div className="inspector-block">
      <SelectField label="Stock" value={layer.source ?? preset.id} options={STOCKS} onChange={(source) => updateLayer(layer.id, { source, name: `Paper · ${source.replace('paper-', '')}`, params: undefined, seed: undefined })} />
      <div className="field-pair">
        <NumberField label="Seed" value={layer.seed ?? preset.seed} min={0} max={4294967295} onChange={(seed) => updateLayer(layer.id, { seed })} />
        <Button variant="ghost" disabled={!customised} onClick={() => updateLayer(layer.id, { params: undefined, seed: undefined })}><RotateCcw size={12} />Reset to stock</Button>
      </div>
    </div>
    <GroupedParameters definitions={paper.parameters} access={access} />
  </>;
}
