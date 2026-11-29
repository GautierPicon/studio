import { Download, Layers } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { ANIMATION_LIMITS, DEFAULT_ANIMATION, frameCount } from '../../core/animation/motion';
import { layersAtTime, paramsAtTime } from '../../core/animation/keyframes';
import { renderAnimation } from '../../core/export/animation';
import { useView } from '../canvas/viewStore';
import { mp4Supported } from '../../core/export/mp4';
import { webmSupported } from '../../core/export/webm';
import { downloadBlob, renderExport } from '../../core/export/exportArtwork';
import { createZip } from '../../core/export/zip';
import { CANVAS_PRESETS } from '../../types/design';
import { useEditorStore } from '../../store/editorStore';
import { NumberField, Segmented, SliderField, SwitchField } from '../../ui/fields';
import { Button, Modal } from '../../ui/primitives';
import { toast } from '../../ui/toast';
import { currentDocument } from '../persistence/document';
import { useDialogs } from './dialogStore';

type Format = 'png' | 'jpeg' | 'webp' | 'gif' | 'webm' | 'mp4' | 'json';
const FORMAT_LABELS = { png: 'PNG', jpeg: 'JPEG', webp: 'WebP', gif: 'GIF', mp4: 'MP4', webm: 'WebM', json: 'Design' } as const;
/** Formats in display order; the video formats appear only where the browser can encode them. */
const formatOptions = (available: { mp4: boolean; webm: boolean }) =>
  (['png', 'jpeg', 'webp', 'gif', ...(available.mp4 ? ['mp4' as const] : []), ...(available.webm ? ['webm' as const] : []), 'json'] as const).map((value) => ({ value, label: FORMAT_LABELS[value] }));
/** Longest edge offered by default for each animated format; loops are heavy, so they start small. */
const ANIMATED_EDGE: Record<'gif' | 'webm' | 'mp4', number> = { gif: 720, webm: 1280, mp4: 1280 };
/** Frames × pixels beyond which an export is likely to take a long time or run out of memory. */
const HEAVY_EXPORT = 400_000_000;
const SCALES = [1, 2, 3, 4];
const MODES = [{ value: 'single', label: 'Single' }, { value: 'batch', label: 'Batch' }] as const;
const STILL_FORMATS = formatOptions({ mp4: false, webm: false }).filter((item) => item.value !== 'json' && item.value !== 'gif');
const MAX_EDGE = 32768;
const slug = (name: string) => name.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'elaris-study';

export function ExportDialog() {
  const open = useDialogs((state) => state.current === 'export');
  const close = useDialogs((state) => state.close);
  return <Modal open={open} onOpenChange={(next) => !next && close()} title="Export" width={420}>{open && <ExportForm onClose={close} />}</Modal>;
}

