import { Download, Layers } from 'lucide-react';
import { useState } from 'react';
import { downloadBlob, renderExport } from '../../core/export/exportArtwork';
import { createZip } from '../../core/export/zip';
import { CANVAS_PRESETS } from '../../types/design';
import { useEditorStore } from '../../store/editorStore';
import { NumberField, Segmented, SliderField, SwitchField } from '../../ui/fields';
import { Button, Modal } from '../../ui/primitives';
import { toast } from '../../ui/toast';
import { createDocument } from '../persistence/designs';
import { useDialogs } from './dialogStore';

type Format = 'png' | 'jpeg' | 'webp' | 'json';
const FORMATS = [{ value: 'png', label: 'PNG' }, { value: 'jpeg', label: 'JPEG' }, { value: 'webp', label: 'WebP' }, { value: 'json', label: 'Design' }] as const;
const SCALES = [1, 2, 3, 4];
const MODES = [{ value: 'single', label: 'Single' }, { value: 'batch', label: 'Batch' }] as const;
const IMAGE_FORMATS = FORMATS.filter((item) => item.value !== 'json');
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
  const [w, setW] = useState(state.width);
  const [h, setH] = useState(state.height);
  const [quality, setQuality] = useState(0.92);
  const [filename, setFilename] = useState(slug(state.designName));
  const [backgroundOnly, setBackgroundOnly] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');
  const [working, setWorking] = useState(false);
  const batch = mode === 'batch';
  const isImage = format !== 'json' || batch;
  const extension = format === 'jpeg' ? 'jpg' : format === 'json' ? 'json' : format;
  const setScale = (k: number) => { setW(Math.min(MAX_EDGE, Math.round(state.width * k))); setH(Math.min(MAX_EDGE, Math.round(state.height * k))); };

  const run = async () => {
    setError('');
    setWorking(true);
    try {
      const { generator, seed, params, width, height, layers, designName, printFinish } = useEditorStore.getState();
      if (batch) {
        const chosen = CANVAS_PRESETS.filter((preset) => sizes.includes(preset.name));
        const entries = [];
        for (const [index, preset] of chosen.entries()) {
          const blob = await renderExport({ generator, params, seed, width: preset.width, height: preset.height, layers, format: format as 'png' | 'jpeg' | 'webp', quality, filename, backgroundOnly, print: printFinish }, (value) => setProgress((index + value) / chosen.length));
          entries.push({ name: `${filename || 'elaris-study'}-${preset.width}x${preset.height}.${extension}`, data: new Uint8Array(await blob.arrayBuffer()) });
        }
        downloadBlob(createZip(entries), `${filename || 'elaris-study'}.zip`);
      } else if (!isImage) {
        const document = createDocument({ name: designName, generator, seed, params, width, height, layers, ...(printFinish ? { printFinish } : {}) });
        downloadBlob(new Blob([JSON.stringify(document, null, 2)], { type: 'application/json' }), `${filename || 'elaris-study'}.json`);
      } else {
        const blob = await renderExport({ generator, params, seed, width: w, height: h, layers, format: format as 'png' | 'jpeg' | 'webp', quality, filename, backgroundOnly, print: printFinish }, setProgress);
        downloadBlob(blob, `${filename || 'elaris-study'}.${extension}`);
      }
      toast(batch ? `Exported ${sizes.length} sizes` : isImage ? 'Exported' : 'Design file exported');
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Export failed. Try a smaller size.');
    } finally { setWorking(false); }
  };

  return <div className="modal-body">
    <Segmented label="Mode" value={mode} options={MODES} onChange={(next) => { setMode(next); if (next === 'batch' && format === 'json') setFormat('png'); }} />
    <Segmented label="Format" value={format} options={batch ? IMAGE_FORMATS : FORMATS} onChange={setFormat} />
    {batch && <div className="batch-sizes" role="group" aria-label="Sizes">{CANVAS_PRESETS.map((preset) => <button type="button" key={preset.name} aria-pressed={sizes.includes(preset.name)} className={`chip ${sizes.includes(preset.name) ? 'on' : ''}`} onClick={() => setSizes((current) => current.includes(preset.name) ? current.filter((name) => name !== preset.name) : [...current, preset.name])}><span>{preset.name}</span><small>{preset.width}×{preset.height}</small></button>)}</div>}
    {isImage && !batch && <>
      <div className="export-size-row">
        <NumberField label="Width" value={w} min={16} max={MAX_EDGE} suffix="px" onChange={setW} />
        <NumberField label="Height" value={h} min={16} max={MAX_EDGE} suffix="px" onChange={setH} />
      </div>
      <div className="chips">{SCALES.map((k) => <button type="button" key={k} className={`chip ${w === Math.round(state.width * k) && h === Math.round(state.height * k) ? 'on' : ''}`} onClick={() => setScale(k)}>{k}×</button>)}</div>
      {format !== 'png' && <SliderField label="Quality" value={quality} min={0.1} max={1} step={0.01} scale={100} suffix="%" onChange={setQuality} />}
      <SwitchField label="Artwork only" hint="Leave out text, shapes and images" checked={backgroundOnly} onChange={setBackgroundOnly} />
    </>}
    {batch && <>
      {format !== 'png' && <SliderField label="Quality" value={quality} min={0.1} max={1} step={0.01} scale={100} suffix="%" onChange={setQuality} />}
      <SwitchField label="Artwork only" hint="Leave out text, shapes and images" checked={backgroundOnly} onChange={setBackgroundOnly} />
    </>}
    <label className="field row-field"><span className="row-label">Filename</span><span className="row-control filename"><input className="text-input" aria-label="Filename" value={filename} onChange={(event) => setFilename(event.target.value)} /><small>{batch ? '.zip' : `.${extension}`}</small></span></label>
    {working && isImage && <div className="progress" role="progressbar" aria-valuenow={Math.round(progress * 100)}><span style={{ width: `${Math.max(3, progress * 100)}%` }} /></div>}
    {error && <p className="inline-error" role="alert">{error}</p>}
    <footer className="modal-foot"><Button variant="ghost" onClick={onClose} disabled={working}>Cancel</Button><Button variant="primary" onClick={() => void run()} disabled={working || (batch && !sizes.length)}>{batch ? <Layers size={14} /> : <Download size={14} />}{working ? 'Rendering…' : batch ? `Export ${sizes.length || ''} sizes` : 'Export file'}</Button></footer>
  </div>;
}
