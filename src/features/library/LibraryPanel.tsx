import { Trash2 } from 'lucide-react';
import { useEffect } from 'react';
import { useSavedDesigns } from './savedDesigns';
import { IconButton } from '../../ui/primitives';
import { toast } from '../../ui/toast';
import { loadDocument } from '../persistence/fileActions';
import { PreviewThumb } from './PreviewThumb';

export function LibraryPanel() {
  const { designs, error, reload, remove } = useSavedDesigns();
  useEffect(() => { void reload(); }, [reload]);
  if (error) return <div className="panel-empty"><p>{error}</p></div>;
  if (!designs.length) return <div className="panel-empty"><p>Saved designs appear here.</p><small>⌘S saves to this device.</small></div>;
  return <div className="panel-scroll"><ul className="saved-list">
    {designs.map(({ id, document }) => <li key={id} className="saved">
      <button type="button" className="saved-open" onClick={() => { loadDocument(document); toast('Design opened'); }}>
        <PreviewThumb generator={document.generator} seed={document.seed} params={document.params} width={96} height={72} />
        <span className="saved-meta"><b>{document.name}</b><small>{document.width} × {document.height} · {new Date(document.savedAt).toLocaleDateString()}</small></span>
      </button>
      <IconButton label={`Delete ${document.name}`} size="sm" onClick={() => void remove(id)}><Trash2 size={13} /></IconButton>
    </li>)}
  </ul></div>;
}
