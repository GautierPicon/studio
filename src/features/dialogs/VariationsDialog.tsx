import { useMemo } from 'react';
import { createVariations } from '../../core/random/variations';
import { useEditorStore } from '../../store/editorStore';
import { Modal } from '../../ui/primitives';
import { PreviewThumb } from '../library/PreviewThumb';
import { useDialogs } from './dialogStore';

export function VariationsDialog() {
  const open = useDialogs((state) => state.current === 'variations');
  const close = useDialogs((state) => state.close);
  return <Modal open={open} onOpenChange={(next) => !next && close()} title="Choose a variation" width={720}>{open && <Grid onPick={close} />}</Modal>;
}

function Grid({ onPick }: { onPick: () => void }) {
  const generator = useEditorStore((state) => state.generator);
  const seed = useEditorStore((state) => state.seed);
  const params = useEditorStore((state) => state.params);
  const locks = useEditorStore((state) => state.locks);
  const apply = useEditorStore((state) => state.applyVariation);
  const variations = useMemo(() => createVariations(generator, seed, params, locks), [generator, locks, params, seed]);
  return <div className="variation-grid">{variations.map((variation, index) => <button type="button" className="card" key={variation.seed} onClick={() => { apply(variation.seed, variation.params); onPick(); }}>
    <PreviewThumb generator={generator} seed={variation.seed} params={variation.params} width={320} height={230} />
    <span>Variation {index + 1}<small>{variation.seed}</small></span>
  </button>)}</div>;
}
