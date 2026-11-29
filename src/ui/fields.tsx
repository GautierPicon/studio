import * as Collapsible from '@radix-ui/react-collapsible';
import * as Popover from '@radix-ui/react-popover';
import * as Select from '@radix-ui/react-select';
import * as Slider from '@radix-ui/react-slider';
import * as Switch from '@radix-ui/react-switch';
import * as ToggleGroup from '@radix-ui/react-toggle-group';
import { Check, ChevronDown, Lock, RotateCcw, Unlock } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { HexColorPicker } from 'react-colorful';
import { IconButton } from './primitives';

export const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

export function decimals(step: number): number {
  return step >= 1 ? 0 : Math.min(4, (String(step).split('.')[1] ?? '').length);
}
const round = (value: number, step: number) => Number(value.toFixed(decimals(step)));

export function normalizeHex(value: string): string | null {
  const text = value.trim().startsWith('#') ? value.trim() : `#${value.trim()}`;
  if (/^#[0-9a-fA-F]{6}$/.test(text)) return text.toLowerCase();
  if (/^#[0-9a-fA-F]{3}$/.test(text)) return `#${text.slice(1).split('').map((part) => part + part).join('')}`.toLowerCase();
  return null;
}

function LockButton({ locked, label, onToggle }: { locked: boolean; label: string; onToggle: () => void }) {
  return <IconButton label={locked ? `Unlock ${label}` : `Lock ${label} while randomising`} size="sm" className={`lock ${locked ? 'locked' : ''}`} onClick={onToggle}>{locked ? <Lock size={11} /> : <Unlock size={11} />}</IconButton>;
}

interface SliderFieldProps {
  label: string; value: number; min: number; max: number; step?: number; suffix?: string;
  /** Display scale, e.g. 100 to show a 0..1 value as a percentage. */
  scale?: number;
  onBegin?: () => void; onChange: (value: number) => void;
  locked?: boolean; onToggleLock?: () => void;
}

/** A scrubbable field: drag across the bar, or type a value on the right. */
export function SliderField({ label, value, min, max, step = 0.01, suffix, scale = 1, onBegin, onChange, locked, onToggleLock }: SliderFieldProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const shown = round(value * scale, step * scale);
  const commit = () => {
    const next = Number(draft);
    if (draft !== null && Number.isFinite(next)) { onBegin?.(); onChange(clamp(next / scale, min, max)); }
    setDraft(null);
  };
  const safe = Number.isFinite(value) ? clamp(value, min, max) : min;
  return <div className={`field scrub-field ${locked ? 'is-locked' : ''}`}>
    <div className="scrub-wrap">
      <Slider.Root className="scrub" min={min} max={max} step={step} value={[safe]} onValueChange={([next]) => onChange(next)} onPointerDown={() => onBegin?.()} onKeyDown={(event) => { if (event.key.startsWith('Arrow') || event.key === 'Home' || event.key === 'End') onBegin?.(); }}>
        <Slider.Track className="scrub-track"><Slider.Range className="scrub-range" /></Slider.Track>
        <Slider.Thumb className="scrub-thumb" aria-label={label} />
        <span className="scrub-label">{label}</span>
      </Slider.Root>
      <span className="scrub-value">
        <input aria-label={`${label} value`} inputMode="decimal" value={draft ?? String(shown)} onFocus={(event) => { setDraft(String(shown)); event.currentTarget.select(); }} onChange={(event) => setDraft(event.target.value)} onBlur={commit} onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); if (event.key === 'Escape') { setDraft(null); event.currentTarget.blur(); } }} />
        {suffix && <small>{suffix}</small>}
      </span>
    </div>
    {onToggleLock && <LockButton locked={!!locked} label={label} onToggle={onToggleLock} />}
  </div>;
}

/** Plain numeric entry for values that are better typed than dragged (position, size, seed). */
export function NumberField({ label, value, min, max, step = 1, suffix, onChange, width }: { label: string; value: number; min?: number; max?: number; step?: number; suffix?: string; onChange: (value: number) => void; width?: number }) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    const next = Number(draft);
    if (draft !== null && draft.trim() !== '' && Number.isFinite(next)) onChange(clamp(next, min ?? -Infinity, max ?? Infinity));
    setDraft(null);
  };
  return <label className="field num-field" style={width ? { width } : undefined}>
    <span className="num-label">{label}</span>
    <input inputMode="decimal" aria-label={label} value={draft ?? String(round(value, step))} onFocus={(event) => { setDraft(String(round(value, step))); event.currentTarget.select(); }} onChange={(event) => setDraft(event.target.value)} onBlur={commit}
      onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); if (event.key === 'Escape') { setDraft(null); event.currentTarget.blur(); } if (event.key === 'ArrowUp' || event.key === 'ArrowDown') { event.preventDefault(); onChange(clamp(value + (event.key === 'ArrowUp' ? 1 : -1) * step * (event.shiftKey ? 10 : 1), min ?? -Infinity, max ?? Infinity)); } }} />
    {suffix && <small>{suffix}</small>}
  </label>;
}

/** Swatch that opens a picker; colour changes are live and share one undo step per open. */
export function ColorPicker({ value, onBegin, onChange, label }: { value: string; onBegin?: () => void; onChange: (value: string) => void; label: string }) {
  const begun = useRef(false);
  return <Popover.Root onOpenChange={(open) => { if (open) begun.current = false; }}>
    <Popover.Trigger asChild><button type="button" className="swatch" aria-label={`${label} colour`} style={{ background: value }} /></Popover.Trigger>
    <Popover.Portal><Popover.Content className="popover picker" sideOffset={8} collisionPadding={12} align="end">
      <HexColorPicker color={value} onChange={(next) => { if (!begun.current) { begun.current = true; onBegin?.(); } onChange(next); }} />
    </Popover.Content></Popover.Portal>
  </Popover.Root>;
}

