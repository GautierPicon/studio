import { Modal } from '../../ui/primitives';
import { useDialogs } from './dialogStore';
import { SHORTCUT_GROUPS } from './shortcuts';

export function ShortcutsDialog() {
  const open = useDialogs((state) => state.current === 'shortcuts');
  const close = useDialogs((state) => state.close);
  return <Modal open={open} onOpenChange={(next) => !next && close()} title="Keyboard shortcuts" width={560}>
    <div className="shortcut-groups">
      {SHORTCUT_GROUPS.map((group) => <section key={group.title}>
        <h3 className="variation-heading">{group.title}</h3>
        <dl>{group.items.map((item) => <div key={item.label}><dt>{item.label}</dt><dd><kbd>{item.keys}</kbd></dd></div>)}</dl>
      </section>)}
    </div>
  </Modal>;
}
