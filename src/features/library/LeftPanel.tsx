import * as Tabs from '@radix-ui/react-tabs';
import { Layers3, LayoutGrid, Library } from 'lucide-react';
import { useEditorStore, type SidebarPanel } from '../../store/editorStore';
import { CreatePanel } from './CreatePanel';
import { LayersPanel } from './LayersPanel';
import { LibraryPanel } from './LibraryPanel';

const TABS: { id: SidebarPanel; label: string; icon: typeof Layers3 }[] = [
  { id: 'create', label: 'Create', icon: LayoutGrid },
  { id: 'layers', label: 'Layers', icon: Layers3 },
  { id: 'library', label: 'Library', icon: Library },
];

export function LeftPanel({ onImportImage }: { onImportImage: () => void }) {
  const panel = useEditorStore((state) => state.sidebarPanel);
  const setPanel = useEditorStore((state) => state.setSidebarPanel);
  return <Tabs.Root className="sidebar" value={panel} onValueChange={(value) => setPanel(value as SidebarPanel)}>
    <Tabs.List className="tabs" aria-label="Panels">
      {TABS.map(({ id, label, icon: Icon }) => <Tabs.Trigger key={id} value={id} className="tab"><Icon size={14} />{label}</Tabs.Trigger>)}
    </Tabs.List>
    <Tabs.Content value="create" className="tab-panel"><CreatePanel /></Tabs.Content>
    <Tabs.Content value="layers" className="tab-panel"><LayersPanel onImportImage={onImportImage} /></Tabs.Content>
    <Tabs.Content value="library" className="tab-panel"><LibraryPanel /></Tabs.Content>
  </Tabs.Root>;
}
