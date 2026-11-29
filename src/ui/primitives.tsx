import * as Tooltip from '@radix-ui/react-tooltip';
import * as Dialog from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';

export const TooltipProvider = ({ children }: { children: ReactNode }) => <Tooltip.Provider delayDuration={350} skipDelayDuration={150}>{children}</Tooltip.Provider>;

/** Wraps any trigger with a tooltip; the label doubles as the accessible name when `asName` is set on the child. */
export function Tip({ label, shortcut, children, side = 'bottom' }: { label: string; shortcut?: string; children: ReactNode; side?: 'top' | 'bottom' | 'left' | 'right' }) {
  return <Tooltip.Root><Tooltip.Trigger asChild>{children}</Tooltip.Trigger>
    <Tooltip.Portal><Tooltip.Content className="tooltip" side={side} sideOffset={6}>{label}{shortcut && <kbd>{shortcut}</kbd>}</Tooltip.Content></Tooltip.Portal>
  </Tooltip.Root>;
}

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> { label: string; shortcut?: string; active?: boolean; size?: 'sm' | 'md'; side?: 'top' | 'bottom' | 'left' | 'right'; }
export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton({ label, shortcut, active, size = 'md', side, className = '', children, ...rest }, ref) {
  return <Tip label={label} shortcut={shortcut} side={side}>
    <button ref={ref} type="button" aria-label={label} className={`icon-btn ${size} ${active ? 'active' : ''} ${className}`} {...rest}>{children}</button>
  </Tip>;
});

export function Button({ variant = 'default', className = '', ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'default' | 'primary' | 'ghost' | 'danger' }) {
  return <button type="button" className={`btn ${variant} ${className}`} {...rest} />;
}

export function Modal({ open, onOpenChange, title, children, width = 440, dismissible = true }: { open: boolean; onOpenChange: (open: boolean) => void; title: string; children: ReactNode; width?: number; dismissible?: boolean }) {
  return <Dialog.Root open={open} onOpenChange={(next) => { if (dismissible || next) onOpenChange(next); }}>
    <Dialog.Portal>
      <Dialog.Overlay className="modal-scrim" />
      <Dialog.Content className="modal" style={{ width }} aria-describedby={undefined}
        // Focus the dialog itself, not its first button: that button's tooltip would open and swallow the first Escape.
        onOpenAutoFocus={(event) => { event.preventDefault(); (event.currentTarget as HTMLElement).focus(); }}>
        <header className="modal-head"><Dialog.Title>{title}</Dialog.Title>{dismissible && <Dialog.Close asChild><IconButton label="Close" size="sm"><X size={15} /></IconButton></Dialog.Close>}</header>
        {children}
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}
