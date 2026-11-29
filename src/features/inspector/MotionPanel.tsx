import { Pause, Play } from 'lucide-react';
import { ANIMATION_LIMITS, DEFAULT_ANIMATION, MOTION_PRESETS, MOTION_STYLES, type AnimationSettings } from '../../core/animation/motion';
import { useEditorStore } from '../../store/editorStore';
import { NumberField, Section, SelectField, SliderField, SwitchField } from '../../ui/fields';
import { Button } from '../../ui/primitives';
import { useView } from '../canvas/viewStore';

/** Subtle looping motion for the preview and for video / GIF export. Paper has nothing to move. */
export function MotionPanel() {
  const stored = useEditorStore((state) => state.animation);
  const generator = useEditorStore((state) => state.generator);
  const setAnimation = useEditorStore((state) => state.setAnimation);
  const playing = useView((state) => state.playing);
  const setView = useView((state) => state.set);
  if (generator === 'paper') return null;
  const settings = stored ?? DEFAULT_ANIMATION;
  const change = (patch: Partial<AnimationSettings>) => setAnimation({ ...settings, ...patch });
  const style = MOTION_STYLES.find((item) => item.value === settings.style);
  return <Section title="Motion" defaultOpen={playing || !!stored}>
    <Button variant={playing ? 'primary' : 'default'} onClick={() => setView({ playing: !playing })}>{playing ? <Pause size={14} /> : <Play size={14} />}{playing ? 'Pause preview' : 'Play preview'}<kbd>P</kbd></Button>
    <div className="motion-presets" role="group" aria-label="Motion presets">{MOTION_PRESETS.map((preset) => <button type="button" key={preset.id} className="chip" onClick={() => change(preset.values)}>{preset.label}</button>)}</div>
    <SelectField label="Movement" value={settings.style} options={MOTION_STYLES.map(({ value, label }) => ({ value, label }))} onChange={(value) => change({ style: value })} />
    {style && <p className="field-hint">{style.hint}</p>}
    <SliderField label="Amount" value={settings.amount} min={0} max={1} step={0.01} scale={100} suffix="%" onBegin={() => useEditorStore.getState().beginEdit()} onChange={(amount) => setAnimation({ ...settings, amount }, false)} />
    <SliderField label="Flow" value={settings.flow} min={0} max={1} step={0.01} scale={100} suffix="%" onBegin={() => useEditorStore.getState().beginEdit()} onChange={(flow) => setAnimation({ ...settings, flow }, false)} />
    <p className="field-hint">Flow evolves the light and texture inside the picture; Amount moves the whole frame.</p>
    <div className="field-pair">
      <NumberField label="Loop" value={settings.duration} min={ANIMATION_LIMITS.duration.min} max={ANIMATION_LIMITS.duration.max} suffix="s" onChange={(duration) => change({ duration })} />
      <NumberField label="Frame rate" value={settings.fps} min={ANIMATION_LIMITS.fps.min} max={ANIMATION_LIMITS.fps.max} suffix="fps" onChange={(fps) => change({ fps: Math.round(fps) })} />
    </div>
    <SwitchField label="Loop" hint="Off plays the timeline once and holds the last frame" checked={settings.loop} onChange={(loop) => change({ loop })} />
    <SwitchField label="Animate noise" hint="Fresh film grain on every frame. Off keeps the noise still while the picture moves." checked={settings.grain} onChange={(grain) => change({ grain })} />
  </Section>;
}