export function HexInput({ value, onChange, label }: { value: string; onChange: (value: string) => void; label: string }) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => { const hex = draft === null ? null : normalizeHex(draft); if (hex && hex !== value) onChange(hex); setDraft(null); };
  return <input className="hex" aria-label={`${label} hex value`} maxLength={7} spellCheck={false} value={draft ?? value.toUpperCase()} onFocus={(event) => { setDraft(value.toUpperCase()); event.currentTarget.select(); }} onChange={(event) => setDraft(event.target.value)} onBlur={commit} onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); }} />;
}

export function ColorField({ label, value, onBegin, onChange, onCommit, locked, onToggleLock }: { label: string; value: string; onBegin?: () => void; onChange: (value: string) => void; onCommit?: (value: string) => void; locked?: boolean; onToggleLock?: () => void }) {
  return <div className="field row-field">
    <span className="row-label">{label}</span>
    <span className="row-control color-control"><ColorPicker value={value} label={label} onBegin={onBegin} onChange={onChange} /><HexInput label={label} value={value} onChange={onCommit ?? onChange} /></span>
    {onToggleLock && <LockButton locked={!!locked} label={label} onToggle={onToggleLock} />}
  </div>;
}

export function SwitchField({ label, checked, onChange, hint }: { label: string; checked: boolean; onChange: (checked: boolean) => void; hint?: string }) {
  return <div className="field row-field"><span className="row-label" title={hint}>{label}</span>
    <Switch.Root className="switch" checked={checked} onCheckedChange={onChange} aria-label={label}><Switch.Thumb className="switch-thumb" /></Switch.Root></div>;
}

export interface Option<T extends string | number = string> { value: T; label: string; }

export function SelectField<T extends string | number>({ label, value, options, onChange, locked, onToggleLock, bare }: { label: string; value: T; options: readonly Option<T>[]; onChange: (value: T) => void; locked?: boolean; onToggleLock?: () => void; bare?: boolean }) {
  const current = options.find((option) => option.value === value);
  const trigger = <Select.Root value={String(value)} onValueChange={(next) => { const match = options.find((option) => String(option.value) === next); if (match) onChange(match.value); }}>
    <Select.Trigger className="select" aria-label={label}><Select.Value>{current?.label ?? String(value)}</Select.Value><Select.Icon><ChevronDown size={12} /></Select.Icon></Select.Trigger>
    <Select.Portal><Select.Content className="popover select-menu" position="popper" sideOffset={4} collisionPadding={12}>
      <Select.Viewport>{options.map((option) => <Select.Item key={String(option.value)} value={String(option.value)} className="select-item"><Select.ItemText>{option.label}</Select.ItemText><Select.ItemIndicator><Check size={12} /></Select.ItemIndicator></Select.Item>)}</Select.Viewport>
    </Select.Content></Select.Portal>
  </Select.Root>;
  if (bare) return trigger;
  return <div className="field row-field"><span className="row-label">{label}</span><span className="row-control">{trigger}</span>{onToggleLock && <LockButton locked={!!locked} label={label} onToggle={onToggleLock} />}</div>;
}

export function Segmented<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: readonly Option<T>[]; onChange: (value: T) => void }) {
  return <ToggleGroup.Root className="segmented" type="single" value={value} aria-label={label} onValueChange={(next) => next && onChange(next as T)}>
    {options.map((option) => <ToggleGroup.Item key={option.value} value={option.value} className="segment">{option.label}</ToggleGroup.Item>)}
  </ToggleGroup.Root>;
}

export function TextField({ label, value, onChange, onFocus, multiline }: { label: string; value: string; onChange: (value: string) => void; onFocus?: () => void; multiline?: boolean }) {
  return multiline
    ? <textarea className="text-input" aria-label={label} rows={3} value={value} onFocus={onFocus} onChange={(event) => onChange(event.target.value)} />
    : <label className="field row-field"><span className="row-label">{label}</span><span className="row-control"><input className="text-input" aria-label={label} value={value} onFocus={onFocus} onChange={(event) => onChange(event.target.value)} /></span></label>;
}

/** Collapsible inspector group with an optional reset for everything inside. */
export function Section({ title, children, defaultOpen = true, onReset, actions }: { title: string; children: ReactNode; defaultOpen?: boolean; onReset?: () => void; actions?: ReactNode }) {
  const [open, setOpen] = useState(defaultOpen);
  useEffect(() => { setOpen(defaultOpen); }, [defaultOpen]);
  return <Collapsible.Root open={open} onOpenChange={setOpen} className="section">
    <div className="section-head">
      <Collapsible.Trigger className="section-trigger"><ChevronDown size={12} className="chevron" /><span>{title}</span></Collapsible.Trigger>
      <span className="section-actions">{actions}{onReset && <IconButton label={`Reset ${title.toLowerCase()}`} size="sm" onClick={onReset}><RotateCcw size={12} /></IconButton>}</span>
    </div>
    <Collapsible.Content className="section-body"><div className="section-inner">{children}</div></Collapsible.Content>
  </Collapsible.Root>;
}
