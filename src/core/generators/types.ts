import type { GeneratorId, ParameterDefinition, ParameterValues, PresetDefinition } from '../../types/design';

export interface GeneratorDefinition {
  id: GeneratorId;
  name: string;
  description: string;
  defaults: ParameterValues;
  parameters: ParameterDefinition[];
  presets: PresetDefinition[];
  palettes: string[][];
}
