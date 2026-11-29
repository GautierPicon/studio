import type { ReactNode } from 'react';
import { SECTION_ORDER } from '../../core/generators/sections';
import { ColorField, NumberField, Section, SelectField, SliderField, SwitchField } from '../../ui/fields';
import type { EditorSection, ParameterDefinition, ParameterValues, ParamValue } from '../../types/design';

/** How a group of parameters reads and writes its values. Live writes skip history; the gesture's `begin` records one undo step. */
export interface ParamAccess {
  values: ParameterValues;
  defaults: ParameterValues;
  begin: () => void;
  live: (patch: ParameterValues) => void;
  commit: (patch: ParameterValues) => void;
  locks?: string[];
  toggleLock?: (key: string) => void;
}

const COLLAPSED_BY_DEFAULT: EditorSection[] = ['Texture', 'Geometry', 'Effects', 'Folds', 'Ageing', 'Advanced'];

/** The palette lock covers the four base colours; other parameters lock individually. */
const lockKeyFor = (definition: ParameterDefinition) => definition.kind === 'color' ? (definition.id === 'background' ? 'palette' : null) : definition.id;

export function ParameterControl({ definition, access }: { definition: ParameterDefinition; access: ParamAccess }) {
  const { id, label } = definition;
  const raw = access.values[id] as ParamValue | undefined;
  const lockKey = lockKeyFor(definition);
  const lock = lockKey && access.toggleLock ? { locked: !!access.locks?.includes(lockKey), onToggleLock: () => access.toggleLock?.(lockKey) } : {};
  switch (definition.kind) {
    case 'color': return <ColorField label={label} value={typeof raw === 'string' ? raw : '#000000'} onBegin={access.begin} onChange={(value) => access.live({ [id]: value })} onCommit={(value) => access.commit({ [id]: value })} {...lock} />;
    case 'toggle': return <SwitchField label={label} checked={Boolean(raw)} onChange={(value) => access.commit({ [id]: value })} />;
    case 'select': return <SelectField label={label} value={String(raw ?? '')} options={(definition.options ?? []).map((option) => ({ value: option, label: option }))} onChange={(value) => access.commit({ [id]: value })} {...lock} />;
    case 'number': return <NumberField label={label} value={typeof raw === 'number' ? raw : 0} min={definition.min} max={definition.max} step={definition.step} suffix={definition.suffix} onChange={(value) => access.commit({ [id]: value })} />;
    default: {
      const min = definition.min ?? 0;
      return <SliderField label={label} value={typeof raw === 'number' ? raw : min} min={min} max={definition.max ?? 1} step={definition.step ?? 0.01} suffix={definition.suffix} onBegin={access.begin} onChange={(value) => access.live({ [id]: value })} {...lock} />;
    }
  }
}

/** Renders parameter definitions grouped into collapsible sections, in the standard order. */
export function GroupedParameters({ definitions, access, lead, only }: { definitions: ParameterDefinition[]; access: ParamAccess; lead?: Partial<Record<EditorSection, ReactNode>>; only?: EditorSection[] }) {
  return <>{SECTION_ORDER.filter((section) => !only || only.includes(section)).map((section) => {
    const items = definitions.filter((definition) => definition.section === section);
    if (!items.length) return null;
    const reset = () => access.commit(Object.fromEntries(items.map((item) => [item.id, access.defaults[item.id]])));
    return <Section key={section} title={section} defaultOpen={!COLLAPSED_BY_DEFAULT.includes(section)} onReset={reset}>
      {lead?.[section]}
      {items.map((definition) => <ParameterControl key={definition.id} definition={definition} access={access} />)}
    </Section>;
  })}</>;
}
