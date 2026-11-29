import * as Popover from '@radix-ui/react-popover';
import { Plus, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { GENERATORS, GENERATOR_BY_ID, mergePreset } from '../../core/generators';
import { useEditorStore } from '../../store/editorStore';
import { Segmented } from '../../ui/fields';
import { Button, IconButton } from '../../ui/primitives';
import type { GeneratorId, PresetDefinition } from '../../types/design';
import { PreviewThumb } from './PreviewThumb';
import { useUserPresets } from './userPresets';

type Scope = 'this' | 'all';

function GeneratorCard({ id, selected, onSelect }: { id: GeneratorId; selected: boolean; onSelect: () => void }) {
  const generator = GENERATOR_BY_ID[id];
  const preset = generator.presets[0];
  const params = useMemo(() => mergePreset(preset), [preset]);
  return <button type="button" className={`card ${selected ? 'selected' : ''}`} onClick={onSelect} aria-pressed={selected}>
    <PreviewThumb generator={id} seed={preset.seed} params={params} />
    <span>{generator.name}</span>
  </button>;
}

function PresetCard({ preset, onApply, onRemove }: { preset: PresetDefinition; onApply: () => void; onRemove?: () => void }) {
  const params = useMemo(() => mergePreset(preset), [preset]);
  return <div className="card-wrap">
    <button type="button" className="card" onClick={onApply}><PreviewThumb generator={preset.generator} seed={preset.seed} params={params} /><span>{preset.name}</span></button>
    {onRemove && <IconButton label={`Delete ${preset.name}`} size="sm" className="card-remove" onClick={onRemove}><X size={12} /></IconButton>}
  </div>;
}

export function CreatePanel() {
  const generatorId = useEditorStore((state) => state.generator);
  const setGenerator = useEditorStore((state) => state.setGenerator);
  const applyPreset = useEditorStore((state) => state.applyPreset);
  const userPresets = useUserPresets((state) => state.presets);
  const [scope, setScope] = useState<Scope>('this');
  const [name, setName] = useState('');
  const own = userPresets.filter((preset) => scope === 'all' || preset.generator === generatorId);
  const builtIn = scope === 'all' ? GENERATORS.flatMap((generator) => generator.presets) : GENERATOR_BY_ID[generatorId].presets;
  const save = () => {
    const state = useEditorStore.getState();
    useUserPresets.getState().save(name, state.generator, state.seed, state.params);
    setName('');
  };
  return <div className="panel-scroll">
    <h2 className="panel-title">Generator</h2>
    <div className="card-grid">{GENERATORS.map((generator) => <GeneratorCard key={generator.id} id={generator.id} selected={generator.id === generatorId} onSelect={() => setGenerator(generator.id)} />)}</div>
    <div className="panel-title-row">
      <h2 className="panel-title">Presets</h2>
      <Popover.Root>
        <Popover.Trigger asChild><IconButton label="Save current settings as a preset" size="sm"><Plus size={14} /></IconButton></Popover.Trigger>
        <Popover.Portal><Popover.Content className="popover save-popover" sideOffset={6} align="end">
          <input autoFocus aria-label="Preset name" placeholder="Name this preset" value={name} onChange={(event) => setName(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter' && name.trim()) { save(); (event.currentTarget.closest('[data-radix-popper-content-wrapper]')?.querySelector('button') as HTMLButtonElement | null)?.click(); } }} />
          <Popover.Close asChild><Button variant="primary" disabled={!name.trim()} onClick={save}>Save</Button></Popover.Close>
        </Popover.Content></Popover.Portal>
      </Popover.Root>
    </div>
    <Segmented label="Preset scope" value={scope} options={[{ value: 'this', label: GENERATOR_BY_ID[generatorId].name }, { value: 'all', label: 'All' }]} onChange={setScope} />
    <div className="card-grid presets">
      {own.map((preset) => <PresetCard key={preset.id} preset={preset} onApply={() => applyPreset(preset)} onRemove={() => useUserPresets.getState().remove(preset.id)} />)}
      {builtIn.map((preset) => <PresetCard key={preset.id} preset={preset} onApply={() => applyPreset(preset)} />)}
    </div>
  </div>;
}
