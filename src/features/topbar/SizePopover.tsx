import * as Popover from '@radix-ui/react-popover';
import { ArrowLeftRight, ChevronDown } from 'lucide-react';
import { useState } from 'react';
import { useEditorStore } from '../../store/editorStore';
import { NumberField, SwitchField } from '../../ui/fields';
import { Button, IconButton } from '../../ui/primitives';
import { CANVAS_PRESETS } from '../../types/design';

const MAX_EDGE = 32768;

export function SizePopover() {
  const width = useEditorStore((state) => state.width);
  const height = useEditorStore((state) => state.height);
  const [open, setOpen] = useState(false);
  return <Popover.Root open={open} onOpenChange={setOpen}>
    <Popover.Trigger asChild><button type="button" className="chip-btn" aria-label="Canvas size"><span>{width} × {height}</span><ChevronDown size={12} /></button></Popover.Trigger>
    <Popover.Portal><Popover.Content className="popover size-popover" align="end" sideOffset={8} collisionPadding={12}>{open && <SizeForm onDone={() => setOpen(false)} />}</Popover.Content></Popover.Portal>
  </Popover.Root>;
}

function SizeForm({ onDone }: { onDone: () => void }) {
  const current = useEditorStore.getState();
  const [w, setW] = useState(current.width);
  const [h, setH] = useState(current.height);
  const [scaleContent, setScaleContent] = useState(true);
  return <>
    <div className="preset-list">{CANVAS_PRESETS.map((preset) => <button type="button" key={preset.name} className={w === preset.width && h === preset.height ? 'selected' : ''} onClick={() => { setW(preset.width); setH(preset.height); }}><span>{preset.name}</span><small>{preset.width} × {preset.height}</small></button>)}</div>
    <div className="export-size-row">
      <NumberField label="Width" value={w} min={16} max={MAX_EDGE} suffix="px" onChange={setW} />
      <IconButton label="Swap width and height" size="sm" onClick={() => { setW(h); setH(w); }}><ArrowLeftRight size={13} /></IconButton>
      <NumberField label="Height" value={h} min={16} max={MAX_EDGE} suffix="px" onChange={setH} />
    </div>
    <SwitchField label="Scale layers to fit" checked={scaleContent} onChange={setScaleContent} />
    <Button variant="primary" onClick={() => { useEditorStore.getState().setCanvasSize(w, h, scaleContent); onDone(); }}>Apply</Button>
  </>;
}
