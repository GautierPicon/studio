import * as Menu from '@radix-ui/react-dropdown-menu';
import { ArrowLeftFromLine, ArrowRightToLine, ChevronDown, Diamond, Pause, Play, Plus, Repeat, SkipBack, SkipForward, Trash2, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { keyframeAt, moveKeyframe, removeKeyframe, updateKeyframe, upsertKeyframe, valueAt, type Keyframe } from '../../core/animation/keyframes';
import { ANIMATION_LIMITS, DEFAULT_ANIMATION, frameCount } from '../../core/animation/motion';
import { addTransition, DEFAULT_TRANSITION, TRANSITION_STYLES, type TransitionMode, type TransitionStyle } from '../../core/animation/transitions';
import { leafLayers } from '../../core/layers/tree';
import { useEditorStore } from '../../store/editorStore';
import { NumberField } from '../../ui/fields';
import { Button, IconButton } from '../../ui/primitives';
import { toast } from '../../ui/toast';
import { useView } from '../canvas/viewStore';
import { EasingPicker } from './EasingPicker';
import { useTimelineModel, type TrackRow } from './rows';

/** Horizontal room kept either side of the lane so a keyframe at 0 or at the end is not clipped. */
const LANE_INSET = 10;

const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));
const formatTime = (seconds: number) => `${seconds.toFixed(2)}s`;
const decimalsFor = (step: number) => (step >= 1 ? 0 : step >= 0.1 ? 1 : 2);

/** A small number box for a track's value at the playhead. */
function ValueBox({ row, onCommit }: { row: TrackRow; onCommit: (value: number) => void }) {
  const shown = Number((row.value * row.scale).toFixed(decimalsFor(row.step * row.scale)));
  return <input className="tl-value" inputMode="decimal" aria-label={`${row.label} value`} key={shown} defaultValue={shown}
    onFocus={(event) => event.currentTarget.select()}
    onBlur={(event) => { const next = Number(event.currentTarget.value); if (event.currentTarget.value.trim() !== '' && Number.isFinite(next)) onCommit(clamp(next / row.scale, row.min, row.max)); else event.currentTarget.value = String(shown); }}
    onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); if (event.key === 'Escape') { event.currentTarget.value = String(shown); event.currentTarget.blur(); } }} />;
}

