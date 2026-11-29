import { RotateCcw, Shuffle } from 'lucide-react';
import { paramsAtTime } from '../../core/animation/keyframes';
import { GENERATOR_BY_ID, createDefaultParams } from '../../core/generators';
import { isPaperLayer } from '../../core/export/exportArtwork';
import { useEditorStore } from '../../store/editorStore';
import { useView } from '../canvas/viewStore';
import { Section, SelectField } from '../../ui/fields';
import { Button, IconButton } from '../../ui/primitives';
import type { DesignLayer } from '../../types/design';
import { GradientEditor } from './GradientEditor';
import { GroupedParameters, type ParamAccess } from './GroupedParameters';
import { AppearanceSection, TransformSection } from './LayerInspector';
import { MotionPanel } from './MotionPanel';
import { PrintFinishPanel } from './PrintFinishPanel';

const NO_PAPER = 'none';
const STOCKS = [{ value: NO_PAPER, label: 'None' }, ...GENERATOR_BY_ID.paper.presets.map((preset) => ({ value: preset.id, label: preset.name }))];
const ECLIPSE_STOPS = ['color1', 'color2', 'color3', 'highlight'];

export function GeneratorInspector({ artwork }: { artwork?: DesignLayer }) {
  const generatorId = useEditorStore((state) => state.generator);
  const storedParams = useEditorStore((state) => state.params);
  const tracks = useEditorStore((state) => state.animation?.tracks);
  const time = useView((state) => state.time);
  const params = paramsAtTime(storedParams, tracks, time);
  const locks = useEditorStore((state) => state.locks);
  const layers = useEditorStore((state) => state.layers);
  const toggleLock = useEditorStore((state) => state.toggleLock);
  const setParams = useEditorStore((state) => state.setParams);
  const setPaperBackground = useEditorStore((state) => state.setPaperBackground);
  const selectLayer = useEditorStore((state) => state.selectLayer);
  const definition = GENERATOR_BY_ID[generatorId];
  const paperLayer = layers.find((layer) => isPaperLayer(layer));
  const access: ParamAccess = {
    values: params, defaults: definition.defaults, locks, toggleLock,
    begin: () => useEditorStore.getState().beginEdit(),
    live: (patch) => setParams(patch, false),
    commit: (patch) => setParams(patch),
  };
  return <>
    <header className="inspector-head">
      <h1>{definition.name}</h1>
      <span className="inspector-head-actions">
        <IconButton label="Randomise everything" size="sm" onClick={() => useEditorStore.getState().randomize('all')}><Shuffle size={13} /></IconButton>
        <IconButton label={`Reset ${definition.name} to defaults`} size="sm" onClick={() => setParams(createDefaultParams(generatorId))}><RotateCcw size={13} /></IconButton>
      </span>
    </header>
    <div className="inspector-scroll">
      <GroupedParameters definitions={definition.parameters} access={access}
        lead={{ Colours: <GradientEditor params={params} colorKeys={generatorId === 'eclipse' ? ECLIPSE_STOPS : undefined} allowElliptical={generatorId === 'eclipse'} onLive={(patch) => setParams(patch, false)} onCommit={(patch) => setParams(patch)} /> }} />
      {generatorId !== 'paper' && <Section title="Paper background" defaultOpen={!!paperLayer}>
        <SelectField label="Stock" value={paperLayer?.source ?? NO_PAPER} options={STOCKS} onChange={(value) => setPaperBackground(value === NO_PAPER ? null : value)} />
        {paperLayer && <Button onClick={() => selectLayer(paperLayer.id)}>Edit every paper setting</Button>}
      </Section>}
      <MotionPanel />
      <PrintFinishPanel />
      {artwork && <>
        <TransformSection layer={artwork} defaultOpen={false} />
        <AppearanceSection layer={artwork} defaultOpen={false} />
      </>}
    </div>
  </>;
}