function ExportForm({ onClose }: { onClose: () => void }) {
  const state = useEditorStore.getState();
  const [mode, setMode] = useState<'single' | 'batch'>('single');
  const [sizes, setSizes] = useState<string[]>([]);
  const [format, setFormat] = useState<Format>('png');
  const motion = state.animation ?? DEFAULT_ANIMATION;
  const [duration, setDuration] = useState(motion.duration);
  const [fps, setFps] = useState(Math.min(motion.fps, 30));
  const abort = useRef<AbortController | null>(null);
  const [mp4Ok, setMp4Ok] = useState(false);
  useEffect(() => { void mp4Supported().then(setMp4Ok); }, []);
  const formats = formatOptions({ mp4: mp4Ok, webm: webmSupported() });
  const [w, setW] = useState(state.width);
  const [h, setH] = useState(state.height);
  const [quality, setQuality] = useState(0.92);
  const [filename, setFilename] = useState(slug(state.designName));
  const [backgroundOnly, setBackgroundOnly] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');
  const [working, setWorking] = useState(false);
  const batch = mode === 'batch';
  const animated = !batch && (format === 'gif' || format === 'webm' || format === 'mp4');
  const isImage = format !== 'json' || batch;
  const extension = format === 'jpeg' ? 'jpg' : format;
  const frames = frameCount({ ...motion, duration, fps });
  const heavy = animated && frames * w * h > HEAVY_EXPORT;
  /** Switches format, bringing animated outputs down to a sensible size the first time. */
  const chooseFormat = (next: Format) => {
    setFormat(next);
    if (next === 'gif' || next === 'webm' || next === 'mp4') {
      const fit = Math.min(1, ANIMATED_EDGE[next] / Math.max(state.width, state.height));
      setW(Math.round(state.width * fit)); setH(Math.round(state.height * fit));
    }
  };
  const setScale = (k: number) => { setW(Math.min(MAX_EDGE, Math.round(state.width * k))); setH(Math.min(MAX_EDGE, Math.round(state.height * k))); };

  const run = async () => {
    setError('');
    setWorking(true);
    try {
      const current = useEditorStore.getState();
      const { generator, seed, printFinish } = current;
      // stills are exported as they look at the playhead (the first frame when the timeline is closed)
      const time = useView.getState().time;
      const layers = layersAtTime(current.layers, time);
      const params = paramsAtTime(current.params, current.animation?.tracks, time);
      if (animated) {
        abort.current = new AbortController();
        const { animation } = useEditorStore.getState();
        const blob = await renderAnimation({ generator, params: current.params, seed, width: w, height: h, layers: current.layers, filename, backgroundOnly, print: printFinish }, { ...(animation ?? DEFAULT_ANIMATION), duration, fps }, format as 'gif' | 'webm' | 'mp4', setProgress, abort.current.signal);
        downloadBlob(blob, `${filename || 'elaris-study'}.${extension}`);
      } else if (batch) {
        const chosen = CANVAS_PRESETS.filter((preset) => sizes.includes(preset.name));
        const entries = [];
        for (const [index, preset] of chosen.entries()) {
          const blob = await renderExport({ generator, params, seed, width: preset.width, height: preset.height, layers, format: format as 'png' | 'jpeg' | 'webp', quality, filename, backgroundOnly, print: printFinish }, (value) => setProgress((index + value) / chosen.length));
          entries.push({ name: `${filename || 'elaris-study'}-${preset.width}x${preset.height}.${extension}`, data: new Uint8Array(await blob.arrayBuffer()) });
        }
        downloadBlob(createZip(entries), `${filename || 'elaris-study'}.zip`);
      } else if (!isImage) {
        // the saved design is the real data, with its keyframes and animation settings, not one evaluated frame
        const document = currentDocument();
        downloadBlob(new Blob([JSON.stringify(document, null, 2)], { type: 'application/json' }), `${filename || 'elaris-study'}.json`);
      } else {
        const blob = await renderExport({ generator, params, seed, width: w, height: h, layers, format: format as 'png' | 'jpeg' | 'webp', quality, filename, backgroundOnly, print: printFinish }, setProgress);
        downloadBlob(blob, `${filename || 'elaris-study'}.${extension}`);
      }
      toast(animated ? 'Animation exported' : batch ? `Exported ${sizes.length} sizes` : isImage ? 'Exported' : 'Design file exported');
      onClose();
    } catch (cause) {
      if (cause instanceof DOMException && cause.name === 'AbortError') return;
      setError(cause instanceof Error ? cause.message : 'Export failed. Try a smaller size.');
    } finally { setWorking(false); abort.current = null; }
  };

  return <div className="modal-body">
    <Segmented label="Mode" value={mode} options={MODES} onChange={(next) => { setMode(next); if (next === 'batch' && format === 'json') setFormat('png'); }} />
    <Segmented label="Format" value={format} options={batch ? STILL_FORMATS : formats} onChange={chooseFormat} />
    {batch && <div className="batch-sizes" role="group" aria-label="Sizes">{CANVAS_PRESETS.map((preset) => <button type="button" key={preset.name} aria-pressed={sizes.includes(preset.name)} className={`chip ${sizes.includes(preset.name) ? 'on' : ''}`} onClick={() => setSizes((current) => current.includes(preset.name) ? current.filter((name) => name !== preset.name) : [...current, preset.name])}><span>{preset.name}</span><small>{preset.width}×{preset.height}</small></button>)}</div>}
    {animated && <div className="export-motion">
      <div className="field-pair">
        <NumberField label="Loop" value={duration} min={ANIMATION_LIMITS.duration.min} max={ANIMATION_LIMITS.duration.max} suffix="s" onChange={setDuration} />
        <NumberField label="Frame rate" value={fps} min={ANIMATION_LIMITS.fps.min} max={ANIMATION_LIMITS.fps.max} suffix="fps" onChange={(value) => setFps(Math.round(value))} />
      </div>
      <p className="field-hint">{frames} frames, looping seamlessly.{format === 'gif' ? ' Animated noise makes GIFs much larger; keep “Animate noise” off in Motion for a smaller file.' : ''}</p>
      {heavy && <p className="inline-error" role="status">This is a lot of frames at this size and may take a long time. Try a smaller size or a shorter loop.</p>}
    </div>}
    {isImage && !batch && <>
      <div className="export-size-row">
        <NumberField label="Width" value={w} min={16} max={MAX_EDGE} suffix="px" onChange={setW} />
        <NumberField label="Height" value={h} min={16} max={MAX_EDGE} suffix="px" onChange={setH} />
      </div>
      {!animated && <div className="chips">{SCALES.map((k) => <button type="button" key={k} className={`chip ${w === Math.round(state.width * k) && h === Math.round(state.height * k) ? 'on' : ''}`} onClick={() => setScale(k)}>{k}×</button>)}</div>}
      {format !== 'png' && !animated && <SliderField label="Quality" value={quality} min={0.1} max={1} step={0.01} scale={100} suffix="%" onChange={setQuality} />}
      <SwitchField label="Artwork only" hint="Leave out text, shapes and images" checked={backgroundOnly} onChange={setBackgroundOnly} />
    </>}
    {batch && <>
      {format !== 'png' && <SliderField label="Quality" value={quality} min={0.1} max={1} step={0.01} scale={100} suffix="%" onChange={setQuality} />}
      <SwitchField label="Artwork only" hint="Leave out text, shapes and images" checked={backgroundOnly} onChange={setBackgroundOnly} />
    </>}
    <label className="field row-field"><span className="row-label">Filename</span><span className="row-control filename"><input className="text-input" aria-label="Filename" value={filename} onChange={(event) => setFilename(event.target.value)} /><small>{batch ? '.zip' : `.${extension}`}</small></span></label>
    {working && isImage && <div className="progress" role="progressbar" aria-valuenow={Math.round(progress * 100)}><span style={{ width: `${Math.max(3, progress * 100)}%` }} /></div>}
    {error && <p className="inline-error" role="alert">{error}</p>}
    <footer className="modal-foot"><Button variant="ghost" onClick={() => (working ? abort.current?.abort() : onClose())}>Cancel</Button><Button variant="primary" onClick={() => void run()} disabled={working || (batch && !sizes.length)}>{batch ? <Layers size={14} /> : <Download size={14} />}{working ? `Rendering ${Math.round(progress * 100)}%` : batch ? `Export ${sizes.length || ''} sizes` : animated ? 'Export animation' : 'Export file'}</Button></footer>
  </div>;
}
