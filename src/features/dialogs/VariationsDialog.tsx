import { ArrowLeft, Columns2, GitBranch, Pin, RefreshCw, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { createVariations } from '../../core/random/variations';
import { useEditorStore } from '../../store/editorStore';
import { Button, IconButton, Modal } from '../../ui/primitives';
import { PreviewThumb } from '../library/PreviewThumb';
import { usePinnedVariations, type PinnedVariation } from '../library/pinnedVariations';
import { useDialogs } from './dialogStore';

/** Variations compared side by side at once. */
const COMPARE_LIMIT = 2;

export function VariationsDialog() {
  const open = useDialogs((state) => state.current === 'variations');
  const close = useDialogs((state) => state.close);
  return <Modal open={open} onOpenChange={(next) => !next && close()} title="Explore variations" width={760}>{open && <Explorer onPick={close} />}</Modal>;
}

type Item = Omit<PinnedVariation, 'generator'>;

function Explorer({ onPick }: { onPick: () => void }) {
  const generator = useEditorStore((state) => state.generator);
  const seed = useEditorStore((state) => state.seed);
  const params = useEditorStore((state) => state.params);
  const locks = useEditorStore((state) => state.locks);
  const apply = useEditorStore((state) => state.applyVariation);
  const { pins, toggle, isPinned } = usePinnedVariations();
  const [trail, setTrail] = useState<Item[]>([{ seed, params }]);
  const [round, setRound] = useState(0);
  const [compare, setCompare] = useState<Item[]>([]);
  const base = trail[trail.length - 1];
  const variations = useMemo(() => createVariations(generator, base.seed + round, base.params, locks), [base, generator, locks, round]);
  const mine = pins.filter((pin) => pin.generator === generator);
  const choose = (item: Item) => { apply(item.seed, item.params); onPick(); };
  const matches = (a: Item, b: Item) => a.seed === b.seed && JSON.stringify(a.params) === JSON.stringify(b.params);
  const isCompared = (item: Item) => compare.some((entry) => matches(entry, item));
  const toggleCompare = (item: Item) => setCompare((current) => (isCompared(item) ? current.filter((entry) => !matches(entry, item)) : [...current, item].slice(-COMPARE_LIMIT)));
  const branch = (item: Item) => { setTrail((current) => [...current, item]); setRound(0); };

  const renderCard = (item: Item, label: string, key: string) => <div key={key} className={`card variation ${isCompared(item) ? 'compared' : ''}`}>
    <button type="button" className="variation-main" onClick={() => choose(item)}>
      <PreviewThumb generator={generator} seed={item.seed} params={item.params} width={320} height={230} />
      <span>{label}<small>{item.seed}</small></span>
    </button>
    <div className="variation-actions">
      <IconButton label={isPinned({ generator, ...item }) ? 'Unpin' : 'Pin'} size="sm" active={isPinned({ generator, ...item })} onClick={() => toggle({ generator, ...item })}><Pin size={13} /></IconButton>
      <IconButton label="Explore from this" size="sm" onClick={() => branch(item)}><GitBranch size={13} /></IconButton>
      <IconButton label="Compare" size="sm" active={isCompared(item)} onClick={() => toggleCompare(item)}><Columns2 size={13} /></IconButton>
    </div>
  </div>;

  return <div className="variation-explorer">
    <div className="variation-bar">
      <Button variant="ghost" disabled={trail.length < 2} onClick={() => { setTrail((current) => current.slice(0, -1)); setRound(0); }}><ArrowLeft size={13} />Back</Button>
      <span className="variation-trail">{trail.length === 1 ? 'From your design' : `Branch ${trail.length - 1}`}</span>
      <Button variant="ghost" onClick={() => setRound((value) => value + 1)}><RefreshCw size={13} />More like this</Button>
    </div>
    {compare.length > 0 && <section className="variation-compare" aria-label="Compare">
      <header><span>Compare</span><IconButton label="Clear comparison" size="sm" onClick={() => setCompare([])}><X size={13} /></IconButton></header>
      <div>{compare.map((item) => <figure key={`${item.seed}-${JSON.stringify(item.params)}`}>
        <PreviewThumb generator={generator} seed={item.seed} params={item.params} width={640} height={420} />
        <Button variant="primary" onClick={() => choose(item)}>Use this</Button>
      </figure>)}</div>
    </section>}
    {mine.length > 0 && <section><h3 className="variation-heading">Pinned</h3><div className="variation-grid">{mine.map((pin) => renderCard(pin, 'Pinned', `${pin.seed}-${JSON.stringify(pin.params)}`))}</div></section>}
    <section><h3 className="variation-heading">Variations</h3><div className="variation-grid">{variations.map((variation, index) => renderCard(variation, `Variation ${index + 1}`, String(variation.seed)))}</div></section>
  </div>;
}