export function TimelinePanel() {
  const { time, playing, selectedKeyframe, set: setView } = useView();
  const animation = useEditorStore((state) => state.animation);
  const settings = animation ?? DEFAULT_ANIMATION;
  const model = useTimelineModel();
  const rowsRef = useRef(model.rows);
  rowsRef.current = model.rows;
  const laneRef = useRef<HTMLDivElement>(null);
  const moving = useRef<{ key: string; id: string } | null>(null);
  /** How long "Animate in / out" moves take, and how long they wait. Kept while the panel is open. */
  const [transition, setTransition] = useState({ ...DEFAULT_TRANSITION });
  const duration = settings.duration;
  const fps = settings.fps;
  const store = useEditorStore.getState();

  const snap = (seconds: number, free = false) => clamp(free ? seconds : Math.round(seconds * fps) / fps, 0, duration);
  const timeAtPointer = (clientX: number, track: HTMLElement | null, free: boolean) => {
    const box = (track ?? laneRef.current)?.getBoundingClientRect();
    if (!box || box.width <= 0) return 0;
    return snap(((clientX - box.left) / box.width) * duration, free);
  };
  const percent = (seconds: number) => `${(clamp(seconds / duration, 0, 1) * 100).toFixed(3)}%`;
  const setTime = (seconds: number) => setView({ time: snap(seconds), playing: false });
  const update = (patch: Partial<typeof settings>, history = true) => store.setAnimation({ ...settings, ...patch }, history);

  // ---------- playhead ----------
  const scrub = (event: React.PointerEvent<HTMLElement>) => {
    event.preventDefault();
    const track = event.currentTarget.closest('.tl-ruler, .tl-lane')?.querySelector<HTMLElement>('.tl-track') ?? laneRef.current;
    const at = (clientX: number, free: boolean) => setView({ time: timeAtPointer(clientX, track, free), playing: false });
    at(event.clientX, event.altKey);
    event.currentTarget.setPointerCapture(event.pointerId);
    const move = (moveEvent: PointerEvent) => at(moveEvent.clientX, moveEvent.altKey);
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };
  const step = (frames: number) => setTime(Math.round(time * fps) / fps + frames / fps);

  // ---------- keyframes ----------
  const owner = (row: TrackRow) => row.key;
  const selected = selectedKeyframe ? model.rows.find((row) => owner(row) === selectedKeyframe.owner)?.keyframes.find((keyframe) => keyframe.id === selectedKeyframe.id) : undefined;
  const selectedRow = selectedKeyframe ? model.rows.find((row) => owner(row) === selectedKeyframe.owner) : undefined;

  const toggleAtPlayhead = (row: TrackRow) => {
    const at = snap(time);
    setView({ time: at, playing: false });
    const existing = keyframeAt(row.keyframes, at);
    if (existing) {
      const rest = removeKeyframe(row.keyframes, existing.id);
      row.setTrack(rest.length ? rest : null);
      if (selectedKeyframe?.id === existing.id) setView({ selectedKeyframe: null });
    } else {
      const next = upsertKeyframe(row.keyframes, at, row.value);
      row.setTrack(next);
      setView({ selectedKeyframe: { owner: owner(row), id: keyframeAt(next, at)!.id } });
    }
  };

  const startDrag = (event: React.PointerEvent<HTMLButtonElement>, row: TrackRow, keyframe: Keyframe) => {
    event.preventDefault();
    event.stopPropagation();
    setView({ selectedKeyframe: { owner: owner(row), id: keyframe.id }, time: keyframe.time, playing: false });
    const track = event.currentTarget.closest<HTMLElement>('.tl-track');
    event.currentTarget.setPointerCapture(event.pointerId);
    store.beginEdit();
    moving.current = { key: owner(row), id: keyframe.id };
    const move = (moveEvent: PointerEvent) => {
      const current = rowsRef.current.find((item) => item.key === moving.current?.key);
      if (!current || !moving.current) return;
      const at = timeAtPointer(moveEvent.clientX, track, moveEvent.altKey);
      current.setTrack(moveKeyframe(current.keyframes, moving.current.id, at, duration), false);
      setView({ time: at });
    };
    const up = () => { moving.current = null; window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  const deleteSelected = () => {
    if (!selectedRow || !selected) return;
    const rest = removeKeyframe(selectedRow.keyframes, selected.id);
    selectedRow.setTrack(rest.length ? rest : null);
    setView({ selectedKeyframe: null });
  };

  // ---------- animate in / out ----------
  const applyTransition = (mode: TransitionMode, style: TransitionStyle) => {
    const state = useEditorStore.getState();
    const targets = leafLayers(state.layers, state.selectedLayerIds);
    if (!targets.length) { toast('Select a layer to animate'); return; }
    state.beginEdit();
    for (const layer of targets) state.setLayerKeyframes(layer.id, addTransition(layer, mode, style, transition, duration), false);
    // play it back from the start, so the move is what you see
    setView({ time: 0, playing: true });
  };

  const hasAnything = model.rows.some((row) => row.keyframes.length > 0);
  const clearAll = () => {
    const state = useEditorStore.getState();
    state.beginEdit();
    for (const layer of leafLayers(state.layers, state.selectedLayerIds)) state.setLayerKeyframes(layer.id, undefined, false);
    if (state.animation?.tracks) state.setAnimation({ ...state.animation, tracks: undefined }, false);
    setView({ selectedKeyframe: null });
  };

  // ---------- keyboard ----------
  // A selected keyframe takes Delete before the layer shortcuts do, wherever focus happens to be (closing the easing
  // popover, for one, leaves it on the page body). Typing in a field and open dialogs are left alone.
  const deleteRef = useRef(deleteSelected);
  deleteRef.current = deleteSelected;
  const hasSelection = !!selected;
  useEffect(() => {
    if (!hasSelection) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Delete' && event.key !== 'Backspace') return;
      const target = event.target;
      if (target instanceof HTMLElement && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))) return;
      if (document.querySelector('[role="dialog"]')) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      deleteRef.current();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [hasSelection]);
  const onKeyDown = (event: React.KeyboardEvent<HTMLElement>) => {
    if (event.target instanceof HTMLInputElement) return;
    const handled = () => { event.preventDefault(); event.stopPropagation(); };
    if (event.key === 'ArrowLeft') { handled(); step(event.shiftKey ? -10 : -1); }
    else if (event.key === 'ArrowRight') { handled(); step(event.shiftKey ? 10 : 1); }
    else if (event.key === 'Home') { handled(); setTime(0); }
    else if (event.key === 'End') { handled(); setTime(duration); }
  };

  const ticks = Array.from({ length: Math.floor(duration / (duration <= 10 ? 1 : duration <= 20 ? 2 : 5)) + 1 }, (_, i) => i * (duration <= 10 ? 1 : duration <= 20 ? 2 : 5));

  const transitionMenu = (mode: TransitionMode, label: string, Icon: typeof ArrowRightToLine) => <Menu.Root>
    <Menu.Trigger asChild><button type="button" className="btn tl-menu-btn" aria-label={label}><Icon size={13} />{label}<ChevronDown size={11} /></button></Menu.Trigger>
    <Menu.Portal><Menu.Content className="popover menu" side="top" align="start" sideOffset={8}>
      <Menu.Label className="menu-label">{mode === 'in' ? 'Starts at the beginning' : 'Ends at the end'}</Menu.Label>
      {TRANSITION_STYLES.map((style) => <Menu.Item key={style.id} className="menu-item" onSelect={() => applyTransition(mode, style.id)}>{style.label}</Menu.Item>)}
    </Menu.Content></Menu.Portal>
  </Menu.Root>;

  return <section className="timeline" aria-label="Timeline" tabIndex={-1} onKeyDown={onKeyDown}>
    <header className="tl-head">
      <div className="tl-group">
        <IconButton label="Previous frame" size="sm" onClick={() => step(-1)}><SkipBack size={13} /></IconButton>
        <IconButton label={playing ? 'Pause' : 'Play'} active={playing} onClick={() => setView({ playing: !playing })}>{playing ? <Pause size={14} /> : <Play size={14} />}</IconButton>
        <IconButton label="Next frame" size="sm" onClick={() => step(1)}><SkipForward size={13} /></IconButton>
        <span className="tl-time" aria-live="off">{formatTime(time)} <small>/ {formatTime(duration)}</small></span>
        <IconButton label={settings.loop ? 'Looping: click to play once' : 'Plays once: click to loop'} active={settings.loop} size="sm" aria-pressed={settings.loop} onClick={() => update({ loop: !settings.loop })}><Repeat size={13} /></IconButton>
        <NumberField label="Length" value={duration} min={ANIMATION_LIMITS.duration.min} max={ANIMATION_LIMITS.duration.max} step={0.5} suffix="s" onChange={(value) => update({ duration: value })} width={104} />
      </div>
      <div className="tl-group">
        {transitionMenu('in', 'Animate in', ArrowRightToLine)}
        {transitionMenu('out', 'Animate out', ArrowLeftFromLine)}
        <NumberField label="Move" value={transition.duration} min={0.1} max={ANIMATION_LIMITS.duration.max} step={0.1} suffix="s" onChange={(value) => setTransition((current) => ({ ...current, duration: value }))} width={100} />
        <NumberField label="Delay" value={transition.delay} min={0} max={ANIMATION_LIMITS.duration.max} step={0.1} suffix="s" onChange={(value) => setTransition((current) => ({ ...current, delay: value }))} width={100} />
      </div>
      <div className="tl-group tl-end">
        {model.showsParameters && model.addable.length > 0 && <Menu.Root>
          <Menu.Trigger asChild><button type="button" className="btn tl-menu-btn" aria-label="Animate a parameter"><Plus size={13} />Parameter<ChevronDown size={11} /></button></Menu.Trigger>
          <Menu.Portal><Menu.Content className="popover menu tl-param-menu" side="top" align="end" sideOffset={8}>
            <Menu.Label className="menu-label">Animate a generator parameter</Menu.Label>
            {model.addable.map((item) => <Menu.Item key={item.id} className="menu-item" onSelect={() => {
              const state = useEditorStore.getState();
              const value = state.params[item.id] as number;
              state.setParamTrack(item.id, upsertKeyframe(undefined, snap(time), value));
            }}>{item.label}</Menu.Item>)}
          </Menu.Content></Menu.Portal>
        </Menu.Root>}
        <IconButton label="Clear all keyframes on this layer" size="sm" disabled={!hasAnything} onClick={clearAll}><Trash2 size={13} /></IconButton>
        <IconButton label="Close timeline" size="sm" onClick={() => setView({ timelineOpen: false, playing: false })}><X size={14} /></IconButton>
      </div>
    </header>

    <div className="tl-body">
      <div className="tl-row tl-ruler-row">
        <div className="tl-controls tl-corner">{frameCount(settings)} frames · {fps} fps</div>
        <div className="tl-lane tl-ruler" onPointerDown={scrub}>
          <div className="tl-track" ref={laneRef}>
            {ticks.map((tick) => <span key={tick} className="tl-tick" style={{ left: percent(tick) }}><small>{tick}s</small></span>)}
          </div>
        </div>
      </div>

      {model.rows.length === 0 && <p className="tl-empty">Select a layer to animate its position, scale, rotation and opacity, or select the artwork to animate the generator.</p>}
      {model.rows.map((row, index) => {
        const previous = model.rows[index - 1];
        const atPlayhead = keyframeAt(row.keyframes, snap(time));
        return <div key={row.key}>
          {(!previous || previous.group !== row.group) && model.rows.length > 0 && <div className="tl-section">{row.group === 'Layer' ? 'Layer' : 'Generator parameters'}</div>}
          <div className={`tl-row ${row.keyframes.length ? 'keyed' : ''}`}>
            <div className="tl-controls">
              <span className="tl-label" title={row.label}>{row.label}</span>
              <ValueBox row={row} onCommit={(value) => row.setValue(value)} />
              <small className="tl-suffix">{row.suffix}</small>
              <IconButton label={atPlayhead ? `Remove ${row.label} keyframe` : `Add ${row.label} keyframe`} size="sm" active={!!atPlayhead} aria-pressed={!!atPlayhead} onClick={() => toggleAtPlayhead(row)}><Diamond size={12} fill={atPlayhead ? 'currentColor' : 'none'} /></IconButton>
            </div>
            <div className="tl-lane" onPointerDown={(event) => { if ((event.target as HTMLElement).closest('.tl-kf')) return; scrub(event); }}
              onDoubleClick={(event) => {
                if ((event.target as HTMLElement).closest('.tl-kf')) return;
                const at = timeAtPointer(event.clientX, event.currentTarget.querySelector('.tl-track'), event.altKey);
                const next = upsertKeyframe(row.keyframes, at, valueAt(row.keyframes, at, row.value));
                row.setTrack(next);
                setView({ time: at, selectedKeyframe: { owner: owner(row), id: keyframeAt(next, at)!.id } });
              }}>
              <div className="tl-track">
                {row.keyframes.slice(1).map((keyframe, i) => <span key={keyframe.id} className="tl-seg" style={{ left: percent(row.keyframes[i].time), width: `${(clamp((keyframe.time - row.keyframes[i].time) / duration, 0, 1) * 100).toFixed(3)}%` }} />)}
                {row.keyframes.map((keyframe) => <button type="button" key={keyframe.id} className={`tl-kf ${selected?.id === keyframe.id ? 'selected' : ''}`} style={{ left: percent(keyframe.time) }}
                  aria-label={`${row.label} keyframe at ${formatTime(keyframe.time)}`} onPointerDown={(event) => startDrag(event, row, keyframe)} />)}
              </div>
            </div>
          </div>
        </div>;
      })}
      <div className="tl-playhead" style={{ left: `calc(var(--tl-label-w) + ${LANE_INSET}px + (100% - var(--tl-label-w) - ${LANE_INSET * 2}px) * ${clamp(time / duration, 0, 1)})` }} aria-hidden="true" />
    </div>

    <footer className="tl-foot">
      {selected && selectedRow ? <>
        <span className="tl-foot-title">{selectedRow.label}</span>
        <NumberField label="Time" value={selected.time} min={0} max={duration} step={0.01} suffix="s" width={112} onChange={(value) => { selectedRow.setTrack(moveKeyframe(selectedRow.keyframes, selected.id, value, duration)); setView({ time: value }); }} />
        <NumberField label="Value" value={Number((selected.value * selectedRow.scale).toFixed(3))} min={selectedRow.min * selectedRow.scale} max={selectedRow.max * selectedRow.scale} step={selectedRow.step * selectedRow.scale} suffix={selectedRow.suffix} width={124} onChange={(value) => selectedRow.setTrack(updateKeyframe(selectedRow.keyframes, selected.id, { value: value / selectedRow.scale }))} />
        <div className="tl-ease"><span>Easing into the next keyframe</span><EasingPicker value={selected.easing} onChange={(easing) => selectedRow.setTrack(updateKeyframe(selectedRow.keyframes, selected.id, { easing }))} /></div>
        <Button variant="ghost" onClick={deleteSelected}><Trash2 size={13} />Delete keyframe</Button>
      </> : <span className="tl-hint">Click ◆ to keyframe a value at the playhead, or double-click a track. Drag a keyframe to retime it (hold Alt to skip frame snapping). Select one to choose its easing.</span>}
    </footer>
  </section>;
}
