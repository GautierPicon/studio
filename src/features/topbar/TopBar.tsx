import * as Menu from '@radix-ui/react-dropdown-menu';
import { ChevronDown, Download, FilePlus2, FolderOpen, Keyboard, Link2, Redo2, Save, Undo2 } from 'lucide-react';
import { useEditorStore } from '../../store/editorStore';
import { Button, IconButton } from '../../ui/primitives';
import { useDialogs } from '../dialogs/dialogStore';
import { copyShareLink } from '../persistence/shareLink';
import { useSavedDesigns } from '../library/savedDesigns';
import { newDesign } from '../persistence/fileActions';
import { SizePopover } from './SizePopover';

export function TopBar({ onOpenFile }: { onOpenFile: () => void }) {
  const name = useEditorStore((state) => state.designName);
  const setName = useEditorStore((state) => state.setDesignName);
  const undo = useEditorStore((state) => state.undo);
  const redo = useEditorStore((state) => state.redo);
  const canUndo = useEditorStore((state) => state.past.length > 0);
  const canRedo = useEditorStore((state) => state.future.length > 0);
  return <header className="topbar">
    <Menu.Root>
      <Menu.Trigger asChild><button type="button" className="brand" aria-label="File menu"><span className="brand-mark" aria-hidden="true" /><ChevronDown size={12} /></button></Menu.Trigger>
      <Menu.Portal><Menu.Content className="popover menu" align="start" sideOffset={8}>
        <Menu.Item className="menu-item" onSelect={newDesign}><FilePlus2 size={13} />New design</Menu.Item>
        <Menu.Item className="menu-item" onSelect={onOpenFile}><FolderOpen size={13} />Open file…<kbd>⌘O</kbd></Menu.Item>
        <Menu.Item className="menu-item" onSelect={() => void useSavedDesigns.getState().save()}><Save size={13} />Save<kbd>⌘S</kbd></Menu.Item>
        <Menu.Item className="menu-item" onSelect={() => void copyShareLink()}><Link2 size={13} />Copy share link</Menu.Item>
        <Menu.Separator className="menu-sep" />
        <Menu.Item className="menu-item" onSelect={() => useDialogs.getState().open('shortcuts')}><Keyboard size={13} />Keyboard shortcuts<kbd>?</kbd></Menu.Item>
      </Menu.Content></Menu.Portal>
    </Menu.Root>
    <input className="design-name" aria-label="Design name" value={name} onChange={(event) => setName(event.target.value)} spellCheck={false} />
    <span className="spacer" />
    <IconButton label="Save design" shortcut="⌘S" onClick={() => void useSavedDesigns.getState().save()}><Save size={15} /></IconButton>
    <IconButton label="Undo" shortcut="⌘Z" disabled={!canUndo} onClick={undo}><Undo2 size={15} /></IconButton>
    <IconButton label="Redo" shortcut="⇧⌘Z" disabled={!canRedo} onClick={redo}><Redo2 size={15} /></IconButton>
    <SizePopover />
    <Button variant="primary" onClick={() => useDialogs.getState().open('export')}><Download size={14} />Export</Button>
  </header>;
}
