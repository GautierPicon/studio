import * as Popover from '@radix-ui/react-popover';
import { ChevronDown } from 'lucide-react';
import { useState } from 'react';
import { EASING_OPTIONS, parseBezier } from '../../core/animation/easing';
import { BezierEditor, MiniCurve } from './EasingCurve';

const GROUPS = [...new Set(EASING_OPTIONS.map((option) => option.group))];

export const easingLabel = (easing: string) => EASING_OPTIONS.find((option) => option.id === easing)?.label ?? (parseBezier(easing) ? 'Custom curve' : easing);

/** Chooses how a keyframe eases into the next: a named curve, or a custom Bézier drawn by hand. */
export function EasingPicker({ value, onChange, label = 'Easing' }: { value: string; onChange: (easing: string) => void; label?: string }) {
  const [open, setOpen] = useState(false);
  return <Popover.Root open={open} onOpenChange={setOpen}>
    <Popover.Trigger asChild>
      <button type="button" className="easing-trigger" aria-label={`${label}: ${easingLabel(value)}`}><MiniCurve easing={value} /><span>{easingLabel(value)}</span><ChevronDown size={12} /></button>
    </Popover.Trigger>
    <Popover.Portal>
      <Popover.Content className="popover easing-popover" side="top" align="start" sideOffset={8} collisionPadding={12}>
        <BezierEditor easing={value} onChange={onChange} />
        <div className="easing-list" role="listbox" aria-label="Easing curves">
          {GROUPS.map((group) => <section key={group}>
            <h4>{group}</h4>
            <div className="easing-grid">{EASING_OPTIONS.filter((option) => option.group === group).map((option) => <button type="button" role="option" aria-selected={option.id === value} key={option.id} className={option.id === value ? 'selected' : ''} onClick={() => onChange(option.id)} title={option.label}><MiniCurve easing={option.id} /><span>{option.label}</span></button>)}</div>
          </section>)}
        </div>
      </Popover.Content>
    </Popover.Portal>
  </Popover.Root>;
}
